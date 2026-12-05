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

// "… masalalari koʻrib chiqiladi" kabi eʼlonlar. Apostrof turi har xil kelishi mumkin.
const ANNOUNCEMENT = /ko.?rib chiqil|o.?rganiladi|yoritil(?:adi|ib beril)|rejalashtiriladi|tahlil qilinadi/i;

/** Prompt taqiqlasa ham model kirishga qoʻshadigan "nima oʻrganiladi" gaplarini olib tashlaydi. */
export function dropAnnouncements(lines: string[]): string[] {
  const kept = lines.map((line) => line.split(SENTENCE_BREAK).filter((s) => !ANNOUNCEMENT.test(s)).join(" ")).filter(Boolean);
  return kept.length ? kept : lines;
}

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

/** Yangi abzaslar yakuniy abzasdan oldin qoʻyiladi. */
function insert(text: string, addition: string): string {
  const blocks = text.split(/\n+/).filter((b) => b.trim());
  const extra = addition.split(/\n+/).filter((b) => b.trim());
  blocks.splice(blocks.length >= 3 ? blocks.length - 1 : blocks.length, 0, ...extra);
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
  /** Mock uchun qoʻshimcha abzaslar */
  mockMore: (missing: number) => string;
}

/**
 * Qisqa matnni davom ettirishni, uzunini qisqartirishni koʻpi bilan ikki marta soʻraydi.
 * (Butun matnni uzunroq qayta yozdirish ishlamadi: Groq ~400 soʻzdan oshmadi.)
 * Qoʻshimcha soʻrov xato bersa, bor matn qoladi. Shunda ham uzun boʻlsa, qirqiladi.
 */
export async function ensureLength({ ai, purpose, system, prompt, draft, words, count, mockMore }: LengthRequest): Promise<string> {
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
          `Your draft below has ${long ? "" : "only "}${size} words, but the finished text must have between ${min} and ${max} words.`,
          `<draft>\n${current}\n</draft>`,
          long
            ? "Rewrite the whole text shorter: remove repetition and secondary details, keep the main ideas and the same format. Return the full text only."
            : `Write ONLY additional paragraphs, about ${words - size} words in total, that continue the text with aspects or examples it does not cover yet. They will be inserted before its last paragraph. No title, no conclusion, no repetition, no invented facts.`,
        ].join("\n"),
        maxTokens: Math.round(words * 3.5) + 500,
        mock: () => (long ? trimToWords(current, max, count) : mockMore(words - size)),
      });
      const merged = long ? next : insert(current, next);
      // Ortigʻi bilan chiqsa qirqib solishtiramiz, aks holda yaxshi urinish rad etilardi.
      const candidate = !long && count(merged) > max ? trimToWords(merged, max, count) : merged;
      if (distance(candidate) < distance(best)) best = candidate;
    } catch (error) {
      console.warn(`${purpose}: qayta yozib boʻlmadi:`, (error as Error).message);
      break;
    }
  }
  return count(best) > max ? trimToWords(best, max, count) : best;
}
