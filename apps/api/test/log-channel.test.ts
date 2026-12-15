import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createProvider } from "../src/ai/index.js";
import { createApp } from "../src/app.js";
import { processNextJob } from "../src/jobs/worker.js";
import { createBot } from "../src/telegram/bot.js";
import { db, essayAnswers, resetDb, testEnv, WEB } from "./helpers.js";

const env = testEnv({ TELEGRAM_BOT_TOKEN: "123:TEST", TELEGRAM_BOT_USERNAME: "akadem_test_bot" });
beforeEach(resetDb);
afterAll(() => db.$disconnect());

function fakeBot(canPost = true) {
  const sent: { method: string; body: Record<string, unknown> }[] = [];
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    const method = String(url).split("/").pop()!;
    const body = init?.body instanceof FormData ? Object.fromEntries(init.body.entries()) : JSON.parse(String(init?.body ?? "{}"));
    sent.push({ method, body });
    if (method === "getChat") return Response.json({ ok: true, result: { id: -1001234567890, title: "Hisobot", type: "channel" } });
    if (method === "sendMessage" && !canPost) return Response.json({ ok: false, description: "forbidden" }, { status: 403 });
    return Response.json({ ok: true, result: {} });
  }) as typeof fetch;
  return { sent, bot: createBot(db, env, fetcher)! };
}

async function login(app: ReturnType<typeof createApp>, body: object = {}) {
  const agent = request.agent(app);
  await agent.post("/api/auth/dev").set("origin", WEB).send(body).expect(200);
  return agent;
}

describe("hisobot kanali", () => {
  it("admin ulaydi, tayyor ish haqida kim/narx/vaqt bilan xabar boradi", async () => {
    const tg = fakeBot();
    const app = createApp(db, env, { bot: tg.bot });
    const admin = await login(app);
    await admin.put("/api/admin/log-channel").set("origin", WEB).send({ ref: "-1001234567890" }).expect(200);
    expect(tg.sent.some((s) => s.method === "sendMessage" && /ulandi/.test(String(s.body.text)))).toBe(true);
    expect((await admin.get("/api/admin/log-channel").expect(200)).body.channel).toMatchObject({ chatId: "-1001234567890", title: "Hisobot", enabled: true });

    const user = await login(app, { as: "mijoz" });
    await user.post("/api/jobs").set("origin", WEB).send({ service: "essay", answers: essayAnswers(), requestKey: "log-key-00001" }).expect(201);
    const deps = { db, env, ai: createProvider(env), onDone: async (job: Parameters<typeof tg.bot.logChannel.logJob>[0]) => void (await tg.bot.logChannel.logJob(job)) };
    await processNextJob(deps);
    const post = tg.sent.filter((s) => s.method === "sendMessage" && String(s.body.text).includes("tayyor")).at(-1)!;
    expect(post.body.chat_id).toBe("-1001234567890");
    expect(String(post.body.text)).toMatch(/Insho/);
    expect(String(post.body.text)).toMatch(/bepul/);
    expect(String(post.body.text)).toMatch(/Vaqt: /);
    // Fayl ham kanalga boradi
    expect(tg.sent.filter((x) => x.method === "sendDocument")).toHaveLength(1);

    await admin.patch("/api/admin/log-channel").set("origin", WEB).send({ enabled: false }).expect(200);
    const before = tg.sent.length;
    await tg.bot.logChannel.logJob((await db.job.findFirstOrThrow()));
    expect(tg.sent.length).toBe(before);
  });

  it("bot yozolmasa saqlanmaydi; oddiy foydalanuvchi kira olmaydi", async () => {
    const tg = fakeBot(false);
    const app = createApp(db, env, { bot: tg.bot });
    const admin = await login(app);
    const res = await admin.put("/api/admin/log-channel").set("origin", WEB).send({ ref: "-1001234567890" }).expect(422);
    expect(res.body.error).toBe("bot_cannot_post");
    expect(await db.logChannel.count()).toBe(0);
    const user = await login(app, { as: "oddiy" });
    await user.put("/api/admin/log-channel").set("origin", WEB).send({ ref: "-1001234567890" }).expect(403);
  });
});
