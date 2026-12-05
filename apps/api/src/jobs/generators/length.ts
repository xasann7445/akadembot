import type { TrackedAi } from "../../ai/index.js";

/** Soʻralgan hajmning shu ulushidan kam boʻlsa, matn kengaytiriladi. */
export const MIN_SHARE = 0.9;
export const MAX_EXPANSIONS = 2;

interface LengthRequest {
  ai: TrackedAi;
  purpose: string;
  system: string;
  /** Dastlabki topshiriq */
  prompt: string;
  draft: string;
  /** Soʻralgan soʻz soni */
  words: number;
  /** Hisobga kiradigan soʻzlar (masalan insho sarlavhasisiz) */
  count: (text: string) => number;
  mock: (draft: string) => string;
}

/**
 * Qisqa chiqqan matnni koʻpi bilan ikki marta kengaytirishni soʻraydi.
 * Qoʻshimcha soʻrov xato bersa, bor matn qoladi: ish bekor boʻlmaydi.
 */
export async function ensureLength({ ai, purpose, system, prompt, draft, words, count, mock }: LengthRequest): Promise<string> {
  let text = draft;
  for (let attempt = 0; attempt < MAX_EXPANSIONS && count(text) < words * MIN_SHARE; attempt++) {
    try {
      const longer = await ai.text(purpose, {
        system,
        prompt: [
          prompt,
          `Your draft below has only ${count(text)} words, but at least ${words} words are required.`,
          `<draft>\n${text}\n</draft>`,
          "Rewrite the whole text and expand it: develop each idea with explanations and examples, without repetition and without invented facts. Keep the same format. Return the full text only.",
        ].join("\n"),
        maxTokens: Math.round(words * 3.5) + 500,
        mock: () => mock(text),
      });
      if (count(longer) > count(text)) text = longer;
    } catch (error) {
      console.warn(`${purpose}: kengaytirib boʻlmadi:`, (error as Error).message);
      break;
    }
  }
  return text;
}
