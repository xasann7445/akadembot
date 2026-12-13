import { SLIDE_DEFS, clampValue, withDisabled, fieldsOf, usesLatinScript, type DeckLimits, type DeckTheme, type SlideValues, type TypedDeck, type TypedSlide } from "@akadembot/shared";
import { cleanItem } from "../../ai/clean.js";
import { AiError } from "../../ai/index.js";
import { mockTypedDeck } from "../../ai/mock-content/typed-deck.js";
import { orthography } from "../../ai/orthography.js";
import { ROLES, systemPrompt } from "../../ai/prompts.js";
import { DECK_LABELS } from "../../documents/labels.js";
import { attachMath, texOk } from "../../documents/math.js";
import { buildPptx } from "../../documents/pptx.js";
import { safeName } from "../../files/storage.js";
import {
  MAX_OUTPUT,
  MAX_REPAIRS,
  applyRepair,
  deckParts,
  deckTokens,
  partPrompt,
  partSlides,
  deckPrompt,
  morePrompt,
  deckRules,
  rawDeckSchema,
  repairPrompt,
  repairSchema,
  review,
  settle,
  spellData,
  type DeckInput,
  type RawDeck,
  type Review,
} from "../../presentation/typed.js";
import { limitsOf, neutralDeckSetup } from "../../templates/limits.js";
import { getDisabledKinds } from "../../templates/slide-types.js";
import { findTheme } from "../../templates/themes.js";
import type { Generator } from "../types.js";

/** Foydalanuvchiga koʻrinadigan xato: faqat AI umuman yaroqli JSON bermaganda (pul qaytariladi). */
export const DECK_FAILED = "AI taqdimot matnini yarata olmadi. Toʻlov qaytarildi — birozdan soʻng qayta urinib koʻring.";

const objectOf = (kind: keyof typeof SLIDE_DEFS, limits?: DeckLimits) => ({ kind: "object" as const, fields: fieldsOf(kind, limits) });

export const presentationGenerator: Generator = async ({ db, ai, answers, job, progress }) => {
  const language = String(answers.language);
  const withAgenda = answers.planMode === "ai" || answers.planMode === "manual";
  const input: DeckInput = {
    topic: String(answers.topic),
    language,
    total: Number(answers.slides),
    withAgenda,
    outline: String(answers.planMode === "manual" ? (answers.planText ?? "") : "")
      .split("\n")
      .map(cleanItem)
      .filter(Boolean)
      .slice(0, 7),
    chapters: Number(answers.chapters) || 4,
    ...(answers.subject ? { subject: String(answers.subject) } : {}),
    latin: usesLatinScript(language),
  };
  // Yangi oqim: shablon matn tayyor boʻlgandan keyin tanlanadi. Hozir birinchi koʻrinish dizayni va hamma faol
  // shablonga sigʻadigan umumiy limitlar ishlatiladi. Eski oqim (shablon oldindan tanlangan) avvalgidek ishlaydi.
  const awaitingTemplate = !answers.template;
  let theme: DeckTheme;
  let dynamic: boolean;
  if (awaitingTemplate) {
    const setup = await neutralDeckSetup(db);
    ({ theme, dynamic } = setup);
    input.limits = withDisabled(setup.limits, await getDisabledKinds(db));
  } else {
    ({ theme, dynamic } = await findTheme(db, String(answers.template)));
    // Shablon xavfsiz hududiga sigʻadigan limitlar: AI shu limitlar bilan yozadi, sigʻmaydigan turlar ishlatilmaydi.
    input.limits = withDisabled(limitsOf(theme), await getDisabledKinds(db));
  }
  const labels = DECK_LABELS[language];
  const spell = orthography(language);
  // Turlar katalogi system promptda: asosiy va tuzatish soʻrovlarida keshdan oʻqiladi.
  const system = `${systemPrompt(ROLES.presentation, language)}\n\n${deckRules(input.limits)}`;
  const options = { latin: input.latin, texOk };

  await progress(5);
  /** Javob token limitida uzilsa: shu soʻrov ikki baravar limit bilan bir marta takrorlanadi; yana uzilsa undefined. */
  const askDeck = async (prompt: string, slides: number, mock: () => RawDeck): Promise<RawDeck | undefined> => {
    const base = deckTokens(input, slides);
    const limits = [...new Set([base, Math.min(MAX_OUTPUT, base * 2)])];
    for (const maxTokens of limits) {
      try {
        return await ai.json("presentation.deck", { system, prompt, maxTokens, name: "presentation", schema: rawDeckSchema, strict: false, mock });
      } catch (error) {
        if (!(error instanceof AiError && error.code === "max_tokens")) throw error;
        console.warn(`presentation.deck: javob ${maxTokens} token limitida uzildi (${slides} slayd)`);
      }
    }
    return undefined;
  };

  let raw: RawDeck | undefined;
  try {
    raw = await askDeck(deckPrompt(input), input.total - 1, () => mockTypedDeck(input));
    // Butun taqdimot sigʻmadi: qismlarga boʻlib soʻraladi (oldingi qismlar sarlavhalari kontekstda).
    if (!raw) {
      const slides: RawDeck["slides"] = [];
      let title = "";
      for (const part of deckParts(input)) {
        const before = slides.map((x) => ({ type: x.type, title: String(x.data.title ?? x.data.question ?? "") }));
        const got = await askDeck(partPrompt(input, part, before), partSlides(input, part), () => {
          const m = mockTypedDeck(input);
          return { title: m.title, slides: m.slides.slice(0, partSlides(input, part)) };
        }).catch((error: unknown) => {
          // Keyingi qismlar xatosi: yetishmagan slaydlarni tuzatish bosqichi soʻraydi.
          if (part.index === 0) throw error;
          console.warn(`presentation.deck: ${part.index + 1}-qism olinmadi:`, error);
          return undefined;
        });
        if (!got) continue;
        title ||= got.title;
        slides.push(...got.slides);
      }
      if (slides.length) raw = { title: title || input.topic, slides };
    }
  } catch (error) {
    console.error("presentation.deck:", error);
  }
  // Yaroqli JSON umuman yoʻq: ish yiqiladi (pul qaytadi).
  if (!raw) throw new Error(DECK_FAILED);
  await progress(45);

  let r: Review = review(raw.slides, input, options);
  // AI slaydlarni kam qaytarsa: yetishmaganlari alohida soʻraladi (tanlangan son saqlanadi).
  if (r.missing > 0) {
    const need = r.missing;
    const more = await askDeck(morePrompt(input, r), need, () => ({ title: input.topic, slides: mockTypedDeck(input).slides.slice(2, 2 + need) })).catch((error: unknown) => {
      console.warn("presentation.more:", error);
      return undefined;
    });
    if (more) r = review(applyRepair(r, { fixes: [], extra: more.slides.slice(0, need) }, input.limits), input, options);
  }
  for (let round = 0; round < MAX_REPAIRS && (r.problems.length || r.missing || r.noSummary); round++) {
    try {
      const fix = await ai.json("presentation.repair", {
        system,
        prompt: repairPrompt(input, r),
        maxTokens: Math.min(16_000, deckTokens(input, r.problems.length + r.missing + 1)),
        name: "presentation_fix",
        schema: repairSchema,
        strict: false,
        mock: () => ({ fixes: [], extra: [] }),
      });
      r = review(applyRepair(r, fix, input.limits), input, options);
    } catch (error) {
      // Tuzatish ishlamasa ham taqdimot bor: qolganini kod tuzatadi.
      if (!(error instanceof AiError)) throw error;
      break;
    }
    await progress(45 + (round + 1) * 15);
  }
  const settled = settle(r, input, { ...options, deckTitle: raw.title });
  await progress(80);

  // Titul: foydalanuvchi bergan fan va muallif qatorlari.
  const named = (label: string | undefined, name: string) => (label ? `${label}: ${name}` : name);
  const meta = [answers.author ? named(labels?.preparedBy, String(answers.author)) : "", answers.teacher ? named(labels?.acceptedBy, String(answers.teacher)) : ""].filter(Boolean);
  const [cover, ...rest] = settled.slides;
  const coverData: SlideValues = { ...cover!.data, ...(input.subject ? { subtitle: clampValue({ kind: "text", max: 120 }, input.subject) } : {}), meta };
  const bodyTitles = rest.filter((s) => s.kind !== "plan" && s.kind !== "summary").map((s) => String(s.data.title ?? s.data.question ?? "")).filter(Boolean);

  const slides: TypedSlide[] = [{ ...cover!, data: coverData }];
  for (const s of rest) {
    if (s.kind === "plan") {
      // Reja: foydalanuvchi yozgani, aks holda AI bandlari, ular ham boʻlmasa slayd sarlavhalari.
      const ai = Array.isArray(s.data.items) ? (s.data.items as string[]).map(cleanItem).filter(Boolean) : [];
      const items = input.outline.length ? input.outline : ai.length >= 3 ? ai : bodyTitles;
      const data = clampValue(objectOf("plan", input.limits), { title: labels?.agenda ?? s.data.title ?? "Reja", items }) as SlideValues;
      if ((data.items as string[]).length >= 3) slides.push({ ...s, data });
      continue;
    }
    // Doimiy sarlavha koddagi lugʻatdan (AI tarjimasiga bogʻliq emas).
    if (s.kind === "summary" && labels) {
      slides.push({ ...s, data: { ...s.data, title: labels.conclusion } });
      continue;
    }
    slides.push(s);
  }
  if (!slides.some((s) => s.kind === "summary") && bodyTitles.length >= 3) {
    slides.push({ kind: "summary", data: clampValue(objectOf("summary", input.limits), { title: labels?.conclusion ?? "Xulosa", points: bodyTitles.slice(0, 6) }) as SlideValues });
  }
  slides.push({ kind: "thanks", data: { title: labels?.thanks ?? "Rahmat!", subtitle: String(coverData.title ?? "") } });

  // Imlo, savol-javob turlarining javoblari maʼruzachi izohiga.
  const final: TypedSlide[] = slides.map((s) => {
    const data = spellData(s.data, spell) as SlideValues;
    const answer = SLIDE_DEFS[s.kind].answers?.(data);
    const notes = [s.notes ? spell(s.notes) : "", answer ?? ""].filter(Boolean).join("\n\n");
    return { kind: s.kind, data, ...(notes ? { notes } : {}) };
  });

  const deck: TypedDeck = attachMath({ version: 2, title: String(coverData.title ?? input.topic), theme: theme.id, ...(dynamic ? { themeData: theme } : {}), slides: final });
  // Shablon tanlanmagan: .pptx foydalanuvchi «Tasdiqlash»ni bosganda (tanlangan shablon bilan) yasaladi.
  const pptx = awaitingTemplate ? null : await buildPptx(deck);

  // Har taqdimot boʻyicha sarf (ApiUsage da har chaqiruv alohida ham yozilgan).
  const usage = await db.apiUsage.aggregate({ where: { jobId: job.id }, _sum: { inputTokens: true, outputTokens: true, cacheReadTokens: true, cacheWriteTokens: true, costUsd: true }, _count: true });
  console.info(
    `Taqdimot ${job.id}: ${final.length} slayd, ${usage._count} AI chaqiruv, kirish ${usage._sum.inputTokens ?? 0} (+kesh ${usage._sum.cacheReadTokens ?? 0}/${usage._sum.cacheWriteTokens ?? 0}), chiqish ${usage._sum.outputTokens ?? 0}, $${(usage._sum.costUsd ?? 0).toFixed(4)}; qisqartirildi ${settled.clamped}, roʻyxatga aylandi ${settled.listed}`,
  );

  return {
    result: deck as unknown as Record<string, never>,
    files: pptx ? [{ kind: "PPTX", name: safeName(job.title, "pptx"), data: pptx }] : [],
  };
};
