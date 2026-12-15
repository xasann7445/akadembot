import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { generationAvailable } from "../src/ai/availability.js";
import { createProvider } from "../src/ai/index.js";
import { createApp } from "../src/app.js";
import { processNextJob } from "../src/jobs/worker.js";
import { client, db, essayAnswers, resetDb, spendableUser, testEnv, user, WEB } from "./helpers.js";

beforeEach(resetDb);
afterAll(() => db.$disconnect());

const dev = testEnv({ ADMIN_TELEGRAM_IDS: "dev-user:boss" });
/** Productionda test kirish yoʻq: dev ilovada ochilgan sessiya cookie si ishlatiladi. */
const production = (extra: Record<string, string> = {}) => testEnv({ NODE_ENV: "production", ADMIN_TELEGRAM_IDS: "dev-user:boss", ...extra });

async function session(as: string) {
  const login = await request(createApp(db, dev, { bot: null })).post("/api/auth/dev").set("origin", WEB).send({ as }).expect(200);
  const cookie = String(login.headers["set-cookie"]).split(";")[0]!;
  const app = createApp(db, production(), { bot: null });
  await spendableUser((await request(app).get("/api/me").set("cookie", cookie).expect(200)).body.id);
  const me = (await request(app).get("/api/me").set("cookie", cookie).expect(200)).body;
  return {
    id: me.id as string,
    me,
    get: (url: string) => request(app).get(url).set("cookie", cookie),
    post: (url: string, body: object = {}) => request(app).post(url).set("origin", WEB).set("cookie", cookie).send(body),
  };
}

const newJob = { service: "essay", answers: essayAnswers(), requestKey: "avail-key-0001" };

describe("generationAvailable", () => {
  it.each([
    ["production, mock", { NODE_ENV: "production", AI_PROVIDER: "mock" }, false],
    ["production, anthropic kalitsiz", { NODE_ENV: "production", AI_PROVIDER: "anthropic" }, false],
    ["production, groq kalitsiz", { NODE_ENV: "production", AI_PROVIDER: "groq" }, false],
    ["production, boshqa provayderning kaliti", { NODE_ENV: "production", AI_PROVIDER: "anthropic", GROQ_API_KEY: "x" }, false],
    ["production, anthropic kalit bilan", { NODE_ENV: "production", AI_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "x" }, true],
    ["production, groq kalit bilan", { NODE_ENV: "production", AI_PROVIDER: "groq", GROQ_API_KEY: "x" }, true],
    ["development, mock", { NODE_ENV: "development", AI_PROVIDER: "mock" }, true],
  ])("%s", (_name, extra, expected) => {
    const env = testEnv(extra as Record<string, string>);
    expect(generationAvailable(env, createProvider(env))).toBe(expected);
  });
});

describe("productionda AI sozlanmagan", () => {
  it("wizard ishi yaratilmaydi va pul yechilmaydi", async () => {
    const me = await session("mijoz");
    expect(me.me.generationAvailable).toBe(false);
    const before = await user(me.id);
    const ledger = await db.ledgerEntry.count();

    const res = await me.post("/api/jobs", newJob).expect(503);
    expect(res.body.error).toBe("generation_unavailable");
    expect(await db.job.count()).toBe(0);
    expect(await db.ledgerEntry.count()).toBe(ledger);
    expect(await user(me.id)).toMatchObject({ realBalance: before.realBalance, bonusBalance: before.bonusBalance });
  });

  it("chat orqali tasdiqlash ham rad etiladi", async () => {
    const me = await session("mijoz");
    const state = { service: "essay", answers: essayAnswers(), answered: [], stepId: null, phase: "confirm", jobId: null, round: 0 };
    const thread = await db.chatThread.create({ data: { userId: me.id, state } });
    const res = await me.post(`/api/chat/threads/${thread.id}/confirm`).expect(503);
    expect(res.body.error).toBe("generation_unavailable");
    expect(await db.job.count()).toBe(0);
    expect((await user(me.id)).bonusBalance).toBe(3000);
  });

  it("navbatda qolgan ish bajarilmaydi, pul qaytadi; admin qayta ishga tushira olmaydi", async () => {
    const owner = await client(dev, "mijoz", { bot: null });
    const job = (await owner.post("/api/jobs").send(newJob).expect(201)).body;
    expect((await user(owner.id)).bonusBalance).toBe(1000);

    const env = production();
    await processNextJob({ db, env, ai: createProvider(env) });
    expect(await db.job.findUniqueOrThrow({ where: { id: job.id } })).toMatchObject({ status: "FAILED", chargeState: "REFUNDED" });
    expect((await user(owner.id)).bonusBalance).toBe(3000);
    expect(await db.generatedFile.count()).toBe(0);
    expect(await db.apiUsage.count()).toBe(0);

    const admin = await session("boss");
    const res = await admin.post(`/api/admin/jobs/${job.id}/retry`).expect(503);
    expect(res.body.error).toBe("generation_unavailable");
  });

  it("admin dashboardga belgi boradi, sozlanganda yoʻqoladi", async () => {
    const admin = await session("boss");
    expect((await admin.get("/api/admin/stats").expect(200)).body.generationAvailable).toBe(false);
    const healthy = await client(dev, "boss", { bot: null });
    expect((await healthy.get("/api/admin/stats").expect(200)).body.generationAvailable).toBe(true);
    expect((await healthy.get("/api/me").expect(200)).body.generationAvailable).toBe(true);
  });
});
