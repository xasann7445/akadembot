import { z } from "zod";
import type { FileRef, ReferatResult } from "@akadembot/shared";
import { cleanItem, cleanItems } from "../../ai/clean.js";
import { orthography } from "../../ai/orthography.js";
import { toScript } from "../../ai/script.js";
import { paragraphs } from "../../ai/mock-content/text.js";
import { systemPrompt } from "../../ai/prompts.js";
import { toParagraphs } from "../../documents/common.js";
import { referatDocx, type ReferatLabels } from "../../documents/referat.js";
import { accessDate, candidateSources, gostEntry, MAX_SOURCES, MIN_SOURCES, pickSources, sourcesNote } from "../../documents/sources.js";
import { countWords } from "../../documents/words.js";
import { safeName } from "../../files/storage.js";
import type { GenerationContext, Generator } from "../types.js";
import { dropAnnouncements, ensureLength, lengthRule } from "./length.js";
import { FIXED_LABELS } from "./referat-labels.js";

/** Word da oʻlchangan: A4, 14 pt, 1.5 interval, oʻzbekcha matn. */
const WORDS_PER_PAGE = 240;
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
    sourcesNote: z.string().max(300),
  }),
  sections: z.array(z.object({ title: short, points: z.array(z.string().max(300)).max(8) })).min(1).max(12),
  /** Berilgan roʻyxatdagi manbalarning identifikatorlari */
  sourceIds: z.array(z.string().max(40)).max(20),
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
  // Uzun ishda toʻliq betlar koʻproq, shuning uchun 20 betdan keyin norma biroz oshadi.
  const bodyWords = Math.max(2, pages - 3) * WORDS_PER_PAGE + Math.max(0, pages - 20) * 20;
  const sectionCount = plan.length || Math.min(8, Math.max(2, Math.round((pages - 5) / 4) + 2));
  const introWords = Math.max(90, Math.min(450, Math.round(bodyWords * 0.12)));
  const endWords = Math.max(80, Math.min(350, Math.round(bodyWords * 0.1)));
  const sectionWords = Math.max(100, Math.round((bodyWords - introWords - endWords) / sectionCount));

  await progress(5);
  const source = await sourceContext(context);
  const system = systemPrompt("You are an academic writing assistant for students.", language);

  const candidates = candidateSources(subject, topic);
  const outline = await ai.json("referat.outline", {
    system,
    prompt: [
      `Plan a ${workName} on the topic "${topic}" for the subject "${subject}".`,
      plan.length
        ? `Use exactly these main sections given by the user, in this order:\n<source>${plan.join("\n")}</source>`
        : `Give exactly ${sectionCount} main sections (without introduction and conclusion), each with 2-4 points to cover.`,
      source.text ? `Base the plan on this material:\n${source.text}` : "",
      `"sourceIds": choose the ${MIN_SOURCES}-${MAX_SOURCES} ids from this list that best fit the topic. Use only these ids:\n${candidates.map((s) => `${s.id}: ${s.en}`).join("\n")}`,
      `"labels": these words in the document language: work = "${job.service === "independent" ? "Independent study" : "Report"}", subjectLine = a phrase meaning "on the subject ${subject}", topic = "Topic", preparedBy = "Prepared by", acceptedBy = "Reviewed by", contents, introduction, conclusion, references, sourcesNote = the sentence "Add further sources as recommended by your teacher."`,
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
          sourcesNote: "",
        },
        sections: (plan.length ? plan : MOCK_SECTIONS.slice(0, sectionCount)).map((title) => ({ title: t(title), points: [] })),
        sourceIds: candidates.slice(0, 5).map((c) => c.id),
      };
    },
  });

  const spell = orthography(language);
  const chosenLabels: ReferatLabels = fixed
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
  const labels = Object.fromEntries(Object.entries(chosenLabels).map(([key, value]) => [key, spell(String(value))])) as unknown as ReferatLabels;

  const chosen = plan.length
    ? plan.map((title) => ({ title, points: [] as string[] }))
    : outline.sections.slice(0, sectionCount).map((s) => ({ title: cleanItem(s.title), points: cleanItems(s.points) }));
  const parts = [
    { title: labels.introduction, words: introWords, brief: "Write the introduction: why the topic matters, then the goal and tasks of the work stated directly (for example \"Ishning maqsadi — ...\" in the document language). List the tasks as actions (infinitives). Never write that a question is considered, studied or covered in this work (no \"koʻrib chiqiladi\", \"oʻrganiladi\", \"yoritiladi\")." },
    ...chosen.map((s, i) => ({
      title: `${i + 1}. ${spell(s.title)}`,
      words: sectionWords,
      brief: `Write the section "${s.title}".${s.points.length ? ` Cover: ${s.points.join("; ")}.` : ""}`,
    })),
    { title: labels.conclusion, words: endWords, brief: "Write the conclusion: summarise the findings of every section and give recommendations." },
  ];

  const overview = parts.map((p) => p.title).join("; ");
  const sections: { title: string; paragraphs: string[] }[] = [];
  await progress(12);

  // Boʻlimlar rejadan ogʻsa, farq keyingi boʻlimlarga taqsimlanadi.
  let drift = 0;
  for (const [index, part] of parts.entries()) {
    stream(`${index ? "\n\n" : ""}${part.title}\n\n`);
    const share = Math.round(part.words - drift / (parts.length - index));
    const target = Math.min(Math.round(part.words * 1.3), Math.max(Math.round(part.words * 0.75), share));
    const base = 12 + (index / parts.length) * 80;
    let written = 0;
    let reported = base;
    const prompt = [
        `This is one part of a ${workName} on "${topic}" (subject: ${subject}).`,
        `All parts: ${overview}.`,
        part.brief,
        lengthRule(target),
        source.text ? `Use this material where relevant:\n${source.text}` : "",
        "Output only the paragraphs of this part, separated by blank lines. No title, no headings, no lists.",
    ]
      .filter(Boolean)
      .join("\n");
    const draft = await ai.text("referat.section", {
      system,
      prompt,
      maxTokens: Math.round(target * 3.5) + 500,
      mock: () => toScript(paragraphs(topic, target, undefined, `${topic}:${index}`).join("\n\n"), language),
      onDelta(delta) {
        stream(delta);
        written += countWords(delta);
        const percent = base + Math.min(1, written / target) * (80 / parts.length);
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
      // Eʼlon gaplari faqat kirishda uchraydi; boʻlimlarda "oʻrganiladi" oddiy gap boʻlishi mumkin.
      return index === 0 ? dropAnnouncements(lines) : lines;
    };
    const size = (value: string) => countWords(body(value).join(" "), language);
    const text = await ensureLength({
      ai,
      purpose: "referat",
      system,
      prompt,
      draft,
      words: target,
      count: size,
      mockMore: (missing) => toScript(paragraphs(topic, missing).join("\n\n"), language),
    });
    const lines = body(text).map(spell);
    sections.push({ title: part.title, paragraphs: lines });
    drift += countWords(lines.join(" "), language) - part.words;
    await progress(12 + ((index + 1) / parts.length) * 80);
  }

  // Muallif va kitob nomlari AI dan olinmaydi: faqat yuklangan fayllar va rasmiy saytlar.
  const date = accessDate();
  const references = [...source.names, ...pickSources(candidates, outline.sourceIds).map((s) => gostEntry(s, language, date))];
  const note = sourcesNote(language) ?? (spell(outline.labels.sourcesNote.trim()) || undefined);
  const total = countWords(sections.flatMap((s) => s.paragraphs).join(" "), language);
  const data = await referatDocx({
    theme: String(answers.template),
    labels,
    ministry: answers.ministry ? spell(String(answers.ministry)) : undefined,
    institution: spell(String(answers.institution)),
    title: spell(topic),
    // "student": eski navbatdagi ishlar uchun.
    student: spell(String(answers.author ?? answers.student ?? "")) || undefined,
    teacher: answers.teacher ? spell(String(answers.teacher)) : undefined,
    city: spell(String(answers.city || "Toshkent")),
    year: new Date().getFullYear(),
    sections,
    references,
    note,
  });

  const result: ReferatResult = {
    title: spell(topic),
    theme: String(answers.template),
    contentsLabel: labels.contents,
    referencesLabel: labels.references,
    sections,
    references,
    referencesNote: note,
    words: total,
  };

  return {
    result: result as unknown as Record<string, never>,
    words: total,
    files: [{ kind: "DOCX", name: safeName(job.title, "docx"), data }],
  };
};
