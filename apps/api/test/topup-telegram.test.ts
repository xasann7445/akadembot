import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { createBot } from "../src/telegram/bot.js";
import { pdfFile } from "./fixtures.js";
import { db, resetDb, spendableUser, testEnv, WEB } from "./helpers.js";

const ADMINS = ["1001", "1002"];
const env = testEnv({
  CARD_NUMBER: "8600 1111 2222 3333",
  TELEGRAM_BOT_TOKEN: "123:TEST",
  TELEGRAM_BOT_USERNAME: "akadem_test_bot",
  ADMIN_TELEGRAM_IDS: `${ADMINS.join(",")},dev-user`,
});
beforeEach(resetDb);
afterAll(() => db.$disconnect());

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
type Person = { id: number; first_name?: string; last_name?: string };
const ali: Person = { id: 1001, first_name: "Ali", last_name: "Admin" };
const vali: Person = { id: 1002, first_name: "Vali" };
const stranger: Person = { id: 555, first_name: "Begona" };

interface Call {
  method: string;
  body: Record<string, unknown>;
}

/** Telegram API oʻrniga: soʻrovlarni yozadi, xabarlarga raqam beradi. */
function fakeTelegram() {
  const calls: Call[] = [];
  let next = 100;
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    const raw = init?.body;
    const body = raw instanceof FormData ? Object.fromEntries([...raw.entries()].map(([k, v]) => [k, typeof v === "string" ? v : "(fayl)"])) : JSON.parse(String(raw));
    calls.push({ method: String(url).split("/").pop()!, body });
    return Response.json({ ok: true, result: { message_id: next++ } });
  }) as typeof fetch;
  const bot = createBot(db, env, fetcher)!;
  const to = (chat: string | number, method?: string) => calls.filter((c) => String(c.body.chat_id) === String(chat) && (!method || c.method === method));
  return { calls, bot, to };
}

async function setup() {
  const tg = fakeTelegram();
  const agent = request.agent(createApp(db, env, { bot: tg.bot }));
  await agent.post("/api/auth/dev").set("origin", WEB).send({ as: "tolovchi" }).expect(200);
  await spendableUser((await agent.get("/api/me").expect(200)).body.id);
  const me = (await agent.get("/api/me").expect(200)).body;
  const pay = (amount: number, data: Buffer = PNG, name = "chek.png") => agent.post("/api/topups").set("origin", WEB).field("amount", String(amount)).attach("file", data, name);
  return { ...tg, agent, me, pay, userId: me.id as string };
}

const press = (action: string, id: string, from: Person = ali, chat = from.id) => ({
  update_id: 1,
  callback_query: { id: `cb-${action}`, data: `tp:${action}:${id}`, from, message: { message_id: 7, chat: { id: chat } } },
});
const text = (from: Person, value: string) => ({ update_id: 2, message: { text: value, chat: { id: from.id, type: "private" }, from } });
const alertOf = (calls: Call[]) => calls.filter((c) => c.method === "answerCallbackQuery").at(-1)!.body;

async function created(amount = 20_000) {
  const t = await setup();
  const topUp = (await t.pay(amount).expect(201)).body as { id: string };
  await vi.waitFor(() => expect(t.calls.filter((c) => c.method === "sendPhoto")).toHaveLength(3));
  return { ...t, id: topUp.id };
}

describe("toʻlovni Telegram orqali tasdiqlash", () => {
  it("yangi toʻlov har bir adminga chek va tugmalar bilan boradi", async () => {
    const t = await created(20_000);
    for (const admin of ADMINS) {
      const photo = t.to(admin, "sendPhoto")[0]!.body;
      const caption = String(photo.caption);
      expect(caption).toContain(`💰 Yangi toʻlov #${t.id}`);
      expect(caption).toContain("👤 Test tolovchi");
      expect(caption).toContain(`🆔 User ID: ${t.userId}`);
      expect(caption).toContain("💵 Summa: 20 000 soʻm");
      expect(caption).toContain("💳 Hozirgi balans: 3 000 soʻm");
      expect(caption).toMatch(/🕐 \d\d\.\d\d\.\d{4} \d\d:\d\d/);
      const markup = String(photo.reply_markup);
      expect(markup).toContain("Tasdiqlash");
      expect(markup).toContain("Bekor qilish");
      // callback_data da faqat toʻlov ID si, summa yoʻq
      for (const m of markup.matchAll(/"callback_data":"([^"]+)"/g)) expect(m[1]).toMatch(new RegExp(`^tp:(ok|no):${t.id}$`));
    }
    expect(await db.topUpMessage.count({ where: { topUpId: t.id } })).toBeGreaterThanOrEqual(2);
  });

  it("PDF chek hujjat sifatida yuboriladi", async () => {
    const t = await setup();
    await t.pay(15_000, pdfFile("chek"), "chek.pdf").expect(201);
    await vi.waitFor(() => expect(t.calls.filter((c) => c.method === "sendDocument" && ADMINS.includes(String(c.body.chat_id)))).toHaveLength(2));
  });

  it("tasdiqlash: balans bir marta oshadi, xabarlar tahrirlanadi, foydalanuvchiga xabar", async () => {
    const t = await created(20_000);
    await t.bot.handleUpdate(press("ok", t.id, ali));

    const topUp = await db.topUpRequest.findUniqueOrThrow({ where: { id: t.id } });
    expect(topUp).toMatchObject({ status: "APPROVED", reviewedBy: "Ali Admin" });
    const user = await db.user.findUniqueOrThrow({ where: { id: t.userId } });
    expect(user.realBalance).toBe(20_000);
    expect(await db.ledgerEntry.count({ where: { type: "TOPUP", userId: t.userId } })).toBe(1);

    for (const admin of ADMINS) {
      const edit = t.to(admin, "editMessageCaption").at(-1)!.body;
      expect(String(edit.caption)).toContain("✅ Tasdiqlandi — Ali Admin, ");
      expect(String(edit.caption)).toContain("💵 Summa: 20 000 soʻm");
      expect(JSON.stringify(edit.reply_markup)).toBe('{"inline_keyboard":[]}');
    }
    expect(t.to("dev-user:tolovchi", "sendMessage").at(-1)!.body.text).toBe("✅ Toʻlovingiz tasdiqlandi. Balansingizga 20 000 soʻm qoʻshildi.");
    expect((await db.notification.findFirstOrThrow({ where: { userId: t.userId, title: "Balans toʻldirildi" } })).body).toContain("20 000");
    expect(alertOf(t.calls).text).toBe("Tasdiqlandi");
  });

  it("ikki admin bir vaqtda bossa ham pul bir marta tushadi", async () => {
    const t = await created(30_000);
    await Promise.all([t.bot.handleUpdate(press("ok", t.id, ali)), t.bot.handleUpdate(press("ok", t.id, vali)), t.bot.handleUpdate(press("ok", t.id, ali))]);
    expect((await db.user.findUniqueOrThrow({ where: { id: t.userId } })).realBalance).toBe(30_000);
    expect(await db.ledgerEntry.count({ where: { type: "TOPUP", userId: t.userId } })).toBe(1);
    const answers = t.calls.filter((c) => c.method === "answerCallbackQuery").map((c) => c.body.text);
    expect(answers.filter((a) => a === "Tasdiqlandi")).toHaveLength(1);
    expect(answers.every((a) => a === "Tasdiqlandi" || a === "Bu toʻlov allaqachon koʻrib chiqilgan")).toBe(true);
    // Foydalanuvchiga xabar ham bitta
    expect(t.to("dev-user:tolovchi", "sendMessage")).toHaveLength(1);
  });

  it("allaqachon koʻrib chiqilgan toʻlovda ogohlantirish chiqadi", async () => {
    const t = await created();
    await t.bot.handleUpdate(press("ok", t.id, ali));
    await t.bot.handleUpdate(press("ok", t.id, vali));
    expect(alertOf(t.calls)).toMatchObject({ text: "Bu toʻlov allaqachon koʻrib chiqilgan", show_alert: true });
    await t.bot.handleUpdate(press("r1", t.id, vali));
    expect(alertOf(t.calls).text).toBe("Bu toʻlov allaqachon koʻrib chiqilgan");
    expect((await db.user.findUniqueOrThrow({ where: { id: t.userId } })).realBalance).toBe(20_000);
  });

  it("eskirgan tugma keyinroq bosilsa foydalanuvchiga xabar qayta ketmaydi", async () => {
    const t = await created(30_000);
    await t.bot.handleUpdate(press("ok", t.id, ali));
    await t.bot.handleUpdate(press("ok", t.id, vali));
    await t.bot.handleUpdate(press("ok", t.id, ali));
    expect(t.to("dev-user:tolovchi", "sendMessage")).toHaveLength(1);
  });

  it("bekor qilish: sabab tugmalari, tayyor sabab bazaga yoziladi", async () => {
    const t = await created();
    await t.bot.handleUpdate(press("no", t.id, ali));
    const keyboard = JSON.stringify(t.to(ali.id, "editMessageReplyMarkup").at(-1)!.body.reply_markup);
    for (const label of ["Chek notoʻgʻri", "Pul kelmadi", "Summa mos emas", "Boshqa"]) expect(keyboard).toContain(label);
    expect((await db.topUpRequest.findUniqueOrThrow({ where: { id: t.id } })).status).toBe("PENDING");

    await t.bot.handleUpdate(press("r2", t.id, ali));
    const topUp = await db.topUpRequest.findUniqueOrThrow({ where: { id: t.id } });
    expect(topUp).toMatchObject({ status: "REJECTED", adminNote: "Pul kelmadi", reviewedBy: "Ali Admin" });
    expect((await db.user.findUniqueOrThrow({ where: { id: t.userId } })).realBalance).toBe(0);
    for (const admin of ADMINS) {
      expect(String(t.to(admin, "editMessageCaption").at(-1)!.body.caption)).toContain("❌ Bekor qilindi — Ali Admin, sabab: Pul kelmadi");
    }
    expect(t.to("dev-user:tolovchi", "sendMessage").at(-1)!.body.text).toBe("❌ Toʻlovingiz rad etildi. Sabab: Pul kelmadi");
    expect((await db.notification.findFirstOrThrow({ where: { userId: t.userId, title: "Toʻlov rad etildi" } })).body).toContain("Pul kelmadi");
  });

  it("\"Boshqa\": bot sababni matn bilan soʻraydi", async () => {
    const t = await created();
    await t.bot.handleUpdate(press("r4", t.id, ali));
    expect(String(t.to(ali.id, "sendMessage").at(-1)!.body.text)).toContain("sababini matn bilan yozing");
    // Boshqa admin yozgani ta'sir qilmaydi
    await t.bot.handleUpdate(text(vali, "Kimdir yozdi"));
    expect((await db.topUpRequest.findUniqueOrThrow({ where: { id: t.id } })).status).toBe("PENDING");
    await t.bot.handleUpdate(text(ali, "Chekdagi sana boshqa kun"));
    expect(await db.topUpRequest.findUniqueOrThrow({ where: { id: t.id } })).toMatchObject({ status: "REJECTED", adminNote: "Chekdagi sana boshqa kun" });
    expect(await db.topUpPrompt.count()).toBe(0);
    expect(String(t.to("dev-user:tolovchi", "sendMessage").at(-1)!.body.text)).toContain("Sabab: Chekdagi sana boshqa kun");
  });

  it("begona foydalanuvchi tugmani bosa olmaydi", async () => {
    const t = await created();
    await t.bot.handleUpdate(press("ok", t.id, stranger));
    expect(alertOf(t.calls)).toMatchObject({ text: "Ruxsat yoʻq", show_alert: true });
    await t.bot.handleUpdate(press("r1", t.id, stranger));
    await t.bot.handleUpdate(press("r4", t.id, stranger));
    expect(await db.topUpPrompt.count()).toBe(0);
    expect((await db.topUpRequest.findUniqueOrThrow({ where: { id: t.id } })).status).toBe("PENDING");
    expect((await db.user.findUniqueOrThrow({ where: { id: t.userId } })).realBalance).toBe(0);
    // Begona sabab ham yoza olmaydi va /pending ni koʻrmaydi
    await t.bot.handleUpdate(text(stranger, "/pending"));
    expect(t.to(stranger.id, "sendMessage").at(-1)!.body.text).toBe("Ruxsat yoʻq");
    expect(t.to(stranger.id, "sendPhoto")).toHaveLength(0);
  });

  it("/pending: tasdiqlanmagan toʻlovlar tugmalar bilan", async () => {
    const t = await created();
    await t.pay(12_000).expect(201);
    await vi.waitFor(() => expect(t.calls.filter((c) => c.method === "sendPhoto")).toHaveLength(6));
    const before = t.to(ali.id, "sendPhoto").length;
    await t.bot.handleUpdate(text(ali, "/pending"));
    const sent = t.to(ali.id, "sendPhoto").slice(before);
    expect(sent).toHaveLength(2);
    expect(sent.every((c) => String(c.body.reply_markup).includes("Tasdiqlash"))).toBe(true);
    // Koʻrib chiqilgandan keyin roʻyxatdan tushadi
    await t.bot.handleUpdate(press("ok", t.id, ali));
    const again = t.calls.length;
    await t.bot.handleUpdate(text(ali, "/pending"));
    expect(t.calls.slice(again).filter((c) => c.method === "sendPhoto")).toHaveLength(1);
  });

  it("/pending boʻsh boʻlsa xabar beradi", async () => {
    const t = fakeTelegram();
    await t.bot.handleUpdate(text(ali, "/pending"));
    expect(t.to(ali.id, "sendMessage").at(-1)!.body.text).toBe("Tasdiqlanmagan toʻlov yoʻq.");
  });

  it("saytdagi admin panel ham Telegram bilan sinxron", async () => {
    const t = await created(25_000);
    // dev-user ADMIN_TELEGRAM_IDS da: sayt admin paneli
    const admin = request.agent(createApp(db, env, { bot: t.bot }));
    await admin.post("/api/auth/dev").set("origin", WEB).send({}).expect(200);
    await admin.post(`/api/admin/topups/${t.id}/approve`).set("origin", WEB).send({}).expect(200);
    await vi.waitFor(() => expect(t.to(ADMINS[0]!, "editMessageCaption")).toHaveLength(1));
    expect(String(t.to(ADMINS[1]!, "editMessageCaption")[0]!.body.caption)).toContain("✅ Tasdiqlandi — Test foydalanuvchi");
    // Telegramda keyin bosilsa, ikkinchi marta tushmaydi
    await t.bot.handleUpdate(press("ok", t.id, ali));
    expect((await db.user.findUniqueOrThrow({ where: { id: t.userId } })).realBalance).toBe(25_000);
    // Telegramda rad etilgan toʻlovni saytda tasdiqlab boʻlmaydi
    const second = (await t.pay(11_000).expect(201)).body as { id: string };
    await t.bot.handleUpdate(press("r1", second.id, ali));
    await admin.post(`/api/admin/topups/${second.id}/approve`).set("origin", WEB).send({}).expect(409);
    expect((await admin.get("/api/admin/topups?status=REJECTED").expect(200)).body.items).toHaveLength(1);
  });

  it("chek 5 MB dan katta boʻlsa, summa 1 000 dan kam boʻlsa va 4-kutilayotgan boʻlsa rad etiladi", async () => {
    const t = await setup();
    await t.pay(999).expect(400);
    await t.pay(10_000, Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)])).expect(413);
    await t.pay(10_000, Buffer.from("rasm emas"), "chek.png").expect(400);
    await t.pay(10_000, Buffer.from("RIFF1234WEBPxxxx"), "chek.webp").expect(201);
    await t.pay(10_000, PNG, "chek.jpg").expect(400);
    await t.pay(10_000).expect(201);
    await t.pay(10_000).expect(201);
    expect((await t.pay(10_000).expect(409)).body.error).toBe("too_many_pending");
  });
});
