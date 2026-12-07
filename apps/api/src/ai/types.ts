import type { z } from "zod";

export type ProviderId = "mock" | "groq" | "anthropic";

export interface Usage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

export const noUsage = (): Usage => ({ inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 });

export const addUsage = (a: Usage, b: Usage): Usage => ({
  inputTokens: a.inputTokens + b.inputTokens,
  outputTokens: a.outputTokens + b.outputTokens,
  cacheReadTokens: a.cacheReadTokens + b.cacheReadTokens,
  cacheWriteTokens: a.cacheWriteTokens + b.cacheWriteTokens,
});

export interface TextRequest {
  system: string;
  prompt: string;
  maxTokens: number;
  /** Matn boʻlaklari kelishi bilan chaqiriladi */
  onDelta?: (delta: string) => void;
  /** Mock provayder javobi */
  mock: () => string;
}

export interface JsonRequest<T> {
  system: string;
  prompt: string;
  maxTokens: number;
  /** Sxema (tool) nomi */
  name: string;
  schema: z.ZodType<T>;
  /** false: sxema erkin (masalan ochiq obyekt) — tekshiruvni zod va chaqiruvchi bajaradi. Standart: true */
  strict?: boolean;
  mock: () => T;
}

export interface AiResult<T> {
  value: T;
  usage: Usage;
}

/** Sarflangan tokenlar yoʻqolmasligi uchun xato ham usage olib yuradi. */
export class AiError extends Error {
  constructor(
    message: string,
    public usage: Usage = noUsage(),
    /** "max_tokens": javob token limitida uzildi — qayta soʻrash mumkin */
    public code?: "max_tokens" | "refusal",
  ) {
    super(message);
  }
}

export interface AiProvider {
  id: ProviderId;
  model: string;
  /** Xuddi shu provayder, boshqa model bilan (admin xizmat boshiga model tanlaydi) */
  withModel?(model: string): AiProvider;
  text(request: TextRequest): Promise<AiResult<string>>;
  json<T>(request: JsonRequest<T>): Promise<AiResult<T>>;
}
