import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createBot } from "../src/telegram/bot.js";
import { signInitData } from "./helpers-webapp.js";
import { db, resetDb, testEnv, WEB } from "./helpers.js";

const TOKEN = "123:TEST";
const env = testEnv({ TELEGRAM_BOT_TOKEN: TOKEN, TELEGRAM_BOT_USERNAME: "akadem_test_bot", ADMIN_TELEGRAM_IDS: "1001", WEB_URL: "http://localhost:3000" });
beforeEach(resetDb);
afterAll(() => db.$disconnect());

const BOT_ID = 999;
const CH1 = { id: -1001111111111, title: "Birinchi kanal", username: "birinchi", type: "channel" };
const CH2 = { id: -1002222222222, title: "Yopiq kanal", type: "channel" };
const alice = { id: 7001, first_name: "Alisa" };
const admin = { id: 1001, first_name: "Admin" };

interface Call {
  method: string;
  body: Record<string, unknown>;
}

/** Telegram oʻrniga: kanallar, azolik holatlari va xatolarni sozlash mumkin. */
function fakeTelegram() {
  const calls: Call[] = [];
  const chats = new Map<string, typeof CH1 | typeof CH2>([[String(CH1.id), CH1], ["@birinchi", CH1], [String(CH2.id), CH2]]);
  /** "chatId:userId" → holat */
  const status = new Map<string, string | { status: string; is_member?: boolean } | "error">();
  let next = 100;
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    const raw = init?.body;
    const body = raw instanceof FormData ? Object.fromEntries([...raw.entries()].map(([k, v]) => [k, typeof v === "string" ? v : "(fayl)"])) : JSON.parse(String(raw));
    const method = String(url).split("/").pop()!;
    calls.push({ method, body });
    if (method === "getMe") return Response.json({ ok: true, result: { id: BOT_ID } });
    if (method === "getChat") {
      const chat = chats.get(String(body.chat_id));
      return chat ? Response.json({ ok: true, result: chat }) : Response.json({ ok: false, description: "Bad Request: chat not found" }, { status: 400 });
    }
    if (method === "getChatMember") {
      const found = status.get(`${body.chat_id}:${body.user_id}`);
      if (found === "error") return Response.json({ ok: false, description: "Forbidden: bot is not a member of the channel chat" }, { status: 403 });
      if (found === undefined) return Response.json({ ok: true, result: { status: "left" } });
      return Response.json({ ok: true, result: typeof found === "string" ? { status: found } : found });
    }
    if (method === "createChatInviteLink") return Response.json({ ok: true, result: { invite_link: "https://t.me/+PRIVATE123" } });
    return Response.json({ ok: true, result: { message_id: next++ } });
  }) as typeof fetch;
  const bot = createBot(db, env, fetcher)!;
  const asked = () => calls.filter((c) => c.method === "getChatMember" && c.body.user_id !== BOT_ID);
  return { calls, bot, status, asked, chats };
}

async function session(tg: ReturnType<typeof fakeTelegram>, person = alice) {
  const app = createApp(db, env, { bot: tg.bot });
  const { token } = (await request(app).post("/api/auth/telegram/webapp").set("origin", WEB).send({ initData: signInitData(TOKEN, person) }).expect(200)).body;
  const auth = { authorization: `Bearer ${token}` };
  return {
    app,
    jobs: () => request(app).post("/api/jobs").set("origin", WEB).set(auth).send({}),
    suggest: () => request(app).post("/api/ai/suggest-topic").set("origin", WEB).set(auth).send({}),
    get: (url: string) => request(app).get(url).set("origin", WEB).set(auth),
    post: (url: string, body: object = {}) => request(app).post(url).set("origin", WEB).set(auth).send(body),
    patch: (url: string, body: object) => request(app).patch(url).set("origin", WEB).set(auth).send(body),
    del: (url: string) => request(app).delete(url).set("origin", WEB).set(auth),
  };
}

/** Funksiyani yoqib, kanallarni bazaga qoʻshadi (admin paneldan qoʻshishning natijasi). */
async function configure(channels: { chat: typeof CH1 | typeof CH2; link?: string }[], enabled = true) {
  if (enabled) await db.setting.create({ data: { key: "sub.enabled", value: 1 } });
  let position = 1;
  for (const { chat, link } of channels) {
    await db.requiredChannel.create({
      data: { chatId: String(chat.id), title: chat.title, username: "username" in chat ? chat.username : null, inviteLink: link ?? `https://t.me/${"username" in chat ? chat.username : "+PRIVATE"}`, position: position++ },
    });
  }
}

const update = (from: typeof alice, text: string) => ({ update_id: 1, message: { text, chat: { id: from.id, type: "private" }, from } });
const press = (from: typeof alice, data: string) => ({ update_id: 2, callback_query: { id: "cb1", data, from, message: { message_id: 55, chat: { id: from.id } } } });

describe("obuna tekshiruvi (API)", () => {
  it("funksiya oʻchiq: tekshiruv ham, Telegram chaqiruvi ham yoʻq", async () => {
    const tg = fakeTelegram();
    await configure([{ chat: CH1 }], false);
    const s = await session(tg);
    await s.jobs().expect(400);
    expect(tg.asked()).toHaveLength(0);
  });

  it("kanallar roʻyxati boʻsh: tekshiruv yoʻq", async () => {
    const tg = fakeTelegram();
    await configure([]);
    const s = await session(tg);
    await s.jobs().expect(400);
    await s.suggest().expect((r) => expect(r.status).not.toBe(403));
    expect(tg.asked()).toHaveLength(0);
    expect((await s.get("/api/subscription").expect(200)).body).toEqual({ required: false, needsTelegram: false, channels: [] });
  });

  it("obuna bor: oʻtadi", async () => {
    const tg = fakeTelegram();
    await configure([{ chat: CH1 }]);
    tg.status.set(`${CH1.id}:${alice.id}`, "member");
    const s = await session(tg);
    await s.jobs().expect(400);
  });

  it("obuna yoʻq: 403 SUBSCRIPTION_REQUIRED va kanallar", async () => {
    const tg = fakeTelegram();
    await configure([{ chat: CH1 }]);
    const s = await session(tg);
    const res = await s.jobs().expect(403);
    expect(res.body.code).toBe("SUBSCRIPTION_REQUIRED");
    expect(res.body.channels).toEqual([{ id: expect.any(String), title: "Birinchi kanal", url: "https://t.me/birinchi" }]);
  });

  it("bir nechta kanal: faqat obuna boʻlinmagani qaytadi", async () => {
    const tg = fakeTelegram();
    await configure([{ chat: CH1 }, { chat: CH2 }]);
    tg.status.set(`${CH1.id}:${alice.id}`, "creator");
    const res = await (await session(tg)).jobs().expect(403);
    expect(res.body.channels.map((c: { title: string }) => c.title)).toEqual(["Yopiq kanal"]);
    expect(res.body.channels[0].url).toBe("https://t.me/+PRIVATE");
  });

  it("restricted: is_member ga qaraydi; left va kicked obuna emas", async () => {
    const tg = fakeTelegram();
    await configure([{ chat: CH1 }]);
    const s = await session(tg);
    const key = `${CH1.id}:${alice.id}`;
    for (const [state, blocked] of [
      [{ status: "restricted", is_member: true }, false],
      [{ status: "restricted", is_member: false }, true],
      ["left", true],
      ["kicked", true],
      ["administrator", false],
    ] as const) {
      tg.status.set(key, state);
      await s.jobs().expect(blocked ? 403 : 400);
    }
  });

  it("natija 5 daqiqa keshlanadi, generatsiya va toʻlov oldidan esa qayta tekshiriladi", async () => {
    const tg = fakeTelegram();
    await configure([{ chat: CH1 }]);
    tg.status.set(`${CH1.id}:${alice.id}`, "member");
    const s = await session(tg);
    await s.suggest();
    await s.suggest();
    await s.suggest();
    expect(tg.asked()).toHaveLength(1);
    // Generatsiya: keshsiz
    await s.jobs();
    expect(tg.asked()).toHaveLength(2);
    // Toʻlov: keshsiz. Chiqib ketgan foydalanuvchi kesh tufayli oʻtib ketmaydi.
    tg.status.set(`${CH1.id}:${alice.id}`, "left");
    await s.post("/api/topups/intent", { amount: 10000 }).expect(403);
    expect(tg.asked()).toHaveLength(3);
  });

  it("admin (ADMIN_TELEGRAM_IDS) tekshiruvdan ozod", async () => {
    const tg = fakeTelegram();
    await configure([{ chat: CH1 }]);
    const s = await session(tg, admin);
    await s.jobs().expect(400);
    expect(tg.asked()).toHaveLength(0);
  });

  it("bot kanalda admin emas / Telegram xatosi: foydalanuvchi bloklanmaydi, adminga bir marta ogohlantirish", async () => {
    const tg = fakeTelegram();
    await configure([{ chat: CH1 }]);
    tg.status.set(`${CH1.id}:${alice.id}`, "error");
    const s = await session(tg);
    await s.jobs().expect(400);
    await s.jobs().expect(400);
    const alerts = tg.calls.filter((c) => c.method === "sendMessage" && String(c.body.chat_id) === "1001");
    expect(alerts).toHaveLength(1);
    expect(String(alerts[0]!.body.text)).toContain("@birinchi");
    expect(String(alerts[0]!.body.text)).toContain("admin emas");
    expect((await db.requiredChannel.findFirstOrThrow()).alertedAt).not.toBeNull();
    // Tuzalgach holat tiklanadi va keyingi xatoda yana ogohlantiriladi
    tg.status.set(`${CH1.id}:${alice.id}`, "member");
    await s.jobs().expect(400);
    expect((await db.requiredChannel.findFirstOrThrow()).alertedAt).toBeNull();
  });

  it("nofaol kanal tekshirilmaydi", async () => {
    const tg = fakeTelegram();
    await configure([{ chat: CH1 }]);
    await db.requiredChannel.updateMany({ data: { active: false } });
    await (await session(tg)).jobs().expect(400);
    expect(tg.asked()).toHaveLength(0);
  });

  it("Google foydalanuvchisi (Telegram ulanmagan): 'Saytda ham talab qilish' oʻchiq boʻlsa oʻtadi, yoqilsa TELEGRAM_REQUIRED", async () => {
    const tg = fakeTelegram();
    await configure([{ chat: CH1 }]);
    const app = createApp(db, env, { bot: tg.bot });
    const agent = request.agent(app);
    await agent.post("/api/auth/dev").set("origin", WEB).send({ as: "google-user" }).expect(200);
    await db.authAccount.deleteMany({ where: { provider: "TELEGRAM" } });
    await db.authAccount.create({ data: { userId: (await db.user.findFirstOrThrow()).id, provider: "GOOGLE", providerUserId: "g-1" } });
    await agent.post("/api/jobs").set("origin", WEB).send({}).expect(400);
    await db.setting.create({ data: { key: "sub.requireWeb", value: 1 } });
    const res = await agent.post("/api/jobs").set("origin", WEB).send({}).expect(403);
    expect(res.body.code).toBe("TELEGRAM_REQUIRED");
    expect(res.body.channels).toHaveLength(1);
    expect(tg.asked()).toHaveLength(0);
    expect((await agent.get("/api/subscription").set("origin", WEB).expect(200)).body).toMatchObject({ required: true, needsTelegram: true });
  });

  it("GET /subscription va POST /subscription/check (keshsiz)", async () => {
    const tg = fakeTelegram();
    await configure([{ chat: CH1 }]);
    const s = await session(tg);
    expect((await s.get("/api/subscription").expect(200)).body).toMatchObject({ required: true, needsTelegram: false, channels: [{ title: "Birinchi kanal" }] });
    tg.status.set(`${CH1.id}:${alice.id}`, "member");
    // Kesh hali "yoʻq" deb turibdi, "Tekshirish" esa keshsiz
    expect((await s.get("/api/subscription")).body.required).toBe(true);
    expect((await s.post("/api/subscription/check").expect(200)).body).toEqual({ required: false, needsTelegram: false, channels: [] });
    await s.jobs().expect(400);
  });

  it("profil, balans va login ochiq qoladi", async () => {
    const tg = fakeTelegram();
    await configure([{ chat: CH1 }]);
    const s = await session(tg);
    for (const url of ["/api/me", "/api/ledger", "/api/topups", "/api/topup/info"]) await s.get(url).expect(200);
  });

  it("statistika: obuna boʻlmagan holda koʻrilib, keyin obuna boʻlganlar hisoblanadi", async () => {
    const tg = fakeTelegram();
    await configure([{ chat: CH1 }]);
    const s = await session(tg);
    await s.jobs().expect(403);
    tg.status.set(`${CH1.id}:${alice.id}`, "member");
    await s.post("/api/subscription/check");
    const adminSession = await session(tg, admin);
    const body = (await adminSession.get("/api/admin/subscription").expect(200)).body;
    expect(body.channels[0]).toMatchObject({ title: "Birinchi kanal", joined: 1, active: true, problem: false });
  });
});

describe("bot: obuna ogohlantirishi", () => {
  it("/start ozod, boshqa xabar ogohlantirish oladi (URL tugma + Tekshirish)", async () => {
    const tg = fakeTelegram();
    await configure([{ chat: CH1 }, { chat: CH2 }]);
    await tg.bot.handleUpdate(update(alice, "/start"));
    expect(tg.calls.some((c) => c.method === "sendMessage" && String(c.body.text).includes("Assalomu alaykum"))).toBe(true);
    expect(tg.asked()).toHaveLength(0);
    await tg.bot.handleUpdate(update(alice, "salom"));
    const msg = tg.calls.filter((c) => c.method === "sendMessage").at(-1)!.body;
    expect(msg.text).toBe("📢 Botdan foydalanish uchun quyidagi kanallarga obuna boʻling:");
    const markup = JSON.stringify(msg.reply_markup);
    expect(markup).toContain('"url":"https://t.me/birinchi"');
    expect(markup).toContain('"url":"https://t.me/+PRIVATE"');
    expect(markup).toContain('"callback_data":"sub:check"');
    expect(markup).toContain("✅ Tekshirish");
  });

  it("buyruq, tugma va chek yuborish ham bloklanadi; kirish tugmalari ochiq", async () => {
    const tg = fakeTelegram();
    await configure([{ chat: CH1 }]);
    await tg.bot.handleUpdate(update(alice, "/pending"));
    await tg.bot.handleUpdate({ update_id: 3, message: { chat: { id: alice.id, type: "private" }, from: alice, photo: [{ file_id: "x" }] } });
    expect(tg.calls.filter((c) => c.method === "sendMessage" && String(c.body.text).startsWith("📢"))).toHaveLength(2);
    await tg.bot.handleUpdate(press(alice, "foo:bar"));
    expect(tg.calls.filter((c) => c.method === "sendMessage" && String(c.body.text).startsWith("📢"))).toHaveLength(3);
    const before = tg.asked().length;
    await tg.bot.handleUpdate(press(alice, "lt:ok:abcdefghijklmnopqrstu"));
    expect(tg.asked().length).toBe(before);
  });

  it("'Tekshirish': obuna bor → xabar oʻchadi va '✅ Rahmat!' + menyu", async () => {
    const tg = fakeTelegram();
    await configure([{ chat: CH1 }]);
    tg.status.set(`${CH1.id}:${alice.id}`, "member");
    await tg.bot.handleUpdate(press(alice, "sub:check"));
    expect(tg.calls.some((c) => c.method === "deleteMessage" && c.body.message_id === 55)).toBe(true);
    expect(String(tg.calls.filter((c) => c.method === "sendMessage").at(-1)!.body.text)).toContain("✅ Rahmat!");
  });

  it("'Tekshirish': obuna yoʻq → qolgan kanallar alert bilan", async () => {
    const tg = fakeTelegram();
    await configure([{ chat: CH1 }, { chat: CH2 }]);
    tg.status.set(`${CH1.id}:${alice.id}`, "member");
    await tg.bot.handleUpdate(press(alice, "sub:check"));
    const alert = tg.calls.filter((c) => c.method === "answerCallbackQuery").at(-1)!.body;
    expect(alert.show_alert).toBe(true);
    expect(String(alert.text)).toContain("Yopiq kanal");
    expect(String(alert.text)).not.toContain("Birinchi kanal");
    expect(tg.calls.some((c) => c.method === "deleteMessage")).toBe(false);
  });

  it("admin ozod: buyruq va tugmalar ogohlantirishsiz ishlaydi", async () => {
    const tg = fakeTelegram();
    await configure([{ chat: CH1 }]);
    await tg.bot.handleUpdate(update(admin, "/pending"));
    await tg.bot.handleUpdate(press(admin, "tp:ok:abcdefghijklmnopqrstu"));
    expect(tg.calls.some((c) => c.method === "sendMessage" && String(c.body.text).startsWith("📢"))).toBe(false);
    expect(tg.asked()).toHaveLength(0);
  });

  it("funksiya oʻchiq yoki kanal yoʻq: bot ham tekshirmaydi", async () => {
    const tg = fakeTelegram();
    await tg.bot.handleUpdate(update(alice, "salom"));
    await configure([], true);
    await tg.bot.handleUpdate(update(alice, "salom"));
    expect(tg.calls.some((c) => c.method === "getChatMember")).toBe(false);
    expect(tg.calls.some((c) => String(c.body.text ?? "").startsWith("📢"))).toBe(false);
  });
});

describe("admin: kanal qoʻshish", () => {
  async function adminApi(tg = fakeTelegram()) {
    return { tg, s: await session(tg, admin) };
  }

  it("ommaviy kanal: @username bilan, nom getChat dan, havola t.me/username", async () => {
    const { tg, s } = await adminApi();
    tg.status.set(`${CH1.id}:${BOT_ID}`, "administrator");
    const res = await s.post("/api/admin/subscription/channels", { ref: "@birinchi" }).expect(201);
    expect(res.body).toMatchObject({ chatId: String(CH1.id), title: "Birinchi kanal", inviteLink: "https://t.me/birinchi", active: true, position: 1, joined: 0 });
  });

  it("t.me havola va -100 ID ham qabul qilinadi", async () => {
    const { tg, s } = await adminApi();
    tg.status.set(`${CH1.id}:${BOT_ID}`, "creator");
    tg.status.set(`${CH2.id}:${BOT_ID}`, "administrator");
    await s.post("/api/admin/subscription/channels", { ref: "https://t.me/birinchi" }).expect(201);
    const res = await s.post("/api/admin/subscription/channels", { ref: String(CH2.id) }).expect(201);
    // Yopiq kanal: bot havolani oʻzi yaratadi
    expect(res.body.inviteLink).toBe("https://t.me/+PRIVATE123");
    expect(res.body.position).toBe(2);
  });

  it("yopiq kanalda admin havolani oʻzi kiritishi mumkin", async () => {
    const { tg, s } = await adminApi();
    tg.status.set(`${CH2.id}:${BOT_ID}`, "administrator");
    const res = await s.post("/api/admin/subscription/channels", { ref: String(CH2.id), inviteLink: "https://t.me/+MENIKI" }).expect(201);
    expect(res.body.inviteLink).toBe("https://t.me/+MENIKI");
    expect(tg.calls.some((c) => c.method === "createChatInviteLink")).toBe(false);
  });

  it("bot kanalda admin emas: 'Botni kanalga admin qiling' xatosi, kanal saqlanmaydi", async () => {
    const { tg, s } = await adminApi();
    tg.status.set(`${CH1.id}:${BOT_ID}`, "member");
    const res = await s.post("/api/admin/subscription/channels", { ref: "@birinchi" }).expect(422);
    expect(res.body.error).toBe("bot_not_admin");
    expect(await db.requiredChannel.count()).toBe(0);
  });

  it("kanal topilmadi, notoʻgʻri ma'lumot va takror", async () => {
    const { tg, s } = await adminApi();
    expect((await s.post("/api/admin/subscription/channels", { ref: "@yoq_kanal" }).expect(404)).body.error).toBe("channel_not_found");
    expect((await s.post("/api/admin/subscription/channels", { ref: "https://t.me/+abcdef" }).expect(400)).body.error).toBe("channel_ref_invalid");
    expect((await s.post("/api/admin/subscription/channels", { ref: "kanal nomi" }).expect(400)).body.error).toBe("channel_ref_invalid");
    tg.status.set(`${CH1.id}:${BOT_ID}`, "administrator");
    await s.post("/api/admin/subscription/channels", { ref: "@birinchi" }).expect(201);
    expect((await s.post("/api/admin/subscription/channels", { ref: "@birinchi" }).expect(409)).body.error).toBe("channel_exists");
  });

  it("yoqish/oʻchirish, faollik, tartib va oʻchirish", async () => {
    const { tg, s } = await adminApi();
    tg.status.set(`${CH1.id}:${BOT_ID}`, "administrator");
    const id = (await s.post("/api/admin/subscription/channels", { ref: "@birinchi" }).expect(201)).body.id as string;
    expect((await s.patch("/api/admin/subscription", { enabled: true, requireWeb: true }).expect(200)).body).toEqual({ enabled: true, requireWeb: true });
    expect((await s.get("/api/admin/subscription").expect(200)).body).toMatchObject({ enabled: true, requireWeb: true });
    expect((await s.patch(`/api/admin/subscription/channels/${id}`, { active: false, position: 5 }).expect(200)).body).toMatchObject({ active: false, position: 5 });
    await s.patch(`/api/admin/subscription/channels/${id}`, { inviteLink: "http://zararli.example" }).expect(400);
    await s.del(`/api/admin/subscription/channels/${id}`).expect(200);
    expect(await db.requiredChannel.count()).toBe(0);
    await s.del(`/api/admin/subscription/channels/${id}`).expect(404);
    expect(await db.auditLog.count({ where: { action: { startsWith: "subscription." } } })).toBeGreaterThanOrEqual(4);
  });

  it("admin boʻlmagan foydalanuvchi bu yoʻllarni koʻra olmaydi", async () => {
    const tg = fakeTelegram();
    const s = await session(tg);
    await s.get("/api/admin/subscription").expect(403);
    await s.post("/api/admin/subscription/channels", { ref: "@birinchi" }).expect(403);
    await s.patch("/api/admin/subscription", { enabled: true }).expect(403);
  });
});
