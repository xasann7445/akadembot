import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createBot } from "../src/telegram/bot.js";
import { signInitData } from "./helpers-webapp.js";
import { db, resetDb, testEnv, WEB } from "./helpers.js";

const TOKEN = "123:TEST";
const env = testEnv({ TELEGRAM_BOT_TOKEN: TOKEN, TELEGRAM_BOT_USERNAME: "akadem_test_bot" });
beforeEach(resetDb);
afterAll(() => db.$disconnect());

const person = { id: 424242, first_name: "Ali", last_name: "Valiyev", username: "ali_v" };
const login = (agent: ReturnType<typeof request.agent>, initData: unknown) => agent.post("/api/auth/telegram/webapp").set("origin", WEB).send({ initData });

describe("Telegram Mini App: initData bilan kirish", () => {
  it("toʻgʻri imzo: foydalanuvchi bonussiz yaratiladi, birinchi ishi bepul, Bearer token ishlaydi", async () => {
    const app = createApp(db, env, { bot: null });
    const res = await login(request.agent(app), signInitData(TOKEN, person)).expect(200);
    expect(res.body.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    // Cookie ishlamaydigan muhit: faqat Authorization sarlavhasi
    const bare = request(app);
    const me = (await bare.get("/api/me").set("origin", WEB).set("authorization", `Bearer ${res.body.token}`).expect(200)).body;
    expect(me.name).toBe("Ali Valiyev");
    expect([me.bonusBalance, me.realBalance, me.freeJobAvailable]).toEqual([0, 0, true]);
    expect(await db.ledgerEntry.count()).toBe(0);
    expect(me.linked.telegram).toBe(true);
    const account = await db.authAccount.findFirstOrThrow({ where: { provider: "TELEGRAM" } });
    expect(account.providerUserId).toBe("424242");
    expect(account.username).toBe("ali_v");
  });

  it("ikkinchi kirishda xuddi shu foydalanuvchi, balans oʻzgarmaydi", async () => {
    const app = createApp(db, env, { bot: null });
    const first = await login(request.agent(app), signInitData(TOKEN, person)).expect(200);
    const second = await login(request.agent(app), signInitData(TOKEN, person)).expect(200);
    expect(second.body.token).not.toBe(first.body.token);
    expect(await db.user.count()).toBe(1);
    const me = (await request(app).get("/api/me").set("origin", WEB).set("authorization", `Bearer ${second.body.token}`).expect(200)).body;
    expect([me.bonusBalance, me.realBalance]).toEqual([0, 0]);
  });

  it("taklif botdagi /start dan olinadi (BotUser)", async () => {
    const referrer = await db.user.create({ data: { name: "Taklif qiluvchi" } });
    await db.botUser.create({ data: { telegramId: "424242", referrerId: referrer.id } });
    const app = createApp(db, env, { bot: null });
    await login(request.agent(app), signInitData(TOKEN, person)).expect(200);
    const invited = await db.user.findFirstOrThrow({ where: { accounts: { some: { providerUserId: "424242" } } } });
    expect(invited.referrerId).toBe(referrer.id);
  });

  it("eskirgan initData (24 soatdan eski) rad etiladi", async () => {
    const app = createApp(db, env, { bot: null });
    const old = Math.floor(Date.now() / 1000) - 25 * 60 * 60;
    await login(request.agent(app), signInitData(TOKEN, person, { authDate: old })).expect(401);
    const fresh = Math.floor(Date.now() / 1000) - 23 * 60 * 60;
    await login(request.agent(app), signInitData(TOKEN, person, { authDate: fresh })).expect(200);
  });

  it("soxta imzo, boshqa token bilan imzolangan va oʻzgartirilgan maʼlumot 401", async () => {
    const app = createApp(db, env, { bot: null });
    await login(request.agent(app), signInitData("999:BOSHQA", person)).expect(401);
    await login(request.agent(app), signInitData(TOKEN, person, { tamper: true })).expect(401);
    const fake = signInitData(TOKEN, person).replace(/hash=[a-f0-9]{64}/, `hash=${"0".repeat(64)}`);
    await login(request.agent(app), fake).expect(401);
    expect(await db.user.count()).toBe(0);
  });

  it("initData yoʻq yoki notoʻgʻri turda boʻlsa 401", async () => {
    const app = createApp(db, env, { bot: null });
    for (const bad of [undefined, "", "hash=abc", 123, { a: 1 }, "user=%7B%7D&auth_date=1"]) {
      await login(request.agent(app), bad).expect(401);
    }
  });

  it("hash dan boshqa maydon qoʻshilsa imzo buziladi", async () => {
    const app = createApp(db, env, { bot: null });
    await login(request.agent(app), `${signInitData(TOKEN, person)}&start_param=hack`).expect(401);
    // imzolangan start_param esa qabul qilinadi
    await login(request.agent(app), signInitData(TOKEN, person, { extra: { start_param: "ok" } })).expect(200);
  });

  it("bot tokeni sozlanmagan boʻlsa 503", async () => {
    const app = createApp(db, testEnv(), { bot: null });
    await login(request.agent(app), signInitData(TOKEN, person)).expect(503);
  });

  it("noto'g'ri Bearer token: 401, cookie bilan ham ishlaydi", async () => {
    const app = createApp(db, env, { bot: null });
    await request(app).get("/api/me").set("origin", WEB).set("authorization", `Bearer ${"x".repeat(43)}`).expect(401);
    const agent = request.agent(app);
    await login(agent, signInitData(TOKEN, person)).expect(200);
    await agent.get("/api/me").set("origin", WEB).expect(200);
  });

  it("Bearer bilan chiqilganda sessiya oʻchadi", async () => {
    const app = createApp(db, env, { bot: null });
    const { token } = (await login(request.agent(app), signInitData(TOKEN, person)).expect(200)).body;
    const auth = { authorization: `Bearer ${token}` };
    await request(app).post("/api/auth/logout").set("origin", WEB).set(auth).expect(200);
    await request(app).get("/api/me").set("origin", WEB).set(auth).expect(401);
  });

  it("bloklangan foydalanuvchi kira olmaydi", async () => {
    const app = createApp(db, env, { bot: null });
    await login(request.agent(app), signInitData(TOKEN, person)).expect(200);
    await db.user.updateMany({ data: { blockedAt: new Date() } });
    await login(request.agent(app), signInitData(TOKEN, person)).expect(403);
  });
});

describe("bot Mini App tugmalari", () => {
  const httpsEnv = testEnv({ TELEGRAM_BOT_TOKEN: TOKEN, WEB_URL: "https://akadem.example" });
  function tg(e = httpsEnv) {
    const calls: { method: string; body: Record<string, unknown> }[] = [];
    const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
      const raw = init?.body;
      calls.push({
        method: String(url).split("/").pop()!,
        body: raw instanceof FormData ? Object.fromEntries([...raw.entries()].map(([k, v]) => [k, typeof v === "string" ? v : "(fayl)"])) : JSON.parse(String(raw)),
      });
      return Response.json({ ok: true, result: { message_id: 1 } });
    }) as typeof fetch;
    return { calls, bot: createBot(db, e, fetcher)! };
  }
  const start = (text: string) => ({ update_id: 1, message: { text, chat: { id: 9, type: "private" }, from: { id: 9, first_name: "Vali" } } });

  it("/start: salom + web_app tugmasi (saytga havola emas)", async () => {
    const { bot, calls } = tg();
    await bot.handleUpdate(start("/start"));
    const body = calls.find((c) => c.method === "sendMessage")!.body;
    expect(JSON.stringify(body.reply_markup)).toContain('"web_app":{"url":"https://akadem.example"}');
    expect(JSON.stringify(body.reply_markup)).toContain("📱 Ilovani ochish");
    expect(String(body.text)).not.toContain("Sayt:");
  });

  it("menyu tugmasi web_app sifatida oʻrnatiladi", async () => {
    const { bot, calls } = tg();
    await bot.setupMenu();
    const body = calls.find((c) => c.method === "setChatMenuButton")!.body;
    expect(body.menu_button).toEqual({ type: "web_app", text: "📚 AkademBot", web_app: { url: "https://akadem.example" } });
  });

  it("https boʻlmagan manzilda (lokal) tugma qoʻyilmaydi, matnda havola qoladi", async () => {
    const { bot, calls } = tg(testEnv({ TELEGRAM_BOT_TOKEN: TOKEN }));
    await bot.setupMenu();
    expect(calls.some((c) => c.method === "setChatMenuButton")).toBe(false);
    await bot.handleUpdate(start("/start"));
    const body = calls.find((c) => c.method === "sendMessage")!.body;
    expect(body.reply_markup).toBeUndefined();
    expect(String(body.text)).toContain(WEB);
  });

  it("Telegramga yuborish: '✅ Tayyor' xabari va ochish tugmasi bilan fayl ketadi", async () => {
    const { bot, calls } = tg();
    const user = await db.user.create({ data: { name: "U", accounts: { create: { provider: "TELEGRAM", providerUserId: "9" } } } });
    const job = await db.job.create({ data: { userId: user.id, service: "essay", title: "Suv resurslari", input: {}, price: 0, status: "DONE" } });
    const { createStorage } = await import("../src/files/storage.js");
    const path = await createStorage(httpsEnv.FILES_DIR).save("jobs/x", "docx", Buffer.from("PK"));
    await db.generatedFile.create({ data: { jobId: job.id, userId: user.id, kind: "DOCX", name: "suv.docx", storagePath: path, size: 2 } });
    expect(await bot.sendJob(job)).toBe("sent");
    const doc = calls.find((c) => c.method === "sendDocument")!.body;
    expect(doc.caption).toBe("✅ Tayyor: Suv resurslari");
    expect(String(doc.reply_markup)).toContain(`https://akadem.example/tasks/${job.id}`);
  });
});
