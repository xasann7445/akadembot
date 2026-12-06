import { findTheme } from "../../templates/themes.js";
import path from "node:path";
import { z } from "zod";
import { PREMIUM_LAYOUTS, type DeckData, type SlideData } from "@akadembot/shared";
import { cleanItem, cleanItems, normalizeText } from "../../ai/clean.js";
import { orthography } from "../../ai/orthography.js";
import { mockDeck } from "../../ai/mock-content/deck.js";
import { systemPrompt } from "../../ai/prompts.js";
import { DECK_LABELS } from "../../documents/labels.js";
import { buildPptx, type SlideImage } from "../../documents/pptx.js";
import { safeName } from "../../files/storage.js";
import { stockImage } from "../../images/provider.js";
import { placeholderImage } from "../../images/placeholder.js";
import type { Generator } from "../types.js";

const line = z.string().max(600);

const STANDARD_LAYOUTS = ["imageText", "bullets", "twoColumns", "stats", "conclusion"] as const;
const PREMIUM_CONTENT_LAYOUTS = [...STANDARD_LAYOUTS, ...PREMIUM_LAYOUTS] as const;

const slideShape = {
  title: z.string().min(1).max(200),
  bullets: z.array(line).max(12),
  stats: z.array(z.object({ value: z.string().max(30), label: z.string().max(120) })).max(6),
  imageQuery: z.string().max(200),
  notes: z.string().max(2000),
};

const standardSlide = z.object({ layout: z.enum(STANDARD_LAYOUTS), ...slideShape });
const premiumSlide = z.object({
  layout: z.enum(PREMIUM_CONTENT_LAYOUTS),
  ...slideShape,
  steps: z.array(z.object({ head: z.string().max(60), text: z.string().max(300) })).max(6),
  table: z.object({ heads: z.array(z.string().max(60)).max(3), rows: z.array(z.array(z.string().max(160)).max(3)).max(5) }),
});

const deckSchema = <T extends z.ZodType>(slide: T) =>
  z.object({
    title: z.string().min(1).max(200),
    subtitle: z.string().max(300),
    agendaTitle: z.string().min(1).max(80),
    agenda: z.array(z.string().max(200)).min(1).max(12),
    thanks: z.string().min(1).max(120),
    slides: z.array(slide).min(1).max(40),
  });

interface DeckOut {
  title: string;
  subtitle: string;
  agendaTitle: string;
  agenda: string[];
  thanks: string;
  slides: ContentSlide[];
}

type ContentSlide = Omit<z.infer<typeof standardSlide>, "layout"> & Partial<Pick<z.infer<typeof premiumSlide>, "steps" | "table">> & { layout: SlideData["layout"] };

/** Premium: bir batchda soʻraladigan slaydlar soni (javob uzilib qolmasligi uchun). */
const PREMIUM_BATCH = 8;
/** Premium: rasmli slaydlarning minimal ulushi. */
const PREMIUM_IMAGE_SHARE = 0.7;

const DENSITY: Record<string, string> = {
  veryShort: "3 bullets per slide, at most 6 words each",
  short: "3-4 bullets per slide, at most 10 words each",
  detailed: "4 bullets per slide, one sentence of at most 18 words each",
  veryDetailed: "5 bullets per slide, up to 28 words each",
};

/** Matnlarni tozalaydi; statistikasi yoʻq "stats" slaydi oddiy roʻyxatga aylanadi. */
function normalize(slide: ContentSlide, premium: boolean): SlideData {
  const stats = slide.stats
    .map((s) => ({ value: normalizeText(s.value), label: cleanItem(s.label) }))
    .filter((s) => s.value && s.label);
  const steps = (slide.steps ?? []).map((s) => ({ head: cleanItem(s.head), text: cleanItem(s.text) })).filter((s) => s.head && s.text);
  const heads = (slide.table?.heads ?? []).map(cleanItem).filter(Boolean);
  const rows = (slide.table?.rows ?? []).map((row) => row.map(cleanItem)).filter((row) => row.some(Boolean));
  const bullets = cleanItems(slide.bullets);
  // Maʼlumoti yetarli boʻlmagan maxsus slayd oddiy roʻyxatga aylanadi.
  let layout = slide.layout;
  if (layout === "stats" && stats.length === 0) layout = "bullets";
  if ((layout === "timeline" || layout === "process") && steps.length < 3) layout = "bullets";
  if (layout === "comparison" && (heads.length < 2 || rows.length < 2)) layout = "bullets";
  if (layout === "quote" && bullets.length === 0) layout = "bullets";
  if (!premium && (PREMIUM_LAYOUTS as readonly string[]).includes(layout)) layout = "bullets";
  return {
    layout,
    title: cleanItem(slide.title),
    bullets,
    stats,
    ...(layout === "timeline" || layout === "process" ? { steps } : {}),
    ...(layout === "comparison" ? { table: { heads, rows: rows.map((row) => heads.map((_, i) => row[i] ?? "")) } } : {}),
    imageQuery: slide.imageQuery,
    notes: normalizeText(slide.notes),
  };
}

/** Premium: deyarli har slaydda rasm boʻlishi uchun oddiy roʻyxat slaydlari rasmli maketga oʻtadi. */
function withMorePhotos(slides: SlideData[]): SlideData[] {
  const photo = (s: SlideData) => s.layout === "imageText" || s.layout === "quote";
  const body = slides.slice(0, -1);
  let have = body.filter(photo).length;
  return slides.map((slide, i) => {
    const eligible = i < body.length && (slide.layout === "bullets" || (slide.layout === "twoColumns" && have < body.length * PREMIUM_IMAGE_SHARE));
    if (!eligible) return slide;
    have++;
    return { ...slide, layout: "imageText" };
  });
}

export const presentationGenerator: Generator = async ({ db, ai, answers, env, storage, folder, job, progress }) => {
  const topic = String(answers.topic);
  const language = String(answers.language);
  const total = Number(answers.slides);
  const chapters = Number(answers.chapters) || 4;
  const premium = answers.tier === "premium";
  // Premium: matn kamida "Batafsil" boʻladi.
  const density = premium && ["veryShort", "short"].includes(String(answers.density)) ? "detailed" : String(answers.density);
  const found = await findTheme(db, String(answers.template));
  const theme = found.theme;
  // Reja slaydi faqat "AI tuzsin" yoki "Oʻzim yozaman" da boʻladi; "Rejasiz"da tuzilmani AI belgilaydi.
  const withAgenda = answers.planMode === "ai" || answers.planMode === "manual";
  const plan = String(answers.planMode === "manual" ? (answers.planText ?? "") : "")
    .split("\n")
    .map(cleanItem)
    .filter(Boolean)
    .slice(0, 8);
  // Titul, (reja) va rahmat slaydlari alohida: jami sahifa soni oʻzgarmaydi.
  const count = total - (withAgenda ? 3 : 2);

  const request = (need: number, covered: string[], last: boolean) =>
    ai.json("presentation.deck", {
      system: systemPrompt("You are an expert presentation designer for students and teachers.", language),
      prompt: [
        `Create the content of a presentation about: "${topic}".`,
        answers.subject ? `School subject: ${String(answers.subject)}.` : "",
        plan.length ? `Follow this outline given by the user:\n<source>${plan.join("\n")}</source>` : withAgenda
          ? `Organise it into ${chapters} chapters; list them in "agenda".`
          : 'Choose the structure of the presentation yourself, with a logical flow. Still return a short "agenda" list (it is not shown).',
        last ? `Return exactly ${need} items in "slides". The last one has layout "conclusion".` : `Return exactly ${need} items in "slides". None of them is a conclusion: use layout "conclusion" for no item.`,
        covered.length ? `These slides already exist, do not repeat them: ${covered.join("; ")}.` : "",
        premium
          ? [
              `Layouts: about 70% of the slides use "imageText" (a photo with text); ${PREMIUM_LAYOUTS.join(", ")} and "stats" appear where the content fits them; avoid plain "bullets".`,
              '"timeline" and "process": 3-6 items in "steps" (short "head" such as a year or step name, and one sentence "text"). "comparison": "table.heads" with 2-3 column names and 3-5 "table.rows" of the same width. "quote": one real, well-known quotation in bullets[0] (no invention; if unsure use another layout) and its author in the title.',
              "For layouts that do not use them leave \"steps\" empty and \"table\" as {heads: [], rows: []}.",
            ].join("\n")
          : "Vary the layouts: use imageText for about every second slide, twoColumns for comparisons, bullets for lists.",
        'Use layout "stats" only for widely known, reliable figures, with 2-4 items in "stats"; if in doubt, do not use it and leave "stats" empty.',
        "Bullets are plain phrases: no numbering, dashes or bullet characters at the start.",
        `Text amount: ${DENSITY[density] ?? DENSITY.short}.`,
        premium
          ? 'For every slide give "imageQuery": 2-4 English words for a photo search, and "notes": 3-5 sentences the speaker can read aloud, expanding on the slide.'
          : 'For every slide give "imageQuery": 2-4 English words for a photo search, and "notes": 1-3 sentences for the speaker.',
        '"agendaTitle" is the word for "Outline" and "thanks" is a short thank-you phrase, both in the presentation language.',
      ]
        .filter(Boolean)
        .join("\n"),
      maxTokens: Math.min(14_000, need * (premium ? 800 : density === "veryDetailed" ? 450 : 320) + 800),
      name: "presentation_deck",
      schema: (premium ? deckSchema(premiumSlide) : deckSchema(standardSlide)) as unknown as z.ZodType<DeckOut>,
      mock: () => mockDeck({ topic, language, count: need, chapters, density, plan, premium, offset: covered.length, last }) as unknown as DeckOut,
    });

  await progress(10);
  // Premium uzun javob beradi: slaydlar kichik boʻlaklarda soʻraladi.
  const batch = premium ? PREMIUM_BATCH : count;
  let deck: DeckOut | null = null;
  let slides: ContentSlide[] = [];
  for (let attempt = 0; slides.length < count && attempt < 8; attempt++) {
    const need = Math.min(batch, count - slides.length);
    const part = await request(need, slides.map((s) => s.title), slides.length + need >= count);
    deck ??= part;
    if (part.slides.length === 0) break;
    // Oraliq boʻlakdagi "conclusion" oddiy roʻyxatga aylanadi.
    const fixed = part.slides.map((slide, i) => (slide.layout === "conclusion" && !(slides.length + i === count - 1) ? { ...slide, layout: "bullets" as const } : slide));
    slides = [...slides, ...fixed];
    await progress(10 + Math.min(40, (slides.length / count) * 45));
  }
  if (!deck) throw new Error("deck_empty");
  if (slides.length > count) slides = [...slides.slice(0, count - 1), slides.at(-1)!];
  await progress(55);

  // Doimiy sarlavhalar koddagi lugʻatdan olinadi, AI javobiga bogʻliq emas.
  const labels = DECK_LABELS[language];
  const named = (label: string | undefined, name: string) => (label ? `${label}: ${name}` : name);
  // Ism kiritilmagan qator titulga chiqmaydi.
  const meta = [
    answers.author ? named(labels?.preparedBy, String(answers.author)) : "",
    answers.teacher ? named(labels?.acceptedBy, String(answers.teacher)) : "",
  ].filter(Boolean);
  const title = cleanItem(deck.title);
  let content = slides.map((slide) => normalize(slide, premium)).map((slide, i, list): SlideData => {
    if (i !== list.length - 1) return slide;
    return { ...slide, layout: "conclusion", title: labels?.conclusion ?? slide.title };
  });
  if (premium) content = withMorePhotos(content);
  const all: SlideData[] = [
    { layout: "title", title, subtitle: answers.subject ? String(answers.subject) : normalizeText(deck.subtitle), bullets: meta },
    ...(withAgenda ? [{ layout: "agenda" as const, title: labels?.agenda ?? cleanItem(deck.agendaTitle), bullets: (plan.length ? plan : cleanItems(deck.agenda)).slice(0, 8) }] : []),
    ...content,
    { layout: "thanks", title: labels?.thanks ?? cleanItem(deck.thanks), subtitle: title, bullets: [] },
  ];

  const images = new Map<number, SlideImage>();
  const withImages = all.map((slide, index) => ({ slide, index })).filter(({ slide }) => slide.layout === "imageText" || slide.layout === "quote");
  for (const [n, { slide, index }] of withImages.entries()) {
    const photo = await stockImage(env, slide.imageQuery || topic, n);
    const image: SlideImage = photo ? { data: photo, type: "jpeg" } : { data: placeholderImage(theme.accent, theme.accent2, n), type: "png" };
    images.set(index, image);
    const saved = await storage.save(path.posix.join(folder, "images"), image.type === "jpeg" ? "jpg" : "png", image.data);
    slide.image = path.posix.basename(saved);
    await progress(55 + ((n + 1) / withImages.length) * 30);
  }

  // Titul va barcha slaydlardagi matn bir xil imloda.
  const spell = orthography(language);
  for (const slide of all) {
    slide.title = spell(slide.title);
    if (slide.subtitle) slide.subtitle = spell(slide.subtitle);
    slide.bullets = slide.bullets.map(spell);
    if (slide.stats) slide.stats = slide.stats.map((s) => ({ value: spell(s.value), label: spell(s.label) }));
    if (slide.notes) slide.notes = spell(slide.notes);
  }
  const data: DeckData = { title: spell(title), theme: theme.id, ...(found.dynamic ? { themeData: theme } : {}), slides: all };
  const pptx = await buildPptx(data, images);

  return {
    result: data as unknown as Record<string, never>,
    files: [{ kind: "PPTX", name: safeName(job.title, "pptx"), data: pptx }],
  };
};
