import type { ProviderId, Usage } from "./types.js";

/**
 * 1 million token narxi (USD). claude-haiku-5-5 da uzun (100K dan ortiq)
 * soʻrovlar qimmatroq.
 */
const ANTHROPIC_PRICES: Record<string, { input: number; output: number; longInput?: number; longOutput?: number }> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5, longInput: 0.5, longOutput: 2.5 },
  "claude-haiku-4-5": { input: 1, output: 5 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-opus-5-5": { input: 4, output: 20 },
};

export function costUsd(provider: ProviderId, model: string, u: Usage): number {
  if (provider !== "anthropic") return 0;
  // Nomaʼlum model: xarajatni kam koʻrsatmaslik uchun eng qimmat narx.
  const price = ANTHROPIC_PRICES[model] ?? ANTHROPIC_PRICES["claude-opus-5-5"]!;
  const long = u.inputTokens + u.cacheReadTokens + u.cacheWriteTokens > 100_000;
  const input = long ? (price.longInput ?? price.input) : price.input;
  const output = long ? (price.longOutput ?? price.output) : price.output;
  const inputUnits = u.inputTokens + u.cacheReadTokens * 0.1 + u.cacheWriteTokens * 1.25;
  return (inputUnits * input + u.outputTokens * output) / 1_000_000;
}

/** 1M kirish tokeni narxi (USD): admin hisoblagichi uchun. */
export const inputPriceUsd = (model: string): number => (ANTHROPIC_PRICES[model] ?? ANTHROPIC_PRICES["claude-opus-5-5"]!).input;
