import type { Db } from "../db.js";
import type { Env } from "../env.js";
import { getSetting } from "../lib/settings.js";
import { AI_MODELS, aiModelKey, aiSlot } from "@akadembot/shared";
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

/** Admin yozgan qoʻshimcha qoidalar: system promptning oxiriga qoʻshiladi (boʻsh boʻlsa hech narsa). */
export const withInstruction = (system: string, extra: string | undefined): string => {
  const text = extra?.trim();
  return text ? `${system}

Qo'shimcha qoidalar:
${text}` : system;
};

async function instructionFor(db: Db, context: AiContext, purpose: string): Promise<string | undefined> {
  try {
    return (await db.aiInstruction.findUnique({ where: { slot: aiSlot(context.service, purpose, context.tier) } }))?.text;
  } catch {
    return undefined;
  }
}

export interface AiContext {
  userId: string;
  jobId?: string;
  service?: string;
  /** Taqdimot darajasi (standard | premium): model sozlamasini tanlaydi */
  tier?: unknown;
}

/** Admin shu xizmat uchun tanlagan model (deploysiz oʻzgaradi). */
async function providerFor(db: Db, provider: AiProvider, context: AiContext, purpose: string): Promise<AiProvider> {
  if (!provider.withModel) return provider;
  try {
    const key = aiModelKey(context.service, purpose, context.tier);
    const index = await getSetting(db, key);
    const model = AI_MODELS[index];
    return model && model !== provider.model ? provider.withModel(model) : provider;
  } catch {
    return provider;
  }
}

/** Har bir chaqiruvni ApiUsage ga yozadigan oʻram. */
export function trackedAi(db: Db, base: AiProvider, context: AiContext) {
  const record = async (provider: AiProvider, purpose: string, usage: Usage) => {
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
  const run = async <T>(purpose: string, call: (p: AiProvider, extra: string | undefined) => Promise<AiResult<T>>): Promise<T> => {
    const p = await providerFor(db, base, context, purpose);
    try {
      const result = await call(p, await instructionFor(db, context, purpose));
      await record(p, purpose, result.usage);
      return result.value;
    } catch (error) {
      if (error instanceof AiError) await record(p, purpose, error.usage);
      throw error;
    }
  };
  return {
    provider: base.id,
    text: (purpose: string, request: TextRequest) => run(purpose, (p, extra) => p.text({ ...request, system: withInstruction(request.system, extra) })),
    json: <T>(purpose: string, request: JsonRequest<T>) => run(purpose, (p, extra) => p.json({ ...request, system: withInstruction(request.system, extra) })),
  };
}

export type TrackedAi = ReturnType<typeof trackedAi>;
