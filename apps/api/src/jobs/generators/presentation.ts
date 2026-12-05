import path from "node:path";
import { z } from "zod";
import { findDeckTheme, type DeckData, type SlideData } from "@akadembot/shared";
import { cleanItem, cleanItems, normalizeText } from "../../ai/clean.js";
import { orthography } from "../../ai/orthography.js";
import { mockDeck } from "../../ai/mock-content/deck.js";
import { systemPrompt } from "../../ai/prompts.js";
import { DECK_LABELS } from "../../documents/labels.js";
import { buildPptx, type SlideImage } from "../../documents/pptx.js";
import { safeName } from "../../files/storage.js";
import { pexelsImage } from "../../images/pexels.js";
import { placeholderImage } from "../../images/placeholder.js";
import type { Generator } from "../types.js";

const line = z.string().max(600);

const contentSlide = z.object({
  layout: z.enum(["imageText", "bullets", "twoColumns", "stats", "conclusion"]),
  title: z.string().min(1).max(200),
  bullets: z.array(line).max(12),
  stats: z.array(z.object({ value: z.string().max(30), label: z.string().max(120) })).max(6),
  imageQuery: z.string().max(200),
  notes: z.string().max(2000),
});

const deckSchema = z.object({
  title: z.string().min(1).max(200),
  subtitle: z.string().max(300),
  agendaTitle: z.string().min(1).max(80),
  agenda: z.array(z.string().max(200)).min(1).max(12),
  thanks: z.string().min(1).max(120),
  slides: z.array(contentSlide).min(1).max(40),
});

type ContentSlide = z.infer<typeof contentSlide>;

const DENSITY: Record<string, string> = {
  veryShort: "3 bullets per slide, at most 6 words each",
  short: "3-4 bullets per slide, at most 10 words each",
  detailed: "4 bullets per slide, one sentence of at most 18 words each",
  veryDetailed: "5 bullets per slide, up to 28 words each",
};

/** Matnlarni tozalaydi; statistikasi yoʻq "stats" slaydi oddiy roʻyxatga aylanadi. */
function normalize(slide: ContentSlide): SlideData {
  const stats = slide.stats
    .map((s) => ({ value: normalizeText(s.value), label: cleanItem(s.label) }))
    .filter((s) => s.value && s.label);
  return {
    ...slide,
    layout: slide.layout === "stats" && stats.length === 0 ? "bullets" : slide.layout,
    title: cleanItem(slide.title),
    bullets: cleanItems(slide.bullets),
    stats,
    notes: normalizeText(slide.notes),
  };
}

export const presentationGenerator: Generator = async ({ ai, answers, env, storage, folder, job, progress }) => {
  const topic = String(answers.topic);
  const language = String(answers.language);
  const total = Number(answers.slides);
  const chapters = Number(answers.chapters);
  const density = String(answers.density);
  const theme = findDeckTheme(String(answers.template));
  const plan = String(answers.planText ?? "")
    .split("\n")
    .map(cleanItem)
    .filter(Boolean)
    .slice(0, 8);
  // Titul, reja va rahmat slaydlari alohida.
  const count = total - 3;

  const request = (need: number, covered: string[]) =>
    ai.json("presentation.deck", {
      system: systemPrompt("You are an expert presentation designer for students and teachers.", language),
      prompt: [
        `Create the content of a presentation about: "${topic}".`,
        answers.subject ? `School subject: ${String(answers.subject)}.` : "",
        plan.length ? `Follow this outline given by the user:\n<source>${plan.join("\n")}</source>` : `Organise it into ${chapters} chapters; list them in "agenda".`,
        `Return exactly ${need} items in "slides". The last one has layout "conclusion".`,
        covered.length ? `These slides already exist, do not repeat them: ${covered.join("; ")}.` : "",
        "Vary the layouts: use imageText often, twoColumns for comparisons, bullets for lists.",
        'Use layout "stats" only for widely known, reliable figures, with 2-4 items in "stats"; if in doubt, do not use it and leave "stats" empty.',
        "Bullets are plain phrases: no numbering, dashes or bullet characters at the start.",
        `Text amount: ${DENSITY[density] ?? DENSITY.short}.`,
        'For every slide give "imageQuery": 2-4 English words for a photo search, and "notes": 1-3 sentences for the speaker.',
        '"agendaTitle" is the word for "Outline" and "thanks" is a short thank-you phrase, both in the presentation language.',
      ]
        .filter(Boolean)
        .join("\n"),
      maxTokens: Math.min(12_000, need * (density === "veryDetailed" ? 450 : 320) + 800),
      name: "presentation_deck",
      schema: deckSchema,
      mock: () => mockDeck({ topic, language, count: need, chapters, density, plan }),
    });

  await progress(10);
  const deck = await request(count, []);
  let slides = deck.slides;
  if (slides.length < count) {
    const extra = await request(count - slides.length, slides.map((s) => s.title));
    const conclusion = slides.at(-1)!;
    slides = [...slides.slice(0, -1), ...extra.slides.map((s) => ({ ...s, layout: s.layout === "conclusion" ? ("bullets" as const) : s.layout })), conclusion];
  }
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
  const content = slides.map(normalize).map((slide, i, list): SlideData => {
    if (i !== list.length - 1) return slide;
    return { ...slide, layout: "conclusion", title: labels?.conclusion ?? slide.title };
  });
  const all: SlideData[] = [
    { layout: "title", title, subtitle: answers.subject ? String(answers.subject) : normalizeText(deck.subtitle), bullets: meta },
    { layout: "agenda", title: labels?.agenda ?? cleanItem(deck.agendaTitle), bullets: (plan.length ? plan : cleanItems(deck.agenda)).slice(0, 8) },
    ...content,
    { layout: "thanks", title: labels?.thanks ?? cleanItem(deck.thanks), subtitle: title, bullets: [] },
  ];

  const images = new Map<number, SlideImage>();
  const withImages = all.map((slide, index) => ({ slide, index })).filter(({ slide }) => slide.layout === "imageText");
  for (const [n, { slide, index }] of withImages.entries()) {
    const photo = env.PEXELS_API_KEY ? await pexelsImage(env.PEXELS_API_KEY, slide.imageQuery || topic, n) : null;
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
  const data: DeckData = { title: spell(title), theme: theme.id, slides: all };
  const pptx = await buildPptx(data, images);

  return {
    result: data as unknown as Record<string, never>,
    files: [{ kind: "PPTX", name: safeName(job.title, "pptx"), data: pptx }],
  };
};
