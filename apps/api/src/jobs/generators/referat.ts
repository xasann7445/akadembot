import { z } from "zod";
import type { FileRef, ReferatResult } from "@akadembot/shared";
import { cleanItem, cleanItems } from "../../ai/clean.js";
import { toScript } from "../../ai/script.js";
import { paragraphs, shortTopic } from "../../ai/mock-content/text.js";
import { systemPrompt } from "../../ai/prompts.js";
import { toParagraphs } from "../../documents/common.js";
import { referatDocx, type ReferatLabels } from "../../documents/referat.js";
import { countWords } from "../../documents/words.js";
import { safeName } from "../../files/storage.js";
import type { GenerationContext, Generator } from "../types.js";
import { ensureLength } from "./length.js";
import { FIXED_LABELS } from "./referat-labels.js";

const WORDS_PER_PAGE = 270;
/** Groq bepul tarifida bir soʻrov hajmi ancha kichik. */
const CONTEXT_CHARS: Record<string, number> = { anthropic: 40_000, mock: 40_000, groq: 8_000 };

const short = z.string().min(1).max(200);

const outlineSchema = z.object({
  labels: z.object({
    work: short,
    subjectLine: short,
    topic: short,
    preparedBy: short,
    acceptedBy: short,
    contents: short,
    introduction: short,
    conclusion: short,
    references: short,
  }),
  sections: z.array(z.object({ title: short, points: z.array(z.string().max(300)).max(8) })).min(1).max(12),
  references: z.array(z.string().max(400)).max(15),
});

const MOCK_SECTIONS = [
  "Mavzuning nazariy asoslari",
  "Asosiy tushunchalar va ularning tavsifi",
  "Mavzuning tarixiy rivojlanishi",
  "Hozirgi holat tahlili",
  "Mavjud muammolar va ularning sabablari",
  "Amaliy ahamiyati",
  "Xorijiy tajriba",
  "Rivojlantirish yoʻllari",
];

/** Foydalanuvchi manbalarining matni, teng ulushlarda qisqartirilgan. */
async function sourceContext({ db, job, answers, ai }: GenerationContext): Promise<{ text: string; names: string[] }> {
  const ids = ((answers.sources as FileRef[] | undefined) ?? []).map((r) => r.id);
  if (!ids.length) return { text: "", names: [] };
  const uploads = await db.upload.findMany({ where: { id: { in: ids }, userId: job.userId } });
  const share = Math.floor((CONTEXT_CHARS[ai.provider] ?? 8_000) / uploads.length);
  const text = uploads
    .filter((u) => u.text)
    // Fayl ichidagi yopuvchi teg qobiqni buzmasin.
    .map((u) => `<source>\n${u.text.slice(0, share).replace(/<\/?source>/gi, "")}\n</source>`)
    .join("\n");
  return { text, names: uploads.map((u) => u.name) };
}

export const referatGenerator: Generator = async (context) => {
  const { ai, answers, job, stream, progress } = context;
  const topic = String(answers.topic);
  const subject = String(answers.subject);
  const language = String(answers.language);
  const pages = Number(answers.pages);
  const fixed = FIXED_LABELS[language];
  const workName = job.service === "independent" ? "independent study paper" : "referat (academic report)";
  const plan = String(answers.planText ?? "")
    .split("\n")
    .map(cleanItem)
    .filter(Boolean)
    .slice(0, 10);

  // Titul, mundarija va adabiyotlar sahifalari matn hajmiga kirmaydi.
  const bodyWords = Math.max(2, pages - 3) * WORDS_PER_PAGE;
  const sectionCount = plan.length || Math.min(8, Math.max(2, Math.round((pages - 5) / 4) + 2));
  const introWords = Math.max(120, Math.min(450, Math.round(bodyWords * 0.12)));
  const endWords = Math.max(100, Math.min(350, Math.round(bodyWords * 0.1)));
  const sectionWords = Math.max(150, Math.round((bodyWords - introWords - endWords) / sectionCount));

  await progress(5);
  const source = await sourceContext(context);
  const system = systemPrompt("You are an academic writing assistant for students.", language);

  const outline = await ai.json("referat.outline", {
    system,
    prompt: [
      `Plan a ${workName} on the topic "${topic}" for the subject "${subject}".`,
      plan.length
        ? `Use exactly these main sections given by the user, in this order:\n<source>${plan.join("\n")}</source>`
        : `Give exactly ${sectionCount} main sections (without introduction and conclusion), each with 2-4 points to cover.`,
      source.text ? `Base the plan on this material:\n${source.text}` : "",
      `"references": 5-8 entries. List only real, well-known sources you are confident exist (textbooks, laws, official organisations). If unsure, describe the type of source to consult instead of inventing a title or author.`,
      `"labels": these words in the document language: work = "${job.service === "independent" ? "Independent study" : "Report"}", subjectLine = a phrase meaning "on the subject ${subject}", topic = "Topic", preparedBy = "Prepared by", acceptedBy = "Reviewed by", contents, introduction, conclusion, references.`,
    ]
      .filter(Boolean)
      .join("\n"),
    maxTokens: 2_000,
    name: "referat_outline",
    schema: outlineSchema,
    mock: () => {
      const t = (s: string) => toScript(s, language);
      const l = fixed ?? FIXED_LABELS.uz!;
      return {
        labels: {
          work: job.service === "independent" ? l.independent : l.referat,
          subjectLine: l.subjectLine(subject),
          topic: l.topic,
          preparedBy: l.preparedBy,
          acceptedBy: l.acceptedBy,
          contents: l.contents,
          introduction: l.introduction,
          conclusion: l.conclusion,
          references: l.references,
        },
        sections: (plan.length ? plan : MOCK_SECTIONS.slice(0, sectionCount)).map((title) => ({ title: t(title), points: [] })),
        references: [
          `«${subject}» fani boʻyicha darslik (oʻzingiz foydalangan nashrni yozing)`,
          `«${shortTopic(topic)}» mavzusidagi oʻquv qoʻllanma (muallif va yilini aniqlang)`,
          "Oʻzbekiston Respublikasi Qonunchilik maʼlumotlari milliy bazasi — lex.uz",
          "Oʻzbekiston Milliy ensiklopediyasi",
          "Alisher Navoiy nomidagi Oʻzbekiston Milliy kutubxonasi — natlib.uz",
        ].map(t),
      };
    },
  });

  const labels: ReferatLabels = fixed
    ? {
        work: job.service === "independent" ? fixed.independent : fixed.referat,
        subjectLine: fixed.subjectLine(subject),
        topic: fixed.topic,
        preparedBy: fixed.preparedBy,
        acceptedBy: fixed.acceptedBy,
        contents: fixed.contents,
        introduction: fixed.introduction,
        conclusion: fixed.conclusion,
        references: fixed.references,
      }
    : outline.labels;

  const chosen = plan.length
    ? plan.map((title) => ({ title, points: [] as string[] }))
    : outline.sections.slice(0, sectionCount).map((s) => ({ title: cleanItem(s.title), points: cleanItems(s.points) }));
  const parts = [
    { title: labels.introduction, words: introWords, brief: "Write the introduction: relevance of the topic, goal and tasks of the work." },
    ...chosen.map((s, i) => ({
      title: `${i + 1}. ${s.title}`,
      words: sectionWords,
      brief: `Write the section "${s.title}".${s.points.length ? ` Cover: ${s.points.join("; ")}.` : ""}`,
    })),
    { title: labels.conclusion, words: endWords, brief: "Write the conclusion: summarise the findings of every section and give recommendations." },
  ];

  const overview = parts.map((p) => p.title).join("; ");
  const sections: { title: string; paragraphs: string[] }[] = [];
  await progress(12);

  for (const [index, part] of parts.entries()) {
    stream(`${index ? "\n\n" : ""}${part.title}\n\n`);
    const base = 12 + (index / parts.length) * 80;
    let written = 0;
    let reported = base;
    const prompt = [
        `This is one part of a ${workName} on "${topic}" (subject: ${subject}).`,
        `All parts: ${overview}.`,
        part.brief,
        `Length: about ${part.words} words.`,
        source.text ? `Use this material where relevant:\n${source.text}` : "",
        "Output only the paragraphs of this part, separated by blank lines. No title, no headings, no lists.",
    ]
      .filter(Boolean)
      .join("\n");
    const draft = await ai.text("referat.section", {
      system,
      prompt,
      maxTokens: Math.round(part.words * 3.5) + 500,
      mock: () => toScript(paragraphs(topic, part.words, undefined, `${topic}:${index}`).join("\n\n"), language),
      onDelta(delta) {
        stream(delta);
        written += countWords(delta);
        const percent = base + Math.min(1, written / part.words) * (80 / parts.length);
        if (percent - reported >= 5) {
          reported = percent;
          void progress(percent).catch(() => {});
        }
      },
    });
    // Model sarlavhani takrorlab yuborsa, olib tashlaymiz.
    const body = (value: string) => {
      const lines = toParagraphs(value);
      if (lines.length > 1 && lines[0]!.length < 120 && part.title.toLowerCase().includes(lines[0]!.toLowerCase())) lines.shift();
      return lines;
    };
    const size = (value: string) => countWords(body(value).join(" "), language);
    const text = await ensureLength({
      ai,
      purpose: "referat.expand",
      system,
      prompt,
      draft,
      words: part.words,
      count: size,
      mock: (current) => `${current}\n\n${toScript(paragraphs(topic, part.words - size(current)).join("\n\n"), language)}`,
    });
    const lines = body(text);
    sections.push({ title: part.title, paragraphs: lines });
    await progress(12 + ((index + 1) / parts.length) * 80);
  }

  const references = [...source.names, ...cleanItems(outline.references)];
  const total = countWords(sections.flatMap((s) => s.paragraphs).join(" "), language);
  const data = await referatDocx({
    theme: String(answers.template),
    labels,
    ministry: answers.ministry ? String(answers.ministry) : undefined,
    institution: String(answers.institution),
    title: topic,
    // "student": eski navbatdagi ishlar uchun.
    student: String(answers.author ?? answers.student ?? "") || undefined,
    teacher: answers.teacher ? String(answers.teacher) : undefined,
    city: String(answers.city || "Toshkent"),
    year: new Date().getFullYear(),
    sections,
    references,
  });

  const result: ReferatResult = {
    title: topic,
    theme: String(answers.template),
    contentsLabel: labels.contents,
    referencesLabel: labels.references,
    sections,
    references,
    words: total,
  };

  return {
    result: result as unknown as Record<string, never>,
    words: total,
    files: [{ kind: "DOCX", name: safeName(job.title, "docx"), data }],
  };
};
