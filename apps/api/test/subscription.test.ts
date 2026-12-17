import request from "supertest";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { createBot } from "../src/telegram/bot.js";
import { signInitData } from "./helpers-webapp.js";
import { db, resetDb, testEnv, WEB } from "./helpers.js";

const TOKEN = "123:TEST";
const env = testEnv({ TELEGRAM_BOT_TOKEN: TOKEN, TELEGRAM_BOT_USERNAME: "akadem_test_bot", ADMIN_TELEGRAM_IDS: "1001", WEB_URL: "http://localhost:3000" });
beforeEach(resetDb);
afterEach(() => vi.useRealTimers());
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
function fakeTelegram(botEnv = env) {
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
  const bot = createBot(db, botEnv, fetcher)!;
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
const changed = (chatId: number, userId: number, status: string) => ({ update_id: 3, chat_member: { chat: { id: chatId }, new_chat_member: { status, user: { id: userId } } } });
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

  it("obuna yoʻq: 403 NOT_SUBSCRIBED va kanallar", async () => {
    const tg = fakeTelegram();
    await configure([{ chat: CH1 }]);
    const s = await session(tg);
    const res = await s.jobs().expect(403);
    expect(res.body.code).toBe("NOT_SUBSCRIBED");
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

  it("natija 45 soniya keshlanadi, generatsiya va toʻlov oldidan esa qayta tekshiriladi", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const tg = fakeTelegram();
    await configure([{ chat: CH1 }]);
    const key = `${CH1.id}:${alice.id}`;
    tg.status.set(key, "member");
    const s = await session(tg);
    await s.get("/api/me").expect(200);
    await s.get("/api/dashboard").expect(200);
    await s.get("/api/ledger").expect(200);
    expect(tg.asked()).toHaveLength(1);
    // Generatsiya: keshsiz
    await s.jobs().expect(400);
    expect(tg.asked()).toHaveLength(2);
    // Toʻlov: keshsiz. Chiqib ketgan foydalanuvchi kesh tufayli oʻtib ketmaydi.
    tg.status.set(key, "left");
    await s.post("/api/topups/sms", { amount: 10000 }).expect(403);
    expect(tg.asked()).toHaveLength(3);
    // Muddati oʻtgach oddiy soʻrov ham qayta tekshiradi
    tg.status.set(key, "member");
    await s.get("/api/me").expect(403);
    vi.setSystemTime(Date.now() + 46_000);
    await s.get("/api/me").expect(200);
    expect(tg.asked()).toHaveLength(4);
  });

  it("parallel soʻrovlar bitta getChatMember bilan oʻtadi", async () => {
    const tg = fakeTelegram();
    await configure([{ chat: CH1 }]);
    tg.status.set(`${CH1.id}:${alice.id}`, "member");
    const s = await session(tg);
    await Promise.all(Array.from({ length: 6 }, () => tg.bot.subscriptions.missing(String(alice.id))));
    expect(tg.asked()).toHaveLength(1);
    await s.get("/api/me").expect(200);
    expect(tg.asked()).toHaveLength(1);
  });

  it("markaziy tekshiruv: har bir autentifikatsiyalangan yoʻl yopiq", async () => {
    const tg = fakeTelegram();
    await configure([{ chat: CH1 }]);
    const s = await session(tg);
    const get = ["/api/me", "/api/dashboard", "/api/jobs", "/api/jobs/x", "/api/jobs/x/events", "/api/files/x", "/api/ledger", "/api/topups", "/api/topup/info", "/api/pricing", "/api/templates", "/api/notifications", "/api/referral", "/api/support", "/api/chat/threads", "/api/drafts/essay", "/api/admin/stats", "/api/authx"];
    for (const url of get) expect((await s.get(url)).body.code, url).toBe("NOT_SUBSCRIBED");
    for (const url of ["/api/uploads/source", "/api/ai/suggest-topic", "/api/chat/threads", "/api/promo/redeem", "/api/support", "/api/jobs/x/telegram", "/api/topups/sms"]) expect((await s.post(url)).body.code, url).toBe("NOT_SUBSCRIBED");
    expect((await s.patch("/api/me", { theme: "DARK" })).body.code).toBe("NOT_SUBSCRIBED");
    expect((await s.del("/api/jobs/x")).body.code).toBe("NOT_SUBSCRIBED");
  });

  it("health, auth va obuna holati ochiq; SMS webhook tekshiruvga tushmaydi", async () => {
    const tg = fakeTelegram();
    await configure([{ chat: CH1 }]);
    const s = await session(tg);
    await s.get("/api/health").expect(200);
    await s.get("/api/auth/config").expect(200);
    await s.get("/api/subscription").expect(200);
    await s.post("/api/subscription/check").expect(200);
    expect((await s.post("/api/payments/sms-webhook")).body.code).toBeUndefined();
    await s.post("/api/auth/logout").expect(200);
  });

  it("kirmagan soʻrov avvalgidek 401", async () => {
    const tg = fakeTelegram();
    await configure([{ chat: CH1 }]);
    await request(createApp(db, env, { bot: tg.bot })).get("/api/me").expect(401);
    expect(tg.asked()).toHaveLength(0);
  });

  it("obuna boʻlgach ochiladi, chiqib ketsa chat_member bilan darhol yana toʻsiladi", async () => {
    const tg = fakeTelegram();
    await configure([{ chat: CH1 }]);
    const key = `${CH1.id}:${alice.id}`;
    const s = await session(tg);
    await s.get("/api/me").expect(403);
    tg.status.set(key, "member");
    await s.post("/api/subscription/check").expect(200);
    await s.get("/api/me").expect(200);

    tg.status.set(key, "left");
    // Kesh hali "bor" deydi
    await s.get("/api/me").expect(200);
    // Boshqa odam yoki boshqa chat haqidagi yangilanish bu keshga tegmaydi
    await tg.bot.handleUpdate(changed(CH1.id, 7777, "left"));
    await tg.bot.handleUpdate(changed(CH2.id, alice.id, "left"));
    await s.get("/api/me").expect(200);
    await tg.bot.handleUpdate(changed(CH1.id, alice.id, "left"));
    await s.get("/api/me").expect(403);
    // Qayta qoʻshilsa, "Tekshirish" siz ham ochiladi
    tg.status.set(key, "member");
    await tg.bot.handleUpdate(changed(CH1.id, alice.id, "member"));
    await s.get("/api/me").expect(200);
  });

  it("toʻsilish roʻyxatdan oʻtish, bepul ish va balansga taʼsir qilmaydi", async () => {
    const tg = fakeTelegram();
    await configure([{ chat: CH1 }]);
    const s = await session(tg);
    await s.jobs().expect(403);
    const account = await db.authAccount.findFirstOrThrow({ where: { providerUserId: String(alice.id) }, include: { user: true } });
    expect(account.user).toMatchObject({ realBalance: 0, bonusBalance: 0, freeUsed: false });
    expect(await db.ledgerEntry.count()).toBe(0);
    tg.status.set(`${CH1.id}:${alice.id}`, "member");
    await s.post("/api/subscription/check").expect(200);
    expect((await s.get("/api/me").expect(200)).body).toMatchObject({ freeJobAvailable: true, realBalance: 0, bonusBalance: 0 });
  });

  it("admin (ADMIN_TELEGRAM_IDS) tekshiruvdan ozod", async () => {
    const tg = fakeTelegram();
    await configure([{ chat: CH1 }]);
    const s = await session(tg, admin);
    await s.jobs().expect(400);
    expect(tg.asked()).toHaveLength(0);
  });

  it("bot kanalda admin emas / Telegram xatosi: fail-open, adminga soatiga koʻpi bilan bitta xabar", async () => {
    const tg = fakeTelegram();
    await configure([{ chat: CH1 }]);
    const key = `${CH1.id}:${alice.id}`;
    tg.status.set(key, "error");
    const s = await session(tg);
    const alerts = () => tg.calls.filter((c) => c.method === "sendMessage" && String(c.body.chat_id) === "1001" && String(c.body.text).includes("Majburiy kanal tekshiruvi ishlamayapti"));
    await s.jobs().expect(400);
    await s.jobs().expect(400);
    await s.get("/api/me").expect(200);
    expect(alerts()).toHaveLength(1);
    expect(String(alerts()[0]!.body.text)).toContain("Majburiy kanal tekshiruvi ishlamayapti: Forbidden: bot is not a member of the channel chat");
    expect(String(alerts()[0]!.body.text)).toContain("@birinchi");
    expect((await db.requiredChannel.findFirstOrThrow()).alertedAt).not.toBeNull();
    // Tuzalgach admin paneldagi belgi oʻchadi, lekin bir soat ichida qayta buzilsa yana yozilmaydi
    tg.status.set(key, "member");
    await s.jobs().expect(400);
    expect((await db.requiredChannel.findFirstOrThrow()).alertedAt).toBeNull();
    tg.status.set(key, "error");
    await s.jobs().expect(400);
    expect(alerts()).toHaveLength(1);
    // Bir soatdan keyin: yana bitta
    await db.requiredChannel.updateMany({ data: { lastAlertAt: new Date(Date.now() - 61 * 60_000) } });
    await s.jobs().expect(400);
    expect(alerts()).toHaveLength(2);
  });

  it("xato natijasi ham keshlanadi: har soʻrov Telegramga urilmaydi", async () => {
    const tg = fakeTelegram();
    await configure([{ chat: CH1 }]);
    tg.status.set(`${CH1.id}:${alice.id}`, "error");
    const s = await session(tg);
    await s.get("/api/me").expect(200);
    await s.get("/api/me").expect(200);
    expect(tg.asked()).toHaveLength(1);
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

describe("bot: majburiy obuna", () => {
  const httpsEnv = { ...env, WEB_URL: "https://akadem.test" };
  const telegram = () => fakeTelegram(httpsEnv);
  type Fake = ReturnType<typeof fakeTelegram>;
  const sent = (tg: Fake) => tg.calls.filter((c) => c.method === "sendMessage");
  const blocks = (tg: Fake) => sent(tg).filter((c) => c.body.text === "📢 Botdan foydalanish uchun quyidagi kanallarga obuna boʻling");

  it("/start: ilova tugmasi yoʻq, faqat kanal va 'Obunani tekshirish' tugmalari", async () => {
    const tg = telegram();
    await configure([{ chat: CH1 }]);
    await tg.bot.handleUpdate(update(alice, "/start"));
    expect(sent(tg)).toHaveLength(1);
    expect(sent(tg)[0]!.body.reply_markup).toEqual({
      inline_keyboard: [[{ text: "📢 Kanalga oʻtish", url: "https://t.me/birinchi" }], [{ text: "✅ Obunani tekshirish", callback_data: "sub:check" }]],
    });
    expect(JSON.stringify(tg.calls)).not.toContain("web_app");
    // Chat pastidagi Mini App tugmasi ham yashiriladi
    expect(tg.calls.find((c) => c.method === "setChatMenuButton")?.body).toEqual({ chat_id: alice.id, menu_button: { type: "commands" } });
  });

  it("obunasiz /start ref_… da ham taklif qilgan odam saqlanadi", async () => {
    const tg = telegram();
    await configure([{ chat: CH1 }]);
    const referrer = await db.user.create({ data: { name: "Taklifchi" } });
    await tg.bot.handleUpdate(update(alice, `/start ref_${referrer.id}`));
    expect(blocks(tg)).toHaveLength(1);
    expect((await db.botUser.findUniqueOrThrow({ where: { telegramId: String(alice.id) } })).referrerId).toBe(referrer.id);
  });

  const referalButton = { inline_keyboard: [[{ text: "👥 Referal sahifasini ochish", web_app: { url: "https://akadem.test/referal" } }]] };

  it("/start referal (obuna bor): qisqa xabar va web_app /referal tugmasi", async () => {
    const tg = telegram();
    await configure([{ chat: CH1 }]);
    tg.status.set(`${CH1.id}:${alice.id}`, "member");
    await tg.bot.handleUpdate(update(alice, "/start referal"));
    expect(sent(tg)).toHaveLength(1);
    expect(sent(tg)[0]!.body).toMatchObject({ chat_id: alice.id, reply_markup: referalButton });
    expect(String(sent(tg)[0]!.body.text)).toContain("taklif");
    await tg.bot.handleUpdate(update(alice, "/START REFERAL"));
    expect(sent(tg)).toHaveLength(2);
  });

  it("/start nomaʼlum qiymat: odatdagi salomlashuv, /start ref_… mantigʻi oʻzgarmagan", async () => {
    const tg = telegram();
    await configure([{ chat: CH1 }]);
    tg.status.set(`${CH1.id}:${alice.id}`, "member");
    const referrer = await db.user.create({ data: { name: "Taklifchi" } });
    await tg.bot.handleUpdate(update(alice, `/start ref_${referrer.id}`));
    expect(String(sent(tg).at(-1)!.body.text)).toContain("Assalomu alaykum");
    await tg.bot.handleUpdate(update(alice, "/start nimadir"));
    expect(String(sent(tg).at(-1)!.body.text)).toContain("Assalomu alaykum");
    expect((await db.botUser.findUniqueOrThrow({ where: { telegramId: String(alice.id) } })).referrerId).toBe(referrer.id);
  });

  it("obunasiz /start referal: obuna ekrani, parametr tugmada saqlanadi; obunadan keyin referal tugmasi keladi", async () => {
    const tg = telegram();
    await configure([{ chat: CH1 }]);
    await tg.bot.handleUpdate(update(alice, "/start referal"));
    expect(blocks(tg)).toHaveLength(1);
    expect(sent(tg)[0]!.body.reply_markup).toEqual({
      inline_keyboard: [[{ text: "📢 Kanalga oʻtish", url: "https://t.me/birinchi" }], [{ text: "✅ Obunani tekshirish", callback_data: "sub:check:referal" }]],
    });
    expect(JSON.stringify(tg.calls)).not.toContain("web_app");
    // Hali obuna boʻlmadi: parametr tugmada qoladi
    await tg.bot.handleUpdate(press(alice, "sub:check:referal"));
    expect(JSON.stringify(tg.calls.find((c) => c.method === "editMessageReplyMarkup")!.body.reply_markup)).toContain("sub:check:referal");
    // Obuna boʻldi: "Rahmat" va undan keyin referal sahifasi tugmasi
    tg.status.set(`${CH1.id}:${alice.id}`, "member");
    await tg.bot.handleUpdate(press(alice, "sub:check:referal"));
    expect(String(sent(tg).at(-2)!.body.text)).toContain("✅ Rahmat!");
    expect(sent(tg).at(-1)!.body).toMatchObject({ chat_id: alice.id, reply_markup: referalButton });
  });

  it("obunasiz oddiy /start: 'sub:check' oʻzgarmaydi va obunadan keyin referal tugmasi yuborilmaydi", async () => {
    const tg = telegram();
    await configure([{ chat: CH1 }]);
    await tg.bot.handleUpdate(update(alice, "/start nimadir"));
    expect(JSON.stringify(sent(tg)[0]!.body.reply_markup)).toContain('"sub:check"');
    tg.status.set(`${CH1.id}:${alice.id}`, "member");
    await tg.bot.handleUpdate(press(alice, "sub:check"));
    expect(JSON.stringify(sent(tg).at(-1)!.body.reply_markup)).not.toContain("/referal");
  });

  it("obuna bor: /start odatdagidek ilova tugmasi bilan", async () => {
    const tg = telegram();
    await configure([{ chat: CH1 }]);
    tg.status.set(`${CH1.id}:${alice.id}`, "member");
    await tg.bot.handleUpdate(update(alice, "/start"));
    expect(blocks(tg)).toHaveLength(0);
    expect(JSON.stringify(sent(tg).at(-1)!.body.reply_markup)).toContain("web_app");
  });

  it("bir nechta kanal: faqat obuna boʻlinmaganlari koʻrsatiladi", async () => {
    const tg = telegram();
    await configure([{ chat: CH1 }, { chat: CH2 }]);
    await tg.bot.handleUpdate(update(alice, "salom"));
    expect(JSON.stringify(blocks(tg)[0]!.body.reply_markup)).toContain("📢 Kanalga oʻtish: Birinchi kanal");
    tg.status.set(`${CH1.id}:${alice.id}`, "member");
    await tg.bot.handleUpdate(changed(CH1.id, alice.id, "member"));
    await tg.bot.handleUpdate(update(alice, "salom"));
    expect(blocks(tg)[1]!.body.reply_markup).toEqual({
      inline_keyboard: [[{ text: "📢 Kanalga oʻtish", url: "https://t.me/+PRIVATE" }], [{ text: "✅ Obunani tekshirish", callback_data: "sub:check" }]],
    });
  });

  it("xabar, buyruq, rasm va begona tugma ham toʻxtatiladi", async () => {
    const tg = telegram();
    await configure([{ chat: CH1 }]);
    await tg.bot.handleUpdate(update(alice, "salom"));
    await tg.bot.handleUpdate(update(alice, "/pending"));
    await tg.bot.handleUpdate(update(alice, "/help"));
    await tg.bot.handleUpdate({ update_id: 3, message: { chat: { id: alice.id, type: "private" }, from: alice, photo: [{ file_id: "x" }] } });
    await tg.bot.handleUpdate(press(alice, "foo:bar"));
    expect(blocks(tg)).toHaveLength(5);
    expect(sent(tg)).toHaveLength(5);
  });

  it("kirishni tasdiqlash (auth) va toʻlov tugmalari mustasno", async () => {
    const tg = telegram();
    await configure([{ chat: CH1 }]);
    await tg.bot.handleUpdate(update(alice, "/start login_notogri"));
    await tg.bot.handleUpdate(press(alice, "lt:ok:abcdefghijklmnopqrstu"));
    await tg.bot.handleUpdate(press(alice, "tp:ok:abcdefghijklmnopqrstu"));
    expect(blocks(tg)).toHaveLength(0);
    expect(tg.asked()).toHaveLength(0);
  });

  it("'Tekshirish': obuna bor → 'Rahmat!' va 'Saytga kirish' (web_app) tugmasi", async () => {
    const tg = telegram();
    await configure([{ chat: CH1 }]);
    await tg.bot.handleUpdate(update(alice, "salom"));
    tg.status.set(`${CH1.id}:${alice.id}`, "member");
    // Keshda hali "obunasiz" turibdi: tugma keshni chetlab oʻtadi
    await tg.bot.handleUpdate(press(alice, "sub:check"));
    expect(tg.calls.some((c) => c.method === "deleteMessage" && c.body.message_id === 55)).toBe(true);
    const last = sent(tg).at(-1)!.body;
    expect(String(last.text)).toContain("✅ Rahmat!");
    expect((last.reply_markup as { inline_keyboard: unknown[][] }).inline_keyboard[0]).toEqual([{ text: "Saytga kirish", web_app: { url: "https://akadem.test" } }]);
    expect(tg.calls.filter((c) => c.method === "setChatMenuButton").at(-1)?.body).toEqual({ chat_id: alice.id, menu_button: { type: "default" } });
  });

  it("'Tekshirish': obuna yoʻq → 'Hali obuna boʻlmadingiz', tugmalar qoladi (faqat qolgan kanallar)", async () => {
    const tg = telegram();
    await configure([{ chat: CH1 }, { chat: CH2 }]);
    tg.status.set(`${CH1.id}:${alice.id}`, "member");
    await tg.bot.handleUpdate(press(alice, "sub:check"));
    expect(tg.calls.filter((c) => c.method === "answerCallbackQuery").at(-1)!.body).toMatchObject({ text: "Hali obuna boʻlmadingiz" });
    expect(tg.calls.some((c) => c.method === "deleteMessage")).toBe(false);
    expect(sent(tg)).toHaveLength(0);
    expect(tg.calls.find((c) => c.method === "editMessageReplyMarkup")!.body.reply_markup).toEqual({
      inline_keyboard: [[{ text: "📢 Kanalga oʻtish", url: "https://t.me/+PRIVATE" }], [{ text: "✅ Obunani tekshirish", callback_data: "sub:check" }]],
    });
  });

  it("chiqib ketdi: kesh bekor boʻladi, keyingi xabarda yana toʻsiladi va menyu tugmasi yashiriladi", async () => {
    const tg = telegram();
    await configure([{ chat: CH1 }]);
    const key = `${CH1.id}:${alice.id}`;
    tg.status.set(key, "member");
    await tg.bot.handleUpdate(update(alice, "salom"));
    expect(blocks(tg)).toHaveLength(0);
    tg.status.set(key, "kicked");
    await tg.bot.handleUpdate(changed(CH1.id, alice.id, "kicked"));
    expect(tg.calls.filter((c) => c.method === "setChatMenuButton").at(-1)?.body).toEqual({ chat_id: alice.id, menu_button: { type: "commands" } });
    await tg.bot.handleUpdate(update(alice, "salom"));
    expect(blocks(tg)).toHaveLength(1);
  });

  it("admin mustasno: /start, buyruq va tugmalar tekshiruvsiz", async () => {
    const tg = telegram();
    await configure([{ chat: CH1 }]);
    await tg.bot.handleUpdate(update(admin, "/start"));
    await tg.bot.handleUpdate(update(admin, "/pending"));
    await tg.bot.handleUpdate(press(admin, "tp:ok:abcdefghijklmnopqrstu"));
    expect(blocks(tg)).toHaveLength(0);
    expect(tg.asked()).toHaveLength(0);
  });

  it("Telegram xatosi: bot foydalanuvchini toʻsmaydi", async () => {
    const tg = telegram();
    await configure([{ chat: CH1 }]);
    tg.status.set(`${CH1.id}:${alice.id}`, "error");
    await tg.bot.handleUpdate(update(alice, "salom"));
    expect(blocks(tg)).toHaveLength(0);
  });

  it("funksiya oʻchiq yoki kanal yoʻq: bot ham tekshirmaydi", async () => {
    const tg = telegram();
    await tg.bot.handleUpdate(update(alice, "salom"));
    await configure([], true);
    await tg.bot.handleUpdate(update(alice, "salom"));
    expect(tg.calls.some((c) => c.method === "getChatMember")).toBe(false);
    expect(blocks(tg)).toHaveLength(0);
  });

  it("polling chat_member yangilanishlarini soʻraydi", async () => {
    const bodies: { allowed_updates?: string[] }[] = [];
    let stop: (() => void) | null = null;
    const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
      if (String(url).endsWith("/getUpdates")) {
        bodies.push(JSON.parse(String(init?.body)));
        stop?.();
      }
      return Response.json({ ok: true, result: [] });
    }) as typeof fetch;
    const handle = createBot(db, env, fetcher)!.startPolling();
    stop = handle;
    await handle.done;
    expect(bodies[0]!.allowed_updates).toEqual(["message", "callback_query", "chat_member"]);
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

  it("birinchi kanal qoʻshilganda funksiya oʻzi yoqiladi; admin oʻchirgan boʻlsa oʻchiq qoladi", async () => {
    const { tg, s } = await adminApi();
    tg.status.set(`${CH1.id}:${BOT_ID}`, "administrator");
    tg.status.set(`${CH2.id}:${BOT_ID}`, "administrator");
    expect((await s.get("/api/admin/subscription").expect(200)).body.enabled).toBe(false);
    await s.post("/api/admin/subscription/channels", { ref: "@birinchi" }).expect(201);
    expect((await s.get("/api/admin/subscription").expect(200)).body.enabled).toBe(true);
    await s.patch("/api/admin/subscription", { enabled: false }).expect(200);
    await s.post("/api/admin/subscription/channels", { ref: String(CH2.id) }).expect(201);
    expect((await s.get("/api/admin/subscription").expect(200)).body.enabled).toBe(false);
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
