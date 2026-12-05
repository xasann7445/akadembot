import path from "node:path";
import { z } from "zod";
import { findDeckTheme, type DeckData, type SlideData } from "@akadembot/shared";
import { mockDeck } from "../../ai/mock-content/deck.js";
import { systemPrompt } from "../../ai/prompts.js";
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

const LABELS: Record<string, [by: string, teacher: string]> = {
  uz: ["Tayyorladi", "Qabul qildi"],
  "uz-new": ["Tayyorladi", "Qabul qildi"],
  "uz-cyrl": ["Тайёрлади", "Қабул қилди"],
  ru: ["Подготовил(а)", "Принял(а)"],
  en: ["Prepared by", "Reviewed by"],
};

/** Statistikasi yoʻq "stats" slaydi oddiy roʻyxatga aylanadi. */
const normalize = (slide: ContentSlide): SlideData => ({
  ...slide,
  layout: slide.layout === "stats" && slide.stats.length === 0 ? "bullets" : slide.layout,
});

export const presentationGenerator: Generator = async ({ ai, answers, env, storage, folder, userName, job, progress }) => {
  const topic = String(answers.topic);
  const language = String(answers.language);
  const total = Number(answers.slides);
  const chapters = Number(answers.chapters);
  const density = String(answers.density);
  const theme = findDeckTheme(String(answers.template));
  const plan = String(answers.planText ?? "")
    .split("\n")
    .map((s) => s.replace(/^\s*\d+[.)]\s*/, "").trim())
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
        'Use layout "stats" only for figures you are sure about, with 2-4 items in "stats"; otherwise leave "stats" empty.',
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

  const [byLabel, teacherLabel] = LABELS[language] ?? LABELS.en!;
  const meta = [`${byLabel}: ${userName}`, answers.teacher ? `${teacherLabel}: ${String(answers.teacher)}` : ""].filter(Boolean);
  const all: SlideData[] = [
    { layout: "title", title: deck.title, subtitle: answers.subject ? String(answers.subject) : deck.subtitle, bullets: meta },
    { layout: "agenda", title: deck.agendaTitle, bullets: (plan.length ? plan : deck.agenda).slice(0, 8) },
    ...slides.map(normalize),
    { layout: "thanks", title: deck.thanks, subtitle: deck.title, bullets: [] },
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

  const data: DeckData = { title: deck.title, theme: theme.id, slides: all };
  const pptx = await buildPptx(data, images);

  return {
    result: data as unknown as Record<string, never>,
    files: [{ kind: "PPTX", name: safeName(job.title, "pptx"), data: pptx }],
  };
};
