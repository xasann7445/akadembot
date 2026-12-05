import type { Db } from "../db.js";
import type { Env } from "../env.js";
import { anthropicProvider } from "./anthropic.js";
import { costUsd } from "./cost.js";
import { groqProvider } from "./groq.js";
import { mockProvider } from "./mock.js";
import { AiError, type AiProvider, type AiResult, type JsonRequest, type TextRequest, type Usage } from "./types.js";

export * from "./types.js";

export function createProvider(env: Env): AiProvider {
  if (env.AI_PROVIDER === "anthropic" && env.ANTHROPIC_API_KEY) {
    return anthropicProvider(env.ANTHROPIC_API_KEY, env.ANTHROPIC_MODEL);
  }
  if (env.AI_PROVIDER === "groq" && env.GROQ_API_KEY) return groqProvider(env.GROQ_API_KEY, env.GROQ_MODEL);
  if (env.AI_PROVIDER !== "mock") console.warn(`${env.AI_PROVIDER} uchun kalit yoʻq, mock ishlatiladi.`);
  return mockProvider(env.AI_MOCK_DELAY_MS);
}

export interface AiContext {
  userId: string;
  jobId?: string;
  service?: string;
}

/** Har bir chaqiruvni ApiUsage ga yozadigan oʻram. */
export function trackedAi(db: Db, provider: AiProvider, context: AiContext) {
  const record = async (purpose: string, usage: Usage) => {
    await db.apiUsage.create({
      data: {
        ...usage,
        userId: context.userId,
        jobId: context.jobId,
        service: context.service,
        purpose,
        provider: provider.id,
        model: provider.model,
        costUsd: costUsd(provider.id, provider.model, usage),
      },
    });
  };
  const run = async <T>(purpose: string, call: () => Promise<AiResult<T>>): Promise<T> => {
    try {
      const result = await call();
      await record(purpose, result.usage);
      return result.value;
    } catch (error) {
      if (error instanceof AiError) await record(purpose, error.usage);
      throw error;
    }
  };
  return {
    provider: provider.id,
    text: (purpose: string, request: TextRequest) => run(purpose, () => provider.text(request)),
    json: <T>(purpose: string, request: JsonRequest<T>) => run(purpose, () => provider.json(request)),
  };
}

export type TrackedAi = ReturnType<typeof trackedAi>;
