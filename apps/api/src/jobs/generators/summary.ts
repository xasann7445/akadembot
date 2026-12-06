import { z } from "zod";
import type { FileRef, SummaryResult } from "@akadembot/shared";
import { cleanItem } from "../../ai/clean.js";
import { orthography } from "../../ai/orthography.js";
import { toScript } from "../../ai/script.js";
import { systemPrompt } from "../../ai/prompts.js";
import { summaryDocx } from "../../documents/summary.js";
import { countWords } from "../../documents/words.js";
import { safeName } from "../../files/storage.js";
import type { GenerationContext, Generator } from "../types.js";

/** Bir soʻrovga sigʻadigan matn hajmi (belgi). Groq bepul tarifida kichik. */
const CHUNK_CHARS: Record<string, number> = { anthropic: 30_000, mock: 6_000, groq: 8_000 };

interface SizeRule {
  /** Bitta boʻlak uchun */
  sections: string;
  points: string;
  terms: number;
  /** Yakuniy konspektdagi yuqori chegara */
  maxSections: number;
  maxTerms: number;
  style: string;
  /** Bitta javob uchun token chegarasi */
  tokens: number;
}

const SIZES: Record<string, SizeRule> = {
  short: { sections: "2-3", points: "2-3", terms: 3, maxSections: 6, maxTerms: 6, tokens: 2_500, style: "very concise: only the key ideas" },
  medium: { sections: "3-5", points: "3-4", terms: 5, maxSections: 10, maxTerms: 12, tokens: 4_000, style: "balanced: key ideas with the main supporting detail" },
  detailed: { sections: "4-6", points: "4-6", terms: 8, maxSections: 16, maxTerms: 24, tokens: 7_000, style: "thorough: every main section with its details" },
};

const LABELS: Record<string, { terms: string; conclusion: string }> = {
  uz: { terms: "Muhim atamalar va taʼriflar", conclusion: "Xulosa" },
  ru: { terms: "Важные термины и определения", conclusion: "Вывод" },
  en: { terms: "Key terms and definitions", conclusion: "Conclusion" },
};

/** Manbaga sodiqlik qoidasi: system promptga va bosqichlarga qoʻshiladi. */
const GROUNDING = [
  "STRICT RULES: use ONLY information that is explicitly in the source material. Never add facts, numbers, percentages, dates, names or examples that are not in the source, and never use your own background knowledge.",
  "Copy every number, percentage, date and name EXACTLY as written in the source (same digits, same unit). Never round, convert, estimate or recalculate them.",
  "If you are not sure that a statement, number or definition is supported by the source, leave that part out. A shorter, correct result is better than a longer one with a guess.",
  "Include a term only if the source itself defines or explains it.",
  "Output a JSON object.",
].join("\n");

const text = (max: number) => z.string().min(1).max(max);
const sectionsShape = {
  sections: z.array(z.object({ heading: text(200), points: z.array(text(500)).min(1).max(12) })).min(1).max(24),
  terms: z.array(z.object({ term: text(120), definition: text(500) })).max(40),
};
const partialSchema = z.object(sectionsShape);
const finalSchema = z.object({ title: text(200), ...sectionsShape, conclusion: z.array(text(500)).min(1).max(8) });
type Partial = z.infer<typeof partialSchema>;
type Final = z.infer<typeof finalSchema>;

/** Matnni abzas chegarasida, belgilangan hajmdan oshmaydigan boʻlaklarga boʻladi. */
export function splitText(value: string, limit: number): string[] {
  const chunks: string[] = [];
  let current = "";
  const push = () => {
    if (current.trim()) chunks.push(current.trim());
    current = "";
  };
  // Juda uzun abzas gaplar boʻyicha, gap ham uzun boʻlsa qattiq kesiladi.
  const pieces = value
    .split(/\n+/)
    .flatMap((p) => (p.length <= limit ? [p] : (p.match(/[^.!?]+[.!?]*\s*/g) ?? [p])))
    .flatMap((p) => (p.length <= limit ? [p] : (p.match(new RegExp(`[\\s\\S]{1,${limit}}`, "g")) ?? [p])));
  for (const piece of pieces) {
    if (current.length + piece.length + 1 > limit) push();
    current += `${piece}\n`;
  }
  push();
  return chunks;
}

/** Matndagi raqamlar: "20 000" birga, "1,5" nuqtali shaklda; foiz belgisi hisobga olinmaydi. */
export function numbersIn(value: string): string[] {
  const grouped = value.replace(/\d{1,3}(?:\s\d{3})+(?!\d)/g, (m) => m.replace(/\s/g, ""));
  return (grouped.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(",", "."));
}

/** Manbada yoʻq raqam bormi (AI oʻylab topgan son yoki foiz). */
export const hasInventedNumber = (value: string, source: Set<string>) => numbersIn(value).some((n) => !source.has(n));

const sentences = (value: string) => value.replace(/\s+/g, " ").match(/[^.!?]+[.!?]+/g)?.map((s) => s.trim()) ?? [value.trim()];

function mockPartial(source: string, rule: SizeRule): Partial {
  const paragraphs = source.split(/\n+/).filter((p) => p.trim().length > 40);
  const wanted = Number(rule.sections.split("-")[1]);
  const sections = paragraphs.slice(0, wanted).map((p) => {
    const list = sentences(p);
    return { heading: list[0]!.split(/\s+/).slice(0, 6).join(" ").replace(/[.,:;!?]+$/, ""), points: list.slice(0, 3).map((s) => s.slice(0, 300)) };
  });
  if (!sections.length) sections.push({ heading: "Asosiy fikr", points: [source.slice(0, 300) || "—"] });
  const words = [...source.toLowerCase().matchAll(/\p{L}{8,}/gu)].map((m) => m[0]);
  const counts = new Map<string, number>();
  for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1);
  const terms = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, rule.terms)
    .map(([term]) => ({ term, definition: (sentences(source).find((s) => s.toLowerCase().includes(term)) ?? source).slice(0, 300) }));
  return { sections, terms };
}

function mockFinal(parts: Partial[], rule: SizeRule): Final {
  const sections = parts.flatMap((p) => p.sections).slice(0, rule.maxSections);
  const lines = sections.flatMap((s) => s.points);
  return {
    title: sections[0]?.heading ?? "Konspekt",
    sections,
    terms: parts.flatMap((p) => p.terms).slice(0, rule.maxTerms),
    conclusion: [lines[0], lines[1], lines[2]].map((l) => l ?? "—"),
  };
}

/** Yuklangan fayl yoki tashlangan matn. */
async function sourceText({ db, job, answers }: GenerationContext): Promise<string> {
  if (answers.source === "text") return String(answers.text ?? "");
  const id = ((answers.file as FileRef[] | undefined) ?? [])[0]?.id;
  const upload = id ? await db.upload.findFirst({ where: { id, userId: job.userId } }) : null;
  return upload?.text ?? "";
}

export const summaryGenerator: Generator = async (context) => {
  const { ai, answers, job, progress } = context;
  const language = String(answers.language ?? "uz");
  const rule = SIZES[String(answers.size)] ?? SIZES.medium!;
  const userTitle = answers.topic ? String(answers.topic) : undefined;
  const limit = CHUNK_CHARS[ai.provider] ?? 8_000;

  const source = (await sourceText(context)).replace(/<\/?source>/gi, "").trim();
  // Skanerlangan PDF kabi matnsiz manba ish yaratilishidan oldin ham rad etiladi.
  if (source.length < 100) throw new Error("source_unreadable");

  await progress(5);
  const system = `${systemPrompt("You are a careful study assistant who writes clear lecture notes (konspekt) from the material the user gives you.", language)}\n${GROUNDING}`;
  const chunks = splitText(source, limit);

  const partialPrompt = (body: string, index?: number) =>
    [
      index === undefined ? "Make notes from this material." : `Make notes from part ${index + 1} of ${chunks.length} of a longer material.`,
      `Style: ${rule.style}.`,
      `Give ${rule.sections} sections; each has a short heading and ${rule.points} bullet points (one complete sentence or phrase each), in the order of the material. Add up to ${rule.terms} important terms with a one-sentence definition taken from the material (skip terms the material does not define or explain).`,
      "No numbering or bullet characters inside strings.",
      `<source>\n${body}\n</source>`,
    ].join("\n");

  const finalPrompt = (body: string) =>
    [
      "Combine these partial notes into ONE consistent set of lecture notes. Merge sections on the same topic, remove repetition and keep the order of the material.",
      `Style: ${rule.style}. At most ${rule.maxSections} sections and ${rule.maxTerms} terms in total; each section has a heading and bullet points.`,
      '"title": a short title of the whole material.',
      '"terms": the important terms with definitions.',
      '"conclusion": 3 to 5 separate sentences summarising the whole material.',
      "No numbering or bullet characters inside strings.",
      `<source>\n${body}\n</source>`,
    ].join("\n");

  const lengthOf = (parts: Partial[]) => JSON.stringify(parts).length;
  let final: Final;
  if (chunks.length === 1) {
    final = await ai.json("summary.write", {
      system,
      prompt: `${partialPrompt(chunks[0]!)}\n"title": a short title of the material. "conclusion": 3 to 5 separate sentences summarising it.`,
      maxTokens: rule.tokens,
      name: "summary_notes",
      schema: finalSchema,
      mock: () => mockFinal([mockPartial(chunks[0]!, rule)], rule),
    });
    await progress(85);
  } else {
    let parts: Partial[] = [];
    for (const [index, chunk] of chunks.entries()) {
      parts.push(
        await ai.json("summary.chunk", {
          system,
          prompt: partialPrompt(chunk, index),
          maxTokens: Math.min(rule.tokens, 4_000),
          name: "summary_part",
          schema: partialSchema,
          mock: () => mockPartial(chunk, rule),
        }),
      );
      await progress(5 + ((index + 1) / chunks.length) * 70);
    }
    // Bir soʻrovga sigʻmasa, avval guruhlab birlashtiramiz.
    for (let round = 0; round < 4 && parts.length > 1 && lengthOf(parts) > limit; round++) {
      const groups: Partial[][] = [];
      let group: Partial[] = [];
      for (const part of parts) {
        if (group.length && lengthOf([...group, part]) > limit) {
          groups.push(group);
          group = [];
        }
        group.push(part);
      }
      groups.push(group);
      if (groups.length === parts.length) break;
      parts = await Promise.all(
        groups.map((g) =>
          g.length === 1
            ? g[0]!
            : ai.json("summary.merge", {
                system,
                prompt: `Combine these partial notes into one set of notes without repetition; keep all important points, headings in the original order.\n<source>\n${JSON.stringify(g)}\n</source>`,
                maxTokens: Math.min(rule.tokens, 4_000),
                name: "summary_part",
                schema: partialSchema,
                mock: () => ({ sections: g.flatMap((p) => p.sections), terms: g.flatMap((p) => p.terms) }),
              }),
        ),
      );
    }
    await progress(80);
    final = await ai.json("summary.final", {
      system,
      prompt: finalPrompt(JSON.stringify(parts)),
      maxTokens: rule.tokens,
      name: "summary_notes",
      schema: finalSchema,
      mock: () => mockFinal(parts, rule),
    });
    await progress(88);
  }

  // Oxirgi toʻsiq: manbada yoʻq raqam chiqqan band, taʼrif yoki sarlavha tashlab yuboriladi.
  const known = new Set(numbersIn(source));
  const ok = (value: string) => !hasInventedNumber(value, known);
  final = {
    title: ok(final.title) ? final.title : "",
    sections: final.sections.filter((s) => ok(s.heading)).map((s) => ({ ...s, points: s.points.filter(ok) })),
    terms: final.terms.filter((t) => ok(t.term) && ok(t.definition)),
    conclusion: final.conclusion.filter(ok),
  };
  if (final.conclusion.length === 0) final.conclusion = final.sections.flatMap((s) => s.points).slice(0, 3);
  if (final.sections.every((s) => s.points.length === 0)) throw new Error("source_unreadable");

  const spell = orthography(language);
  const clean = (value: string) => spell(toScript(cleanItem(value), language));
  const labels = LABELS[language] ?? LABELS.uz!;
  const result: Omit<SummaryResult, "words"> = {
    title: clean(userTitle ?? (final.title || "Konspekt")).slice(0, 200),
    sections: final.sections
      .slice(0, rule.maxSections)
      .map((s) => ({ heading: clean(s.heading), points: s.points.map(clean).filter(Boolean) }))
      .filter((s) => s.heading && s.points.length),
    termsLabel: labels.terms,
    terms: final.terms.slice(0, rule.maxTerms).map((t) => ({ term: clean(t.term), definition: clean(t.definition) })).filter((t) => t.term && t.definition),
    conclusionLabel: labels.conclusion,
    conclusion: final.conclusion.slice(0, 5).map(clean).filter(Boolean),
  };
  const everything = [result.title, ...result.sections.flatMap((s) => [s.heading, ...s.points]), ...result.terms.flatMap((t) => [t.term, t.definition]), ...result.conclusion];
  const words = countWords(everything.join(" "), language);
  const data = await summaryDocx(result);
  return {
    result: { ...result, words },
    words,
    files: [{ kind: "DOCX", name: safeName(userTitle ?? result.title ?? job.title, "docx"), data }],
  };
};
