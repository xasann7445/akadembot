import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createBot } from "../src/telegram/bot.js";
import { sha256 } from "../src/auth/login-token.js";
import { db, resetDb, testEnv, WEB } from "./helpers.js";

const env = testEnv({ TELEGRAM_BOT_TOKEN: "123:TEST", TELEGRAM_BOT_USERNAME: "akadem_test_bot" });
beforeEach(resetDb);
afterAll(() => db.$disconnect());

/** Telegram API oʻrniga: yuborilgan soʻrovlarni yozib oladi. */
function fakeTelegram() {
  const calls: { method: string; body: Record<string, unknown> }[] = [];
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ method: String(url).split("/").pop()!, body: JSON.parse(String(init?.body)) });
    return Response.json({ ok: true, result: {} });
  }) as typeof fetch;
  return { calls, bot: createBot(db, env, fetcher)! };
}

const tgUser: { id: number; first_name?: string; last_name?: string; username?: string } = { id: 777, first_name: "Ali", last_name: "Valiyev", username: "ali_v" };
const start = (token: string, from = tgUser) => ({
  update_id: 1,
  message: { text: `/start login_${token}`, chat: { id: from.id, type: "private" }, from },
});
const press = (action: "ok" | "no", id: string, from = tgUser) => ({
  update_id: 2,
  callback_query: { id: "cb1", data: `lt:${action}:${id}`, from, message: { message_id: 5, chat: { id: from.id } } },
});

async function begin(extraCookie = "") {
  const agent = request.agent(createApp(db, env, { bot: null }));
  const res = await agent.post("/api/auth/telegram/start").set("origin", WEB).set("cookie", extraCookie).send({}).expect(200);
  const token = res.body.token as string;
  const row = await db.loginToken.findUniqueOrThrow({ where: { tokenHash: sha256(token) } });
  return { agent, token, row, url: res.body.url as string };
}
const poll = (agent: ReturnType<typeof request.agent>, token: string) =>
  agent.post("/api/auth/telegram/poll").set("origin", WEB).send({ token });

/** Google bilan kirgan foydalanuvchi (dev kirish hisobi Google ga aylantiriladi). */
async function googleSession(as: string) {
  const agent = request.agent(createApp(db, env, { bot: null }));
  await agent.post("/api/auth/dev").set("origin", WEB).send({ as }).expect(200);
  await db.authAccount.updateMany({ data: { provider: "GOOGLE" }, where: { providerUserId: { endsWith: `:${as}` } } });
  return agent;
}

describe("bot orqali Telegram kirishi", () => {
  it("token uzun, havola botga ishora qiladi, bazada faqat hash", async () => {
    const { token, row, url } = await begin();
    expect(token.length).toBeGreaterThanOrEqual(32);
    expect(url).toBe(`https://t.me/akadem_test_bot?start=login_${token}`);
    expect(row.tokenHash).not.toBe(token);
    expect(row.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(5 * 60_000);
  });

  it("tasdiqlansa kirish beriladi, foydalanuvchi bonus bilan yaratiladi, token bir martalik", async () => {
    const { agent, token, row } = await begin();
    const { calls, bot } = fakeTelegram();
    expect((await poll(agent, token)).body).toEqual({ status: "pending", started: false });

    await bot.handleUpdate(start(token));
    const prompt = calls.find((c) => c.method === "sendMessage")!.body;
    expect(String(prompt.text)).toContain("Agar hozir oʻzingiz saytda kirish tugmasini bosmagan boʻlsangiz, tasdiqlamang.");
    expect(JSON.stringify(prompt.reply_markup)).toContain("Tasdiqlash");
    expect(JSON.stringify(prompt.reply_markup)).toContain("Bekor qilish");
    expect((await poll(agent, token)).body).toEqual({ status: "pending", started: true });

    await bot.handleUpdate(press("ok", row.id));
    const back = calls.filter((c) => c.method === "editMessageText").at(-1)!.body;
    expect(JSON.stringify(back.reply_markup)).toContain(`${WEB}/login`);
    expect(JSON.stringify(back)).not.toContain(token);

    expect((await poll(agent, token)).body).toEqual({ status: "done" });
    const me = (await agent.get("/api/me").expect(200)).body;
    expect(me.name).toBe("Ali Valiyev");
    expect(me.bonusBalance).toBe(3000);
    expect((await db.authAccount.findFirstOrThrow({ where: { provider: "TELEGRAM" } })).providerUserId).toBe("777");
    // Qayta ishlatib boʻlmaydi
    expect((await poll(agent, token)).body).toEqual({ status: "used" });
  });

  it("bekor qilinsa kirish berilmaydi", async () => {
    const { agent, token, row } = await begin();
    const { bot } = fakeTelegram();
    await bot.handleUpdate(start(token));
    await bot.handleUpdate(press("no", row.id));
    expect((await poll(agent, token)).body).toEqual({ status: "cancelled" });
    await agent.get("/api/me").expect(401);
    expect(await db.user.count()).toBe(0);
  });

  it("muddati oʻtgan token bilan bot tasdiq soʻramaydi, sayt kirish bermaydi", async () => {
    const { agent, token, row } = await begin();
    const { calls, bot } = fakeTelegram();
    await db.loginToken.update({ where: { id: row.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await bot.handleUpdate(start(token));
    expect(String(calls.at(-1)!.body.text)).toContain("eskirgan");
    expect(calls.some((c) => c.body.reply_markup)).toBe(false);
    expect((await poll(agent, token)).body).toEqual({ status: "expired" });
    expect(await db.user.count()).toBe(0);
  });

  it("tasdiqlanganidan keyin muddat tugasa ham kirish berilmaydi", async () => {
    const { agent, token, row } = await begin();
    const { bot } = fakeTelegram();
    await bot.handleUpdate(start(token));
    await bot.handleUpdate(press("ok", row.id));
    await db.loginToken.update({ where: { id: row.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await poll(agent, token)).body).toEqual({ status: "expired" });
    await agent.get("/api/me").expect(401);
  });

  it("boshqa brauzer sessiyasi tokenni ishlata olmaydi", async () => {
    const { agent, token, row } = await begin();
    const { bot } = fakeTelegram();
    await bot.handleUpdate(start(token));
    await bot.handleUpdate(press("ok", row.id));
    const other = request.agent(createApp(db, env, { bot: null }));
    expect((await poll(other, token)).body).toEqual({ status: "expired" });
    await other.get("/api/me").expect(401);
    // Egasi esa kira oladi
    expect((await poll(agent, token)).body).toEqual({ status: "done" });
  });

  it("havolani ochmagan odam tugmani bosib tasdiqlay olmaydi", async () => {
    const { agent, token, row } = await begin();
    const { bot } = fakeTelegram();
    await bot.handleUpdate(start(token));
    await bot.handleUpdate(press("ok", row.id, { id: 999, first_name: "Begona" }));
    expect((await poll(agent, token)).body).toEqual({ status: "pending", started: true });
    // Boshqa odam havolani ham ocholmaydi
    const { calls, bot: bot2 } = fakeTelegram();
    await bot2.handleUpdate(start(token, { id: 999, first_name: "Begona" }));
    expect(calls.some((c) => c.body.reply_markup)).toBe(false);
  });

  it("notoʻgʻri token xato bermaydi, boʻsh token rad etiladi", async () => {
    const agent = request.agent(createApp(db, env, { bot: null }));
    expect((await poll(agent, "x".repeat(43))).body).toEqual({ status: "expired" });
    await agent.post("/api/auth/telegram/poll").set("origin", WEB).send({ token: "qisqa" }).expect(400);
  });

  it("referal cookie yangi hisobga taalluqli", async () => {
    const inviter = await db.user.create({ data: { name: "Taklifchi" } });
    const { agent, token, row } = await begin(`ab_ref=${inviter.id}`);
    const { bot } = fakeTelegram();
    await bot.handleUpdate(start(token));
    await bot.handleUpdate(press("ok", row.id));
    await poll(agent, token);
    const me = (await agent.get("/api/me").expect(200)).body;
    expect((await db.user.findUniqueOrThrow({ where: { id: me.id } })).referrerId).toBe(inviter.id);
  });

  it("Google bilan kirgan foydalanuvchi Telegramni shu usulda bogʻlaydi", async () => {
    const agent = await googleSession("googleuser");
    const me = (await agent.get("/api/me").expect(200)).body;
    const started = await agent.post("/api/auth/telegram/start").set("origin", WEB).send({}).expect(200);
    const token = started.body.token as string;
    const row = await db.loginToken.findUniqueOrThrow({ where: { tokenHash: sha256(token) } });
    expect(row.linkUserId).toBe(me.id);
    const { bot } = fakeTelegram();
    await bot.handleUpdate(start(token));
    await bot.handleUpdate(press("ok", row.id));
    expect((await poll(agent, token)).body).toEqual({ status: "done" });
    expect((await agent.get("/api/me").expect(200)).body.linked.telegram).toBe(true);
    expect(await db.user.count()).toBe(1);
  });

  it("Telegram boshqa hisobda boʻlsa bogʻlanmaydi", async () => {
    const taken = await db.user.create({ data: { name: "Egasi", accounts: { create: { provider: "TELEGRAM", providerUserId: "777" } } } });
    const agent = await googleSession("boshqa");
    const token = (await agent.post("/api/auth/telegram/start").set("origin", WEB).send({}).expect(200)).body.token as string;
    const row = await db.loginToken.findUniqueOrThrow({ where: { tokenHash: sha256(token) } });
    const { bot } = fakeTelegram();
    await bot.handleUpdate(start(token));
    await bot.handleUpdate(press("ok", row.id));
    expect((await poll(agent, token)).body).toEqual({ status: "failed", error: "account_taken" });
    expect(taken.id).toBeTruthy();
  });

  it("eskirgan tokenlar yangi token yaratilganda tozalanadi", async () => {
    const old = await begin();
    await db.loginToken.update({ where: { id: old.row.id }, data: { expiresAt: new Date(Date.now() - 2 * 3_600_000) } });
    await begin();
    expect(await db.loginToken.findUnique({ where: { id: old.row.id } })).toBeNull();
  });

  it("sayt bekor qilsa token yaroqsiz boʻladi", async () => {
    const { agent, token } = await begin();
    await agent.post("/api/auth/telegram/cancel").set("origin", WEB).send({ token }).expect(200);
    expect((await poll(agent, token)).body).toEqual({ status: "cancelled" });
  });

  it("token yaratish IP boʻyicha cheklanadi", async () => {
    const agent = request.agent(createApp(db, env, { bot: null }));
    for (let i = 0; i < 10; i++) await agent.post("/api/auth/telegram/start").set("origin", WEB).send({}).expect(200);
    await agent.post("/api/auth/telegram/start").set("origin", WEB).send({}).expect(429);
  });

  it("bot sozlanmagan boʻlsa 503", async () => {
    const bare = testEnv();
    await request(createApp(db, bare, { bot: null })).post("/api/auth/telegram/start").set("origin", WEB).send({}).expect(503);
  });
});
