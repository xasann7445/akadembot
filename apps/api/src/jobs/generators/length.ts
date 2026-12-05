import type { TrackedAi } from "../../ai/index.js";

/** Natija soʻralgan hajmning shu oraligʻida boʻlishi kerak. */
export const MIN_SHARE = 0.9;
export const MAX_SHARE = 1.15;
export const MAX_REWRITES = 2;

/** Modelga aniq moʻljal: oraliq va abzaslar soni. */
export function lengthRule(words: number): string {
  const paragraphs = Math.max(1, Math.round(words / 110));
  return `Length: between ${Math.ceil(words * 0.95)} and ${Math.floor(words * 1.1)} words, in ${paragraphs} paragraph(s) of about ${Math.round(words / paragraphs)} words each. Do not exceed the upper limit.`;
}

// Bosh harfli initsialdan keyingi nuqta gap oxiri emas.
const SENTENCE_BREAK = /(?<=(?<![\s.]\p{Lu})[.!?…])\s+(?=[\p{Lu}«"\d])/u;

/** Eng uzun abzaslarning oxirgi gaplarini olib, hajmni chegaraga tushiradi. */
export function trimToWords(text: string, max: number, count: (text: string) => number): string {
  const blocks = text.split(/\n+/).filter((b) => b.trim());
  while (count(blocks.join("\n\n")) > max) {
    const longest = blocks
      .map((block, index) => ({ index, size: block.length, sentences: block.split(SENTENCE_BREAK) }))
      .filter((c) => c.sentences.length > 1)
      .sort((a, b) => b.size - a.size)[0];
    if (!longest) break;
    blocks[longest.index] = longest.sentences.slice(0, -1).join(" ");
  }
  return blocks.join("\n\n");
}

interface LengthRequest {
  ai: TrackedAi;
  /** "essay" → "essay.expand" / "essay.shorten" */
  purpose: string;
  system: string;
  /** Dastlabki topshiriq */
  prompt: string;
  draft: string;
  /** Soʻralgan soʻz soni */
  words: number;
  /** Hisobga kiradigan soʻzlar (masalan insho sarlavhasisiz) */
  count: (text: string) => number;
  /** Mock uchun kengaytirilgan matn */
  mockLonger: (draft: string) => string;
}

/**
 * Qisqa yoki uzun chiqqan matnni koʻpi bilan ikki marta qayta yozdiradi.
 * Qoʻshimcha soʻrov xato bersa, bor matn qoladi. Shunda ham uzun boʻlsa, qirqiladi.
 */
export async function ensureLength({ ai, purpose, system, prompt, draft, words, count, mockLonger }: LengthRequest): Promise<string> {
  const min = Math.ceil(words * MIN_SHARE);
  const max = Math.floor(words * MAX_SHARE);
  const distance = (value: string) => {
    const n = count(value);
    return n < min ? min - n : n > max ? n - max : 0;
  };

  let best = draft;
  for (let attempt = 0; attempt < MAX_REWRITES && distance(best) > 0; attempt++) {
    const current = best;
    const size = count(current);
    const long = size > max;
    try {
      const next = await ai.text(`${purpose}.${long ? "shorten" : "expand"}`, {
        system,
        prompt: [
          prompt,
          `Your draft below has ${long ? "" : "only "}${size} words, but it must have between ${min} and ${max} words.`,
          `<draft>\n${current}\n</draft>`,
          long
            ? "Rewrite the whole text shorter: remove repetition and secondary details, keep the main ideas and the same format. Return the full text only."
            : "Rewrite the whole text and expand it: develop each idea with explanations and examples, without repetition and without invented facts. Keep the same format. Return the full text only.",
        ].join("\n"),
        maxTokens: Math.round(words * 3.5) + 500,
        mock: () => (long ? trimToWords(current, max, count) : mockLonger(current)),
      });
      if (distance(next) < distance(best)) best = next;
    } catch (error) {
      console.warn(`${purpose}: qayta yozib boʻlmadi:`, (error as Error).message);
      break;
    }
  }
  return count(best) > max ? trimToWords(best, max, count) : best;
}
