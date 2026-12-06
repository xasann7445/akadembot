import request from "supertest";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { createBot } from "../src/telegram/bot.js";
import { pdfFile } from "./fixtures.js";
import { signInitData } from "./helpers-webapp.js";
import { db, resetDb, testEnv, WEB } from "./helpers.js";

const TOKEN = "123:TEST";
const env = testEnv({
  CARD_NUMBER: "8600 1111 2222 3333",
  TELEGRAM_BOT_TOKEN: TOKEN,
  TELEGRAM_BOT_USERNAME: "akadem_test_bot",
  ADMIN_TELEGRAM_IDS: "1001,1002",
});
// Fonda ketadigan bot ishlari (adminlarga xabar) keyingi testning bazasini buzmasin
afterEach(() => new Promise((r) => setTimeout(r, 200)));
beforeEach(resetDb);
afterAll(() => db.$disconnect());

const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 1)]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const alice = { id: 7001, first_name: "Alisa" };
const bob = { id: 7002, first_name: "Bobur" };

interface Call {
  method: string;
  body: Record<string, unknown>;
}

/** Telegram oʻrniga: getFile va fayl yuklab olish ham ishlaydi. */
function fakeTelegram(files: Record<string, Buffer> = {}, options: { sendFails?: boolean } = {}) {
  const calls: Call[] = [];
  let next = 100;
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    if (u.includes("/file/bot")) {
      const data = files[u.split("/file/bot123:TEST/")[1]!];
      return data ? new Response(new Uint8Array(data)) : new Response("yoq", { status: 404 });
    }
    const raw = init?.body;
    const body = raw instanceof FormData ? Object.fromEntries([...raw.entries()].map(([k, v]) => [k, typeof v === "string" ? v : "(fayl)"])) : JSON.parse(String(raw));
    const method = u.split("/").pop()!;
    calls.push({ method, body });
    if (method === "getFile") return Response.json({ ok: true, result: { file_path: String(body.file_id) } });
    if (options.sendFails && method === "sendMessage") return Response.json({ ok: false, error_code: 403, description: "Forbidden: bot was blocked" }, { status: 403 });
    return Response.json({ ok: true, result: { message_id: next++ } });
  }) as typeof fetch;
  const bot = createBot(db, env, fetcher)!;
  const to = (chat: number | string, method = "sendMessage") => calls.filter((c) => String(c.body.chat_id) === String(chat) && c.method === method);
  return { calls, bot, to };
}

/** Mini App orqali kirgan foydalanuvchi (Telegram akkaunti bor). */
async function member(tg: ReturnType<typeof fakeTelegram>, person = alice) {
  const app = createApp(db, env, { bot: tg.bot });
  const { token } = (await request(app).post("/api/auth/telegram/webapp").set("origin", WEB).send({ initData: signInitData(TOKEN, person) }).expect(200)).body;
  const auth = { authorization: `Bearer ${token}` };
  return {
    app,
    intent: (amount = 25_000, chat?: boolean) => request(app).post("/api/topups/intent").set("origin", WEB).set(auth).send({ amount, chat }),
    status: (id: string) => request(app).get(`/api/topups/intent/${id}`).set("origin", WEB).set(auth),
    get: (url: string) => request(app).get(url).set("origin", WEB).set(auth),
  };
}

const codeOf = (url: string) => url.split("?start=pay_")[1]!;
const startMsg = (from: typeof alice, code: string) => ({ update_id: 1, message: { text: `/start pay_${code}`, chat: { id: from.id, type: "private" }, from } });
const photo = (from: typeof alice, fileId: string, size = 1000) => ({ update_id: 2, message: { chat: { id: from.id, type: "private" }, from, photo: [{ file_id: "kichik", file_size: 10 }, { file_id: fileId, file_size: size }] } });
const document = (from: typeof alice, fileId: string, name: string, size = 1000) => ({ update_id: 3, message: { chat: { id: from.id, type: "private" }, from, document: { file_id: fileId, file_name: name, file_size: size } } });
const reply = (tg: ReturnType<typeof fakeTelegram>, chat: number) => String(tg.to(chat).at(-1)?.body.text);

describe("Chekni botga yuborish", () => {
  it("kod yaratiladi: t.me havolasi, 30 daqiqa, bazada faqat xesh", async () => {
    const tg = fakeTelegram();
    const m = await member(tg);
    const res = (await m.intent(25_000).expect(201)).body;
    expect(res.url).toMatch(/^https:\/\/t\.me\/akadem_test_bot\?start=pay_[A-Za-z0-9_-]{43}$/);
    const code = codeOf(res.url);
    const row = await db.topUpIntent.findFirstOrThrow();
    expect(row.codeHash).not.toBe(code);
    expect(row.codeHash).toMatch(/^[a-f0-9]{64}$/);
    expect(row.telegramId).toBe("7001");
    expect(row.amount).toBe(25_000);
    const minutes = (row.expiresAt.getTime() - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(29);
    expect(minutes).toBeLessThanOrEqual(30);
    // Chek kelguncha toʻlov yaratilmaydi
    expect(await db.topUpRequest.count()).toBe(0);
  });

  it("start=pay_ kodi: bot summani aytib chek soʻraydi", async () => {
    const tg = fakeTelegram();
    const m = await member(tg);
    const code = codeOf((await m.intent(25_000).expect(201)).body.url);
    await tg.bot.handleUpdate(startMsg(alice, code));
    expect(reply(tg, alice.id)).toBe("💳 25 000 soʻm toʻlov uchun chek rasmini (yoki PDF) shu yerga yuboring");
  });

  it("rasm: chek toʻlovga biriktiriladi, adminlarga ✅/❌ xabari ketadi, foydalanuvchiga tasdiq", async () => {
    const tg = fakeTelegram({ "photos/a.jpg": JPG });
    const m = await member(tg);
    const created = (await m.intent(25_000).expect(201)).body;
    await tg.bot.handleUpdate(startMsg(alice, codeOf(created.url)));
    await tg.bot.handleUpdate(photo(alice, "photos/a.jpg"));
    expect(reply(tg, alice.id)).toBe("✅ Chek qabul qilindi, tekshirilmoqda");
    // Adminlarga xabar fonda ketadi: keyingi soʻrovlar bilan poygalashmasin
    await vi.waitFor(() => expect(tg.calls.filter((c) => c.method === "sendPhoto")).toHaveLength(2));
    const topUp = await db.topUpRequest.findFirstOrThrow();
    expect(topUp).toMatchObject({ amount: 25_000, status: "PENDING", userId: (await m.get("/api/me")).body.id });
    expect(topUp.receiptPath).toBeTruthy();
    expect((await db.topUpIntent.findFirstOrThrow()).topUpId).toBe(topUp.id);
    // Mavjud admin oqimi: har bir adminga rasm va tugmalar
    for (const admin of [1001, 1002]) {
      const sent = tg.to(admin, "sendPhoto")[0]!.body;
      expect(String(sent.caption)).toContain("💵 Summa: 25 000 soʻm");
      expect(String(sent.reply_markup)).toContain(`tp:ok:${topUp.id}`);
    }
  });

  it("PDF hujjat ham qabul qilinadi (adminga hujjat sifatida)", async () => {
    const tg = fakeTelegram({ "docs/chek.pdf": pdfFile("chek") });
    const m = await member(tg);
    await m.intent(15_000).expect(201);
    await tg.bot.handleUpdate(document(alice, "docs/chek.pdf", "chek.pdf"));
    expect(reply(tg, alice.id)).toContain("✅ Chek qabul qilindi");
    await vi.waitFor(() => expect(tg.calls.filter((c) => c.method === "sendDocument")).toHaveLength(2));
    expect((await db.topUpRequest.findFirstOrThrow()).amount).toBe(15_000);
  });

  it("PNG hujjat ham, notoʻgʻri turdagi fayl esa rad etiladi va kod saqlanib qoladi", async () => {
    const tg = fakeTelegram({ "docs/x.exe": Buffer.from("MZ......"), "p/y.png": PNG });
    const m = await member(tg);
    await m.intent(10_000).expect(201);
    await tg.bot.handleUpdate(document(alice, "docs/x.exe", "x.exe"));
    expect(reply(tg, alice.id)).toBe("Faqat rasm (JPG, PNG, WEBP) yoki PDF yuboring.");
    expect(await db.topUpRequest.count()).toBe(0);
    expect((await db.topUpIntent.findFirstOrThrow()).usedAt).toBeNull();
    await tg.bot.handleUpdate(document(alice, "p/y.png", "y.png"));
    expect(await db.topUpRequest.count()).toBe(1);
  });

  it("5 MB dan katta fayl rad etiladi, kod saqlanadi", async () => {
    const tg = fakeTelegram();
    const m = await member(tg);
    await m.intent().expect(201);
    await tg.bot.handleUpdate(photo(alice, "p/big.jpg", 6 * 1024 * 1024));
    expect(reply(tg, alice.id)).toContain("5 MB");
    expect((await db.topUpIntent.findFirstOrThrow()).usedAt).toBeNull();
  });

  it("kod bir marta ishlaydi: ikkinchi chek toʻlov yaratmaydi", async () => {
    const tg = fakeTelegram({ "p/a.jpg": JPG });
    const m = await member(tg);
    const code = codeOf((await m.intent().expect(201)).body.url);
    await tg.bot.handleUpdate(photo(alice, "p/a.jpg"));
    await tg.bot.handleUpdate(photo(alice, "p/a.jpg"));
    expect(await db.topUpRequest.count()).toBe(1);
    expect(reply(tg, alice.id)).toContain("Avval saytda");
    // Ishlatilgan kod bilan qayta /start
    await tg.bot.handleUpdate(startMsg(alice, code));
    expect(reply(tg, alice.id)).toContain("eskirgan yoki allaqachon ishlatilgan");
  });

  it("eskirgan kod: chek qabul qilinmaydi", async () => {
    const tg = fakeTelegram({ "p/a.jpg": JPG });
    const m = await member(tg);
    const code = codeOf((await m.intent().expect(201)).body.url);
    await db.topUpIntent.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    await tg.bot.handleUpdate(startMsg(alice, code));
    expect(reply(tg, alice.id)).toContain("eskirgan");
    await tg.bot.handleUpdate(photo(alice, "p/a.jpg"));
    expect(reply(tg, alice.id)).toContain("Avval saytda");
    expect(await db.topUpRequest.count()).toBe(0);
    expect((await m.status((await db.topUpIntent.findFirstOrThrow()).id)).body.status).toBe("expired");
  });

  it("boshqa foydalanuvchining kodi ishlamaydi, uning cheki ham biriktirilmaydi", async () => {
    const tg = fakeTelegram({ "p/a.jpg": JPG });
    const m = await member(tg, alice);
    const code = codeOf((await m.intent().expect(201)).body.url);
    await tg.bot.handleUpdate(startMsg(bob, code));
    expect(reply(tg, bob.id)).toContain("eskirgan yoki allaqachon ishlatilgan");
    // Bobning cheki Alisaning kodiga ulanmaydi
    await tg.bot.handleUpdate(photo(bob, "p/a.jpg"));
    expect(reply(tg, bob.id)).toContain("Avval saytda");
    expect(await db.topUpRequest.count()).toBe(0);
    expect((await db.topUpIntent.findFirstOrThrow()).usedAt).toBeNull();
  });

  it("notoʻgʻri kod shakli va tasodifiy kod rad etiladi", async () => {
    const tg = fakeTelegram();
    for (const code of ["abc", "x".repeat(43), "x".repeat(60)]) {
      await tg.bot.handleUpdate(startMsg(alice, code));
      expect(reply(tg, alice.id)).toContain("eskirgan");
    }
  });

  it("sayt holatni kuzatadi: awaiting → reviewing → approved", async () => {
    const tg = fakeTelegram({ "p/a.jpg": JPG });
    const m = await member(tg);
    const { id } = (await m.intent(25_000).expect(201)).body;
    expect((await m.status(id).expect(200)).body).toMatchObject({ status: "awaiting", amount: 25_000 });
    await tg.bot.handleUpdate(photo(alice, "p/a.jpg"));
    expect((await m.status(id)).body.status).toBe("reviewing");
    const topUp = await db.topUpRequest.findFirstOrThrow();
    await vi.waitFor(() => expect(tg.calls.some((c) => c.method === "sendPhoto")).toBe(true));
    await tg.bot.handleUpdate({ update_id: 5, callback_query: { id: "c", data: `tp:ok:${topUp.id}`, from: { id: 1001, first_name: "Admin" }, message: { message_id: 1, chat: { id: 1001 } } } });
    expect((await m.status(id)).body.status).toBe("approved");
    expect((await m.get("/api/me")).body.realBalance).toBe(25_000);
  });

  it("boshqa foydalanuvchi holatni koʻra olmaydi", async () => {
    const tg = fakeTelegram();
    const a = await member(tg, alice);
    const b = await member(tg, bob);
    const { id } = (await a.intent().expect(201)).body;
    await b.status(id).expect(404);
  });

  it("Telegram ulanmagan foydalanuvchiga kod berilmaydi", async () => {
    const tg = fakeTelegram();
    const app = createApp(db, env, { bot: tg.bot });
    const agent = request.agent(app);
    await agent.post("/api/auth/dev").set("origin", WEB).send({ as: "google-user" }).expect(200);
    await db.authAccount.deleteMany({ where: { provider: "TELEGRAM" } });
    await agent.post("/api/topups/intent").set("origin", WEB).send({ amount: 10_000 }).expect(409);
  });

  it("Mini App: chat=true boʻlsa bot chatga soʻrov yuboradi", async () => {
    const tg = fakeTelegram();
    const m = await member(tg);
    const res = (await m.intent(30_000, true).expect(201)).body;
    expect(res.sent).toBe(true);
    expect(String(tg.to(alice.id).at(-1)!.body.text)).toBe("💳 30 000 soʻm toʻlov uchun chek rasmini (yoki PDF) shu yerga yuboring");
  });

  it("Mini App: bot yozolmasa (/start bosilmagan) kod oʻchiriladi va xato qaytadi", async () => {
    const tg = fakeTelegram({}, { sendFails: true });
    const m = await member(tg);
    const res = await m.intent(30_000, true).expect(409);
    expect(res.body.error).toBe("telegram_not_started");
    expect(await db.topUpIntent.count()).toBe(0);
  });

  it("summa chegaradan tashqarida yoki kutilayotgan juda koʻp boʻlsa rad etiladi", async () => {
    const tg = fakeTelegram();
    const m = await member(tg);
    await m.intent(500).expect(400);
    for (let i = 0; i < 3; i++) await m.intent(10_000).expect(201);
    expect((await m.intent(10_000).expect(409)).body.error).toBe("too_many_pending");
  });
});
