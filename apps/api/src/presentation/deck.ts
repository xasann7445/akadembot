import { z } from "zod";
import {
  BODY_SLIDE_TYPES,
  SLIDE_FIELDS,
  draftToSlide,
  fixDraft,
  hasCyrillic,
  isSlideType,
  stripMarkers,
  truncateWords,
  typeOfLayout,
  validateDraft,
  type Issue,
  type SlideData,
  type SlideDraft,
  type SlideType,
  type TypePlaceholders,
} from "@akadembot/shared";
import { cleanItem, cleanItems, normalizeText } from "../ai/clean.js";
import { AiError, type TrackedAi } from "../ai/index.js";
import { limitsPrompt, typeRule } from "./prompt.js";

/**
 * AI qaytargan taqdimot mazmunini tekshiradi va slaydlarga aylantiradi.
 *
 * AI ga ishonilmaydi: har bir slayd shablonning limitlari bilan solishtiriladi. Muammo boʻlsa
 * faqat oʻsha slayd AI dan qayta soʻraladi (eng koʻpi 2 marta), keyin matn soʻz chegarasida qisqartiriladi.
 * Natijada boʻsh slayd, {{...}} qoldigʻi yoki qutidan chiqqan matn boʻlmaydi.
 */

/** AI javobidagi bitta slayd: sxema ataylab yumshoq, haqiqiy tekshiruvni kod bajaradi (slaydlar alohida qayta soʻraladi). */
export const rawSlideSchema = z.object({
  type: z.string(),
  title: z.string(),
  bullets: z.array(z.string()),
  left: z.array(z.string()),
  right: z.array(z.string()),
  heads: z.array(z.string()),
  rows: z.array(z.array(z.string())),
  quote: z.string(),
  author: z.string(),
  notes: z.string(),
});
export type RawSlide = z.infer<typeof rawSlideSchema>;

export const deckSchema = z.object({
  title: z.string(),
  subtitle: z.string(),
  agendaTitle: z.string(),
  agenda: z.array(z.string()),
  thanks: z.string(),
  slides: z.array(rawSlideSchema),
});
export type DeckOut = z.infer<typeof deckSchema>;

/** Slayd boshiga qayta soʻrashlar soni. */
export const MAX_REPAIRS = 2;

export interface PipelineContext {
  ai: Pick<TrackedAi, "json">;
  language: string;
  /** Latin yozuvidagi til: kirill harflari xato hisoblanadi */
  latin: boolean;
  /** Shablon qoʻllaydigan turlar */
  types: Set<SlideType>;
  placeholders: Record<SlideType, TypePlaceholders>;
  /** Imlo tuzatuvchi (oʻzbekcha apostrof va hokazo) */
  spell: (text: string) => string;
  /** Xulosa slaydining doimiy sarlavhasi (til lugʻatidan) */
  conclusionLabel?: string;
}

/** AI tanlay oladigan (shablon qoʻllaydigan) turlar. */
export const allowedBody = (types: Set<SlideType>): SlideType[] => {
  const list = BODY_SLIDE_TYPES.filter((t) => types.has(t));
  return list.length ? [...list] : ["content"];
};

const str = (v: unknown) => (typeof v === "string" ? v : "");

interface Candidate {
  draft: SlideDraft;
  /** AI yozgan, lekin ruxsat etilmagan tur nomi */
  badType?: string;
}

function toCandidate(raw: RawSlide, ctx: PipelineContext): Candidate {
  const clean = (s: string) => ctx.spell(cleanItem(str(s)));
  const items = (list: unknown) => (Array.isArray(list) ? list.map((s) => clean(str(s))).filter(Boolean) : []);
  const type = isSlideType(raw.type) ? raw.type : undefined;
  const draft: SlideDraft = {
    type: type ?? "content",
    title: clean(raw.title),
    bullets: items(raw.bullets),
    left: items(raw.left),
    right: items(raw.right),
    heads: items(raw.heads),
    rows: Array.isArray(raw.rows) ? raw.rows.map((row) => (Array.isArray(row) ? row.map((c) => clean(str(c))) : [])).filter((row) => row.some(Boolean)) : [],
    quote: ctx.spell(normalizeText(str(raw.quote)).replace(/^["“«„]+|["”»“]+$/g, "")),
    author: clean(raw.author),
    notes: ctx.spell(normalizeText(str(raw.notes))).slice(0, 1500),
  };
  return { draft, ...(type ? {} : { badType: str(raw.type) || "(empty)" }) };
}

/** Bandlarga ajratib olinadigan hamma matn: slaydni "content" ga aylantirish uchun. */
const gatherTexts = (d: SlideDraft): string[] => [
  ...(d.bullets ?? []),
  ...(d.left ?? []),
  ...(d.right ?? []),
  ...(d.rows ?? []).map((row) => row.filter(Boolean).join(" — ")),
  ...(d.quote ? [d.quote] : []),
];

const sentences = (text: string): string[] =>
  (text.match(/[^.!?]+[.!?]?/g) ?? [])
    .map((s) => s.trim())
    .filter((s) => s.length > 12);

/** Kirill harfli soʻzlarni olib tashlaydi (lotin tilida oxirgi chora). */
const stripCyrillicWords = (text: string) =>
  text
    .split(" ")
    .filter((w) => !hasCyrillic(w))
    .join(" ")
    .trim();

function mapTexts(d: SlideDraft, fn: (s: string) => string): SlideDraft {
  const list = (items?: string[]) => items?.map(fn).filter(Boolean);
  return {
    ...d,
    title: d.title === undefined ? undefined : fn(d.title),
    subtitle: d.subtitle === undefined ? undefined : fn(d.subtitle),
    quote: d.quote === undefined ? undefined : fn(d.quote),
    author: d.author === undefined ? undefined : fn(d.author),
    bullets: list(d.bullets),
    left: list(d.left),
    right: list(d.right),
    heads: list(d.heads),
    rows: d.rows?.map((row) => row.map(fn)),
  };
}

/** Oxirgi chora va yakuniy tekshiruv: eng kamida bitta band kifoya (boʻsh qolmasligi muhim, bandlar soni emas). */
export const relaxed = (ph: TypePlaceholders): TypePlaceholders => Object.fromEntries(Object.entries(ph).map(([k, v]) => [k, { ...v, minItems: Math.min(v.minItems, 1) }]));

export interface SettleOptions {
  /** Oxirgi slayd: xulosa */
  last?: boolean;
  /** Mavzu: hech narsa qolmasa sarlavha shundan olinadi */
  topic: string;
}

/** Xulosa slaydi: sarlavha doimiy soʻz, bandlar AI yozganidan (boshqa tur boʻlsa — undagi matnlardan). */
function asConclusion(d: SlideDraft, ctx: PipelineContext): SlideDraft {
  const bullets = d.type === "conclusion" || d.type === "content" ? (d.bullets ?? []) : gatherTexts(d);
  return { type: "conclusion", title: ctx.conclusionLabel ?? d.title ?? "", bullets, notes: d.notes };
}

function asContent(d: SlideDraft, fallbackTitle: string): SlideDraft {
  return { type: "content", title: d.title || fallbackTitle, bullets: d.type === "content" ? (d.bullets ?? []) : gatherTexts(d), notes: d.notes };
}

function findIssues(c: Candidate, ctx: PipelineContext): Issue[] {
  const issues: Issue[] = [];
  const allowed = c.draft.type === "conclusion" || allowedBody(ctx.types).includes(c.draft.type);
  if (c.badType !== undefined || !allowed) {
    issues.push({ field: "type", code: "unknown_type", message: `type "${c.badType ?? c.draft.type}" is not allowed; use one of: ${allowedBody(ctx.types).join(", ")}` });
  }
  issues.push(...validateDraft(c.draft, ctx.placeholders[c.draft.type], { latin: ctx.latin }));
  return issues;
}

/**
 * Slaydni tekshiradi; muammo boʻlsa AI dan faqat shu slaydni qayta soʻraydi (eng koʻpi MAX_REPAIRS marta),
 * keyin avtomatik tuzatadi (soʻz chegarasida qisqartirish). Qaytgan slayd har doim limitlarga mos.
 */
export async function settleSlide(input: RawSlide, ctx: PipelineContext, options: SettleOptions): Promise<SlideDraft> {
  let candidate: Candidate = toCandidate(input, ctx);
  const shape = (c: Candidate): Candidate => {
    // Oxirgi slayd — xulosa; oraliq slaydlarda "conclusion" oddiy roʻyxat.
    if (options.last) return { draft: asConclusion(c.draft, ctx) };
    if (c.draft.type === "conclusion") return { ...c, draft: asContent(c.draft, options.topic) };
    return c;
  };
  candidate = shape(candidate);

  for (let repair = 0; ; repair++) {
    const issues = findIssues(candidate, ctx);
    if (issues.length === 0) return candidate.draft;
    if (repair >= MAX_REPAIRS) break;
    const next = await askRepair(candidate, issues, ctx, options);
    if (next) candidate = shape(next);
  }

  // Qayta soʻrash yordam bermadi: tuzatamiz. Tur notanish boʻlsa — oddiy roʻyxat.
  let draft = candidate.draft;
  if (candidate.badType !== undefined || findIssues({ draft }, ctx).some((i) => i.code === "unknown_type")) draft = options.last ? asConclusion(draft, ctx) : asContent(draft, options.topic);
  if (ctx.latin) draft = mapTexts(draft, stripCyrillicWords);
  if (!options.last && draft.type === "content" && !draft.title) draft = { ...draft, title: options.topic };
  draft = fixDraft(draft, ctx.placeholders[draft.type]);
  let remaining = validateDraft(draft, ctx.placeholders[draft.type], { latin: ctx.latin });
  if (remaining.length === 0) return draft;

  // Majburiy maydon boʻsh qolgan yoki satrlar yetmayapti: mavjud matnlardan oddiy slayd yigʻiladi.
  const pool = [...gatherTexts(candidate.draft), ...sentences(candidate.draft.notes ?? "")].map((s) => stripMarkers(ctx.latin ? stripCyrillicWords(s) : s)).filter(Boolean);
  const type: SlideType = options.last ? "conclusion" : "content";
  const rawTitle = stripMarkers(options.last ? (ctx.conclusionLabel ?? candidate.draft.title ?? "") : (candidate.draft.title ?? ""));
  const title = (ctx.latin ? stripCyrillicWords(rawTitle) : rawTitle) || stripMarkers(options.topic) || "—";
  const rescue = relaxed(ctx.placeholders[type]);
  draft = fixDraft({ type, title, bullets: pool.slice(0, rescue.bullets?.maxItems ?? 5), notes: candidate.draft.notes }, rescue);
  remaining = validateDraft(draft, rescue, { latin: ctx.latin });
  if (remaining.length > 0) throw new Error(`slide_invalid: ${remaining.map((i) => i.message).join("; ")}`);
  return draft;
}

const slideJson = (d: SlideDraft) => {
  const fields = SLIDE_FIELDS[d.type].map((f) => f.name);
  return JSON.stringify(Object.fromEntries([["type", d.type], ...fields.map((f) => [f, (d as unknown as Record<string, unknown>)[f] ?? (f === "rows" || f === "heads" ? [] : "")])]));
};

/** Muammoli slaydni AI ga qaytarib, tuzatilgan variantni oladi. Soʻrov xato bersa null (keyingi urinish yoki avtomatik tuzatish). */
async function askRepair(c: Candidate, issues: Issue[], ctx: PipelineContext, options: SettleOptions): Promise<Candidate | null> {
  const target: SlideType = options.last ? "conclusion" : c.badType !== undefined || !allowedBody(ctx.types).includes(c.draft.type) ? allowedBody(ctx.types)[0]! : c.draft.type;
  const prompt = [
    "Rewrite this presentation slide so that it satisfies every limit. Keep the meaning, the facts and the language; shorten the text where needed.",
    `Return one slide with type "${target}".`,
    `Limits: ${typeRule(target, ctx.placeholders[target])}`,
    `Fill only the fields of that type; leave other fields empty ("" or []).`,
    `Current slide: ${slideJson(c.draft)}`,
    `Problems:\n${issues.map((i) => `- ${i.message}`).join("\n")}`,
    ctx.latin ? "Use only Latin letters: no Cyrillic." : "",
  ]
    .filter(Boolean)
    .join("\n");
  try {
    const raw = await ctx.ai.json("presentation.slide", {
      system: SYSTEM_REPAIR,
      prompt,
      maxTokens: 1500,
      name: "presentation_slide",
      schema: rawSlideSchema,
      mock: () => ({ ...emptyRaw(), type: target, title: c.draft.title ?? "", bullets: c.draft.bullets ?? [], left: c.draft.left ?? [], right: c.draft.right ?? [], heads: c.draft.heads ?? [], rows: c.draft.rows ?? [], quote: c.draft.quote ?? "", author: c.draft.author ?? "" }),
    });
    return toCandidate({ ...raw, type: target }, ctx);
  } catch (error) {
    // Rad etish ham, uzilgan javob ham: shu slayd uchun keyingi urinishga oʻtamiz.
    if (error instanceof AiError || error instanceof z.ZodError) return null;
    throw error;
  }
}

const SYSTEM_REPAIR = "You edit one slide of a presentation so that it fits its template. Output only the corrected slide.";

export const emptyRaw = (): RawSlide => ({ type: "content", title: "", bullets: [], left: [], right: [], heads: [], rows: [], quote: "", author: "", notes: "" });

// ---------- titul, reja, rahmat ----------

export interface HeaderInput {
  title: string;
  subtitle: string;
  /** Taglavha foydalanuvchi yozgan (masalan, fan nomi): AI ga qaytarilmaydi, faqat sigʻmasa qisqartiriladi */
  subtitleFromUser?: boolean;
  /** Muallif/oʻqituvchi qatorlari */
  meta: string[];
}

/** Titul slaydi: sarlavha limitdan oshsa AI dan qayta soʻraladi, keyin qisqartiriladi. */
export async function settleTitle(input: HeaderInput, ctx: PipelineContext, topic: string): Promise<SlideData> {
  const ownSubtitle = input.subtitleFromUser ? normalizeText(input.subtitle) : "";
  let draft: SlideDraft = { type: "title", title: ctx.spell(cleanItem(input.title)), subtitle: input.subtitleFromUser ? undefined : ctx.spell(normalizeText(input.subtitle)) };
  for (let repair = 0; ; repair++) {
    const issues = validateDraft(draft, ctx.placeholders.title, { latin: ctx.latin });
    if (issues.length === 0) break;
    if (repair >= MAX_REPAIRS) {
      draft = fixDraft(ctx.latin ? mapTexts(draft, stripCyrillicWords) : draft, ctx.placeholders.title);
      if (!draft.title) draft = { ...draft, title: truncateWords(topic, ctx.placeholders.title.title?.maxChars ?? 60) };
      break;
    }
    try {
      const raw = await ctx.ai.json("presentation.slide", {
        system: SYSTEM_REPAIR,
        prompt: [
          "Rewrite the title and subtitle of a presentation so that they satisfy the limits. Keep the meaning and the language.",
          `Limits: ${typeRule("title", ctx.placeholders.title)}`,
          `Current: ${JSON.stringify({ title: draft.title, subtitle: draft.subtitle ?? "" })}`,
          `Problems:\n${issues.map((i) => `- ${i.message}`).join("\n")}`,
          'Put the title in "title" and the subtitle in "quote"; leave other fields empty.',
        ].join("\n"),
        maxTokens: 600,
        name: "presentation_slide",
        schema: rawSlideSchema,
        mock: () => ({ ...emptyRaw(), type: "title", title: draft.title ?? "", quote: draft.subtitle ?? "" }),
      });
      draft = { type: "title", title: ctx.spell(cleanItem(raw.title)) || draft.title, subtitle: input.subtitleFromUser ? undefined : ctx.spell(normalizeText(raw.quote)) || draft.subtitle };
    } catch (error) {
      if (!(error instanceof AiError || error instanceof z.ZodError)) throw error;
    }
  }
  if (ownSubtitle) draft = { ...draft, subtitle: truncateWords(ownSubtitle, ctx.placeholders.title.subtitle?.maxChars ?? 80) };
  const meta = input.meta.map((line) => truncateWords(ctx.spell(normalizeText(line)), 70)).filter(Boolean);
  return draftToSlide({ ...draft, bullets: meta });
}

/** Kod yasaydigan slayd (rahmat): matn limitga sigʻadi, aks holda qisqartiriladi. */
export function plainSlide(draft: SlideDraft, ctx: PipelineContext): SlideData {
  const fixed = fixDraft(ctx.latin ? mapTexts(draft, stripCyrillicWords) : draft, ctx.placeholders[draft.type]);
  return draftToSlide(fixed);
}

/** Reja slaydi bandlari (foydalanuvchi yoki AI): qisqa, takrorsiz. */
export const agendaItems = (items: string[], spell: (s: string) => string): string[] =>
  cleanItems(items)
    .map((s) => truncateWords(spell(s), 80))
    .filter(Boolean)
    .slice(0, 8);

export { limitsPrompt };

/**
 * Tayyor slaydlarni oxirgi marta tekshiradi: boʻsh majburiy maydon, {{...}} qoldigʻi yoki limitdan
 * oshgan matn qolgan boʻlsa taqdimot yaratilmaydi (foydalanuvchiga nuqsonli fayl berilmaydi).
 */
export function assertDeckClean(slides: SlideData[], ctx: Pick<PipelineContext, "placeholders" | "latin">): void {
  for (const [i, slide] of slides.entries()) {
    const fail = (why: string) => {
      throw new Error(`deck_invalid: slayd ${i + 1} (${slide.layout}): ${why}`);
    };
    const texts = [slide.title, slide.subtitle ?? "", ...slide.bullets, ...(slide.left ?? []), ...(slide.right ?? []), ...(slide.table?.heads ?? []), ...(slide.table?.rows.flat() ?? [])];
    if (texts.some((t) => /\{\{|\}\}/.test(t))) fail("{{...}} qoldigʻi");
    if (slide.layout === "agenda") {
      if (slide.bullets.length === 0 || slide.bullets.length > 8) fail("reja bandlari");
      continue;
    }
    const type = typeOfLayout(slide.layout);
    const draft: SlideDraft = {
      type,
      title: slide.title,
      subtitle: slide.subtitle,
      bullets: slide.bullets,
      left: slide.left,
      right: slide.right,
      heads: slide.table?.heads,
      rows: slide.table?.rows,
      ...(type === "quote" ? { quote: slide.bullets[0], author: slide.subtitle } : {}),
    };
    // Titul slaydidagi bandlar — muallif qatorlari (limit maydoni emas).
    if (type === "title") draft.bullets = undefined;
    // Titul taglavhasi foydalanuvchi yozgan boʻlishi mumkin (masalan, kirillcha fan nomi): faqat sigʻishi tekshiriladi.
    const issues = validateDraft(draft, relaxed(ctx.placeholders[type]), { latin: ctx.latin && type !== "title" });
    if (issues.length) fail(issues.map((x) => x.message).join("; "));
  }
}

