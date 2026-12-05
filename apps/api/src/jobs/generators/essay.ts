import { toScript } from "../../ai/script.js";
import { CLOSING, countWords, fillTopic, OPENING, paragraphs } from "../../ai/mock-content/text.js";
import { systemPrompt } from "../../ai/prompts.js";
import { toParagraphs } from "../../documents/common.js";
import { essayDocx } from "../../documents/essay.js";
import { safeName } from "../../files/storage.js";
import type { Generator } from "../types.js";

const TYPES: Record<string, string> = {
  school: "a school or university essay with a clear introduction, body and conclusion",
  exam: "an IELTS/SAT style essay: clear position, well-developed paragraphs, linking words",
  argumentative: "an argumentative essay: thesis, arguments with evidence, a counter-argument and rebuttal",
  creative: "a creative essay with vivid imagery and a personal voice",
  free: "a free-form reflective essay",
  literary: "a literary essay analysing themes and images",
};
const LEVELS: Record<string, string> = {
  easy: "simple words and short sentences (school level)",
  medium: "natural, moderately rich language",
  hard: "advanced vocabulary and complex sentence structures",
};

function mockEssay(topic: string, words: number, experience: string | undefined, language: string): string {
  const intro = OPENING.slice(0, 2).map((s) => fillTopic(s, topic)).join(" ");
  const closing = CLOSING.map((s) => fillTopic(s, topic)).join(" ");
  const personal = experience ? `Oʻz tajribamdan misol keltirsam: ${experience.replace(/\s+/g, " ")}` : "";
  const rest = Math.max(40, words - countWords(`${intro} ${closing} ${personal}`));
  const body = paragraphs(topic, rest);
  const title = topic.charAt(0).toUpperCase() + topic.slice(1);
  return toScript([title, intro, ...body, personal, closing].filter(Boolean).join("\n\n"), language);
}

export const essayGenerator: Generator = async ({ ai, answers, job, stream, progress }) => {
  const topic = String(answers.topic);
  const language = String(answers.language);
  const words = Number(answers.words);
  const experience = answers.experience ? String(answers.experience) : undefined;
  const author = answers.author ? String(answers.author) : undefined;

  await progress(5);
  let written = 0;
  let reported = 5;
  const text = await ai.text("essay.write", {
    system: systemPrompt("You are an experienced writing tutor who writes original essays.", language),
    prompt: [
      `Write ${TYPES[String(answers.type)] ?? TYPES.free}.`,
      `Topic: "${topic}"`,
      `Length: about ${words} words.`,
      `Language level: ${LEVELS[String(answers.level)] ?? LEVELS.medium}.`,
      experience ? `Weave in this personal experience of the author, in first person:\n<source>${experience}</source>` : "",
      "Format: the first line is the essay title only. Then paragraphs separated by blank lines. No headings, lists or notes to the reader.",
    ]
      .filter(Boolean)
      .join("\n"),
    maxTokens: Math.round(words * 3.5) + 500,
    mock: () => mockEssay(topic, words, experience, language),
    onDelta(delta) {
      stream(delta);
      written += countWords(delta);
      const percent = Math.min(90, 5 + (written / words) * 85);
      if (percent - reported >= 10) {
        reported = percent;
        void progress(percent).catch(() => {});
      }
    },
  });

  const lines = toParagraphs(text);
  const title = (lines.length > 1 ? lines.shift()! : topic).replace(/^["«]|["»]$/g, "").slice(0, 200);
  const data = await essayDocx({ title, author, paragraphs: lines });

  return {
    result: { title, paragraphs: lines, words: countWords(lines.join(" ")) },
    files: [{ kind: "DOCX", name: safeName(job.title, "docx"), data }],
  };
};
