import { usesLatinScript, type DeckData, type SlideData } from "@akadembot/shared";
import { cleanItem, normalizeText } from "../../ai/clean.js";
import { AiError } from "../../ai/index.js";
import { orthography } from "../../ai/orthography.js";
import { mockDeck } from "../../ai/mock-content/deck.js";
import { ROLES, systemPrompt } from "../../ai/prompts.js";
import { DECK_LABELS } from "../../documents/labels.js";
import { buildPptx } from "../../documents/pptx.js";
import { safeName } from "../../files/storage.js";
import { agendaItems, allowedBody, assertDeckClean, deckSchema, limitsPrompt, plainSlide, settleSlide, settleTitle, type DeckOut, type PipelineContext } from "../../presentation/deck.js";
import { generationPlan } from "../../templates/layouts.js";
import type { Generator } from "../types.js";

/** Premium: bir batchda soʻraladigan slaydlar soni (javob uzilib qolmasligi uchun). */
const PREMIUM_BATCH = 8;

const DENSITY: Record<string, string> = {
  veryShort: "3 bullets per slide, at most 6 words each",
  short: "3-4 bullets per slide, at most 10 words each",
  detailed: "4 bullets per slide, one sentence of at most 18 words each",
  veryDetailed: "5 bullets per slide, up to 28 words each",
};

export const presentationGenerator: Generator = async ({ db, ai, answers, job, progress }) => {
  const topic = String(answers.topic);
  const language = String(answers.language);
  const total = Number(answers.slides);
  const chapters = Number(answers.chapters) || 4;
  const premium = answers.tier === "premium";
  // Premium: matn kamida "Batafsil" boʻladi.
  const density = premium && ["veryShort", "short"].includes(String(answers.density)) ? "detailed" : String(answers.density);
  const plan = await generationPlan(db, String(answers.template));
  const labels = DECK_LABELS[language];
  const ctx: PipelineContext = {
    ai,
    language,
    latin: usesLatinScript(language),
    types: plan.types,
    placeholders: plan.placeholders,
    spell: orthography(language),
    conclusionLabel: labels?.conclusion,
  };
  const body = allowedBody(plan.types);
  // Reja slaydi faqat "AI tuzsin" yoki "Oʻzim yozaman" da boʻladi; "Rejasiz"da tuzilmani AI belgilaydi.
  const withAgenda = answers.planMode === "ai" || answers.planMode === "manual";
  const outline = String(answers.planMode === "manual" ? (answers.planText ?? "") : "")
    .split("\n")
    .map(cleanItem)
    .filter(Boolean)
    .slice(0, 8);
  // Titul, (reja) va rahmat slaydlari alohida: jami sahifa soni oʻzgarmaydi.
  const count = total - (withAgenda ? 3 : 2);

  const request = (need: number, covered: string[], last: boolean, boost: number) =>
    ai.json("presentation.deck", {
      system: systemPrompt(ROLES.presentation, language),
      prompt: [
        `Create the content of a presentation about: "${topic}".`,
        answers.subject ? `School subject: ${String(answers.subject)}.` : "",
        outline.length
          ? `Follow this outline given by the user:\n<source>${outline.join("\n")}</source>`
          : withAgenda
            ? `Organise it into ${chapters} chapters; list them in "agenda".`
            : 'Choose the structure of the presentation yourself, with a logical flow. Still return a short "agenda" list (it is not shown).',
        last ? `Return exactly ${need} items in "slides". The last one has type "conclusion".` : `Return exactly ${need} items in "slides". None of them has type "conclusion".`,
        covered.length ? `These slides already exist, do not repeat them: ${covered.join("; ")}.` : "",
        limitsPrompt(body, last, plan.placeholders),
        premium
          ? 'Vary the types: mostly "content", with "two_column" for contrasts, "table" where facts compare naturally and "quote" where a famous quotation fits.'
          : 'Vary the types: "content" for most slides, "two_column" for comparisons, "table" for comparing facts.',
        'Use "quote" only for a real, well-known quotation with its real author (no invention; if unsure use another type). Use "table" only for facts you are sure about.',
        "There are no images in this presentation: never mention photos, pictures or illustrations.",
        "Bullets are plain phrases: no numbering, dashes or bullet characters at the start.",
        `Text amount: ${DENSITY[density] ?? DENSITY.short}.`,
        premium ? 'For every slide give "notes": 3-5 sentences the speaker can read aloud, expanding on the slide.' : 'For every slide give "notes": 1-3 sentences for the speaker.',
        '"agendaTitle" is the word for "Outline" and "thanks" is a short thank-you phrase, both in the presentation language.',
      ]
        .filter(Boolean)
        .join("\n"),
      maxTokens: Math.round(Math.min(14_000, need * (premium ? 800 : density === "veryDetailed" ? 520 : 400) + 800) * boost),
      name: "presentation_deck",
      schema: deckSchema,
      mock: () => mockDeck({ topic, language, count: need, chapters, density, plan: outline, types: body, offset: covered.length, last }) as DeckOut,
    });

  /** Javob uzilsa (max_tokens) yoki yaroqsiz boʻlsa: kamroq slayd va kattaroq limit bilan qayta soʻraladi. */
  async function ask(need: number, covered: string[], atEnd: (n: number) => boolean): Promise<{ deck: DeckOut; need: number }> {
    let n = need;
    for (let attempt = 0; ; attempt++) {
      try {
        return { deck: await request(n, covered, atEnd(n), 1 + attempt * 0.3), need: n };
      } catch (error) {
        if (!(error instanceof AiError) || error.code === "refusal" || attempt >= 2) throw error;
        n = Math.max(1, Math.ceil(n / 2));
      }
    }
  }

  await progress(10);
  // Premium uzun javob beradi: slaydlar kichik boʻlaklarda soʻraladi.
  const batch = premium ? PREMIUM_BATCH : count;
  let deck: DeckOut | null = null;
  const content: SlideData[] = [];
  const titles: string[] = [];
  for (let attempt = 0; content.length < count && attempt < 8; attempt++) {
    const want = Math.min(batch, count - content.length);
    const part = await ask(want, titles, (n) => content.length + n >= count);
    deck ??= part.deck;
    if (part.deck.slides.length === 0) break;
    for (const raw of part.deck.slides.slice(0, part.need)) {
      if (content.length >= count) break;
      const draft = await settleSlide(raw, ctx, { last: content.length === count - 1, topic });
      content.push(plainSlide(draft, ctx));
      titles.push(draft.title ?? "");
    }
    await progress(10 + Math.min(45, (content.length / count) * 45));
  }
  if (!deck || content.length === 0) throw new Error("deck_empty");
  await progress(60);

  // Doimiy sarlavhalar koddagi lugʻatdan olinadi, AI javobiga bogʻliq emas.
  const named = (label: string | undefined, name: string) => (label ? `${label}: ${name}` : name);
  // Ism kiritilmagan qator titulga chiqmaydi.
  const meta = [answers.author ? named(labels?.preparedBy, String(answers.author)) : "", answers.teacher ? named(labels?.acceptedBy, String(answers.teacher)) : ""].filter(Boolean);
  const cover = await settleTitle({ title: deck.title, subtitle: answers.subject ? String(answers.subject) : deck.subtitle, subtitleFromUser: Boolean(answers.subject), meta }, ctx, topic);
  const all: SlideData[] = [
    cover,
    ...(withAgenda
      ? [{ layout: "agenda" as const, title: labels?.agenda ?? ctx.spell(cleanItem(deck.agendaTitle)).slice(0, 40), bullets: agendaItems(outline.length ? outline : deck.agenda, ctx.spell) }]
      : []),
    ...content,
    plainSlide({ type: "thanks", title: labels?.thanks ?? ctx.spell(cleanItem(deck.thanks)), subtitle: normalizeText(cover.title) }, ctx),
  ];
  if (withAgenda && all[1]!.bullets.length === 0) all.splice(1, 1);
  assertDeckClean(all, ctx);

  const data: DeckData = { title: cover.title, theme: plan.theme.id, ...(plan.dynamic ? { themeData: plan.theme } : {}), slides: all };
  const pptx = await buildPptx(data);

  return {
    result: data as unknown as Record<string, never>,
    files: [{ kind: "PPTX", name: safeName(job.title, "pptx"), data: pptx }],
  };
};

