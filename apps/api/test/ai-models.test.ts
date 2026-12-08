import { beforeEach, describe, expect, it } from "vitest";
import { AI_MODELS, aiModelKey } from "@akadembot/shared";
import { trackedAi, withInstruction, type AiProvider } from "../src/ai/index.js";
import { costUsd } from "../src/ai/cost.js";
import { client, db, resetDb, testEnv } from "./helpers.js";

const env = testEnv();
const usage = { inputTokens: 1_000_000, outputTokens: 1_000_000, cacheReadTokens: 0, cacheWriteTokens: 0 };

/** Qaysi model bilan chaqirilganini yozib boradigan soxta Anthropic provayder. */
function fake(model = AI_MODELS[0] as string, calls: string[] = []): AiProvider {
  return {
    id: "anthropic",
    model,
    withModel: (next) => fake(next, calls),
    async text() {
      calls.push(model);
      return { value: "ok", usage };
    },
    async json<T>() {
      calls.push(model);
      return { value: {} as T, usage };
    },
  };
}

beforeEach(resetDb);

describe("AI modellari", () => {
  it("narxlar: Haiku 0.10/0.50, Sonnet 2/10, Opus 4/20 (1M token; 50K kirish + 50K chiqish = 1/20)", () => {
    const small = { ...usage, inputTokens: 50_000, outputTokens: 50_000 };
    expect(costUsd("anthropic", "claude-haiku-5-5", small)).toBeCloseTo(0.03);
    expect(costUsd("anthropic", "claude-sonnet-5-5", small)).toBeCloseTo(0.6);
    expect(costUsd("anthropic", "claude-opus-5-5", small)).toBeCloseTo(1.2);
  });

  it("xizmat kaliti: taqdimot darajasi, mustaqil ish, mavzu taklifi, chat", () => {
    expect(aiModelKey("presentation", "presentation.deck", "premium")).toBe("ai.model.presentation_premium");
    expect(aiModelKey("presentation", "presentation.deck", "standard")).toBe("ai.model.presentation_standard");
    expect(aiModelKey("independent", "referat.section")).toBe("ai.model.independent_work");
    expect(aiModelKey("essay", "topic.suggest")).toBe("ai.model.topic_suggest");
    expect(aiModelKey("chat", "chat.intent")).toBe("ai.model.chat");
  });

  it("sukut boʻyicha Haiku; admin oʻzgartirsa keyingi chaqiruv shu model bilan (deploysiz) va ApiUsage ga yoziladi", async () => {
    const admin = await client(env);
    const calls: string[] = [];
    const ctx = { userId: admin.id, service: "essay" };
    await trackedAi(db, fake(AI_MODELS[0], calls), ctx).text("essay.write", { system: "", prompt: "", maxTokens: 10, mock: () => "" });
    await admin.put("/api/admin/settings").send({ values: { "ai.model.essay": 1 } }).expect(200);
    await trackedAi(db, fake(AI_MODELS[0], calls), ctx).text("essay.write", { system: "", prompt: "", maxTokens: 10, mock: () => "" });
    await trackedAi(db, fake(AI_MODELS[0], calls), { ...ctx, service: "referat" }).text("referat.section", { system: "", prompt: "", maxTokens: 10, mock: () => "" });
    expect(calls).toEqual(["claude-haiku-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"]);
    const rows = await db.apiUsage.findMany({ orderBy: { createdAt: "asc" } });
    expect(rows.map((r) => r.model)).toEqual(["claude-haiku-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"]);
    expect(Number(rows[1]!.costUsd)).toBeGreaterThan(Number(rows[0]!.costUsd));
  });

  it("noto‘g‘ri model raqami rad etiladi; admin boʻlmagan oʻzgartira olmaydi; referat narxi 4000", async () => {
    const admin = await client(env);
    await admin.put("/api/admin/settings").send({ values: { "ai.model.chat": 3 } }).expect(400);
    const user = await client(env, "oddiy");
    await user.put("/api/admin/settings").send({ values: { "ai.model.chat": 2 } }).expect(404);
    expect((await admin.get("/api/admin/settings").expect(200)).body).toMatchObject({ "ai.model.chat": 0, "price.referat.base": 4000 });
  });

  it("dashboard: xizmat boʻyicha oʻrtacha AI xarajati va foyda foizi", async () => {
    const admin = await client(env);
    const job = await db.job.create({
      data: { userId: admin.id, service: "essay", title: "t", status: "DONE", input: {}, price: 2000, chargeState: "CAPTURED", finishedAt: new Date() },
    });
    await db.apiUsage.create({ data: { userId: admin.id, jobId: job.id, service: "essay", purpose: "essay.write", provider: "anthropic", model: "claude-haiku-5-5", inputTokens: 0, outputTokens: 0, costUsd: 0.025 } });
    const stats = (await admin.get("/api/admin/stats").expect(200)).body as { services: { key: string; jobs: number; avgPrice: number; avgAiCost: number; marginPercent: number | null }[] };
    const essay = stats.services.find((s) => s.key === "essay")!;
    expect(essay).toMatchObject({ jobs: 1, avgPrice: 2000, avgAiCost: 320, marginPercent: 84 });
    expect(stats.services.find((s) => s.key === "referat")).toMatchObject({ jobs: 0, marginPercent: null });
  });

  it("AI koʻrsatmalari: system promptning oxiriga qoʻshiladi, boʻsh boʻlsa qoʻshilmaydi, audit va admin tekshiruvi", async () => {
    expect(withInstruction("BASE", "")).toBe("BASE");
    expect(withInstruction("BASE", "  ")).toBe("BASE");
    expect(withInstruction("BASE", " qoida ")).toBe("BASE\n\nQo'shimcha qoidalar:\nqoida");

    const admin = await client(env);
    const systems: string[] = [];
    const spy = (): AiProvider => ({ ...fake(), text: async (r) => (systems.push(r.system), { value: "ok", usage }) , json: async (r) => (systems.push(r.system), { value: {} as never, usage }) });
    const ask = (service: string, tier?: string) => trackedAi(db, spy(), { userId: admin.id, service, tier }).text("x", { system: "BASE", prompt: "", maxTokens: 5, mock: () => "" });

    await ask("essay");
    await admin.put("/api/admin/ai-instructions").send({ values: { essay: "Qisqa yoz", presentation_premium: "Premium qoida" } }).expect(200);
    await ask("essay");
    await ask("referat");
    await ask("presentation", "premium");
    await ask("presentation", "standard");
    expect(systems).toEqual(["BASE", "BASE\n\nQo'shimcha qoidalar:\nQisqa yoz", "BASE", "BASE\n\nQo'shimcha qoidalar:\nPremium qoida", "BASE"]);

    const list = (await admin.get("/api/admin/ai-instructions").expect(200)).body;
    expect(list.max).toBe(50_000);
    expect(list.items).toHaveLength(8);
    expect(list.items.find((i: { slot: string }) => i.slot === "essay").text).toBe("Qisqa yoz");
    // boʻsh matn qoidani oʻchiradi
    await admin.put("/api/admin/ai-instructions").send({ values: { essay: "  " } }).expect(200);
    await ask("essay");
    expect(systems.at(-1)).toBe("BASE");
    expect((await db.auditLog.findMany()).filter((a) => a.action === "ai.instructions")).toHaveLength(2);

    await admin.put("/api/admin/ai-instructions").send({ values: { essay: "x".repeat(50_001) } }).expect(400);
    await admin.put("/api/admin/ai-instructions").send({ values: { essay: "x".repeat(50_000), referat: "я".repeat(50_000) } }).expect(200);
    const big = (await admin.get("/api/admin/ai-instructions").expect(200)).body;
    expect(big.max).toBe(50_000);
    expect(big.items.find((i: { slot: string }) => i.slot === "essay")).toMatchObject({ model: "claude-haiku-5-5", inputUzsPerMillion: 0.1 * 12800 });
    await admin.put("/api/admin/ai-instructions").send({ values: { essay: "", referat: "" } }).expect(200);
    await admin.put("/api/admin/ai-instructions").send({ values: { nomalum: "x" } }).expect(400);
    const prompt = (await admin.get("/api/admin/ai-instructions/essay/prompt").expect(200)).body.prompt as string;
    expect(prompt).toContain("experienced writing tutor");
    await admin.get("/api/admin/ai-instructions/yoq/prompt").expect(404);
    const user = await client(env, "oddiy");
    await user.put("/api/admin/ai-instructions").send({ values: { essay: "hack" } }).expect(404);
  }, 60_000);
});

describe("Prompt caching", () => {
  it("system cache_control bilan yuboriladi, kesh tokenlari ApiUsage ga yoziladi", async () => {
    const { anthropicProvider } = await import("../src/ai/anthropic.js");
    const sent: { system?: unknown }[] = [];
    const message = { stop_reason: "end_turn", content: [{ type: "text", text: "javob" }], usage: { input_tokens: 100, output_tokens: 50, cache_read_input_tokens: 4000, cache_creation_input_tokens: 2000 } };
    const stub = {
      messages: {
        stream: (body: { system?: unknown }) => {
          sent.push(body);
          return { on: () => undefined, finalMessage: async () => message };
        },
      },
    };
    const user = await db.user.create({ data: { name: "T" } });
    const ai = trackedAi(db, anthropicProvider("k", "claude-haiku-5-5", stub as never), { userId: user.id, service: "essay" });
    await db.aiInstruction.create({ data: { slot: "essay", text: "Uzun qoida" } });
    await ai.text("essay", { system: "BASE", prompt: "p", maxTokens: 100, mock: () => "x" });
    expect(sent[0]!.system).toEqual([{ type: "text", text: "BASE\n\nQo'shimcha qoidalar:\nUzun qoida", cache_control: { type: "ephemeral" } }]);
    const row = await db.apiUsage.findFirstOrThrow();
    expect(row).toMatchObject({ inputTokens: 100, cacheReadTokens: 4000, cacheWriteTokens: 2000 });
    expect(Number(row.costUsd)).toBeCloseTo((100 * 0.1 + 4000 * 0.01 + 2000 * 0.125 + 50 * 0.5) / 1_000_000, 10);
  });
});
