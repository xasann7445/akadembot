import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createProvider } from "../src/ai/index.js";
import { createApp } from "../src/app.js";
import { approveTopUp } from "../src/billing/topup.js";
import { processNextJob } from "../src/jobs/worker.js";
import { createBot } from "../src/telegram/bot.js";
import { db, essayAnswers, resetDb, testEnv, WEB } from "./helpers.js";

const env = testEnv({ TELEGRAM_BOT_TOKEN: "123:TEST", TELEGRAM_BOT_USERNAME: "akadem_test_bot" });
const deps = { db, env, ai: createProvider(env) };
beforeEach(resetDb);
afterAll(() => db.$disconnect());

/** Telegram API oʻrniga: soʻrovlarni yozib oladi. */
function fakeTelegram(status = 200, description = "") {
  const calls: { method: string; body: unknown }[] = [];
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ method: String(url).split("/").pop()!, body: init?.body });
    return Response.json({ ok: status === 200, description }, { status });
  }) as typeof fetch;
  return { calls, fetcher };
}

async function session(as: string, options: { ref?: string; app?: ReturnType<typeof createApp> } = {}) {
  const agent = request.agent(options.app ?? createApp(db, env, { bot: null }));
  const login = agent.post("/api/auth/dev").set("origin", WEB);
  if (options.ref) login.set("cookie", `ab_ref=${options.ref}`);
  await login.send({ as }).expect(200);
  const me = (await agent.get("/api/me").expect(200)).body;
  return {
    id: me.id as string,
    me: async () => (await agent.get("/api/me").expect(200)).body,
    get: (url: string) => agent.get(url),
    post: (url: string, body: object = {}) => agent.post(url).set("origin", WEB).send(body),
  };
}

type User = Awaited<ReturnType<typeof session>>;

async function essay(user: User, key: string) {
  const job = (await user.post("/api/jobs", { service: "essay", answers: essayAnswers(), requestKey: key }).expect(201)).body;
  await processNextJob(deps);
  return job;
}

describe("referal", () => {
  it("birinchi ish uchun bir marta bonus va toʻlovlardan foiz", async () => {
    const inviter = await session("taklifchi");
    const friend = await session("dost", { ref: inviter.id });
    expect((await db.user.findUniqueOrThrow({ where: { id: friend.id } })).referrerId).toBe(inviter.id);
    // Roʻyxatdan oʻtish bonusi yoʻq: ikkalasida ham 0
    expect((await friend.me()).bonusBalance).toBe(0);
    expect((await inviter.me()).bonusBalance).toBe(0);

    await db.user.update({ where: { id: friend.id }, data: { realBalance: 10_000 } });
    // Doʻstning birinchi ishi bepul, lekin taklifchi mukofoti baribir bir marta beriladi
    await essay(friend, "ref-essay-key-1");
    expect((await friend.me()).realBalance).toBe(10_000);
    expect((await inviter.me()).bonusBalance).toBe(1500);
    await essay(friend, "ref-essay-key-2");
    expect((await friend.me()).realBalance).toBe(8000);
    expect((await inviter.me()).bonusBalance).toBe(1500);

    const topUp = await db.topUpRequest.create({ data: { userId: friend.id, amount: 25_000 } });
    await approveTopUp(db, topUp.id);
    expect((await inviter.me()).bonusBalance).toBe(6500);

    const stats = (await inviter.get("/api/referral").expect(200)).body;
    expect(stats).toMatchObject({ invited: 1, earned: 6500, percent: 20, months: 12 });
    expect(stats.siteLink).toBe(`${WEB}/login?ref=${inviter.id}`);
    expect(stats.botLink).toBe(`https://t.me/akadem_test_bot?start=ref_${inviter.id}`);
  });

  it("muddat oʻtgach foiz berilmaydi, notoʻgʻri havola eʼtiborsiz", async () => {
    const inviter = await session("taklifchi");
    const friend = await session("dost", { ref: inviter.id });
    const stranger = await session("begona", { ref: "yoqbunaqafoydalanuvchi" });
    expect((await db.user.findUniqueOrThrow({ where: { id: stranger.id } })).referrerId).toBeNull();

    await db.user.update({ where: { id: friend.id }, data: { createdAt: new Date(Date.now() - 400 * 86_400_000) } });
    const topUp = await db.topUpRequest.create({ data: { userId: friend.id, amount: 25_000 } });
    await approveTopUp(db, topUp.id);
    expect((await inviter.me()).bonusBalance).toBe(0);
  });
});

describe("bildirishnoma va yordam", () => {
  it("oʻqilmaganlar sanaladi va oʻqilgan deb belgilanadi", async () => {
    const user = await session("oqituvchi");
    await essay(user, "notify-key-0001");
    expect((await user.me()).unreadNotifications).toBe(1);
    const list = (await user.get("/api/notifications").expect(200)).body;
    expect(list[0]).toMatchObject({ title: "Ish tayyor", read: false });
    await user.post("/api/notifications/read").expect(200);
    expect((await user.me()).unreadNotifications).toBe(0);
  });

  it("yordam xabari saqlanadi va faqat egasiga koʻrinadi", async () => {
    const user = await session("savol");
    await user.post("/api/support", { text: "Chekim qachon tasdiqlanadi?" }).expect(201);
    await user.post("/api/support", { text: "" }).expect(400);
    expect((await user.get("/api/support").expect(200)).body).toHaveLength(1);
    const other = await session("boshqa");
    expect((await other.get("/api/support").expect(200)).body).toHaveLength(0);
  });
});

describe("telegram bot", () => {
  it("tayyor faylni yuboradi; /start bosilmagan boʻlsa tushuntiradi", async () => {
    const ok = fakeTelegram();
    const app = createApp(db, env, { bot: createBot(db, env, ok.fetcher) });
    const user = await session("tg", { app });
    const job = await essay(user, "telegram-key-001");
    await user.post(`/api/jobs/${job.id}/telegram`).expect(200);
    expect(ok.calls.map((c) => c.method)).toEqual(["sendDocument"]);
    const form = ok.calls[0]!.body as FormData;
    expect(form.get("chat_id")).toBe("dev-user:tg");
    expect((form.get("document") as File).name).toMatch(/\.docx$/);

    const blocked = fakeTelegram(403, "Forbidden: bot can't initiate conversation with a user");
    const second = await session("tg", { app: createApp(db, env, { bot: createBot(db, env, blocked.fetcher) }) });
    expect((await second.post(`/api/jobs/${job.id}/telegram`).expect(409)).body.error).toBe("telegram_not_started");
  });

  it("token boʻlmasa oʻchiq", async () => {
    const user = await session("notoken");
    const job = await essay(user, "telegram-key-002");
    expect((await user.post(`/api/jobs/${job.id}/telegram`).expect(503)).body.error).toBe("telegram_not_configured");
    expect(createBot(db, testEnv())).toBeNull();
  });

  it("/start ref_ID taklifni eslab qoladi va roʻyxatdan oʻtishda qoʻllaydi", async () => {
    const inviter = await session("taklifchi");
    const tg = fakeTelegram();
    const bot = createBot(db, env, tg.fetcher)!;
    const start = (text: string) => bot.handleUpdate({ update_id: 1, message: { text, chat: { id: 555, type: "private" }, from: { id: 555 } } });
    await start(`/start ref_${inviter.id}`);
    await start("/start ref_boshqaodam12345");
    expect((await db.botUser.findUniqueOrThrow({ where: { telegramId: "555" } })).referrerId).toBe(inviter.id);
    expect(tg.calls.map((c) => c.method)).toEqual(["sendMessage", "sendMessage"]);

    const { signInWith } = await import("../src/auth/accounts.js");
    const id = await signInWith(db, { provider: "TELEGRAM", providerUserId: "555", name: "Yangi" });
    expect((await db.user.findUniqueOrThrow({ where: { id } })).referrerId).toBe(inviter.id);
  });
});
