import { formatSom } from "@akadembot/shared";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createSmsTopUp, expireStale, processSms, normalizeSms, SMS_TTL_MS } from "../src/billing/sms-payments.js";
import { createBot } from "../src/telegram/bot.js";
import { client, db, resetDb, testEnv, user, WEB } from "./helpers.js";

const SECRET = "s".repeat(40);
const env = testEnv({ TELEGRAM_BOT_TOKEN: "123:TEST", TELEGRAM_BOT_USERNAME: "akadem_test_bot", ADMIN_TELEGRAM_IDS: "900,dev-user", CARD_NUMBER: "8600 1111 2222 3333", SMS_WEBHOOK_SECRET: SECRET });
beforeEach(resetDb);
afterAll(() => db.$disconnect());

function fakeTelegram() {
  const calls: { method: string; body: Record<string, unknown> }[] = [];
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    const method = String(url).split("/").pop()!;
    const body = init?.body instanceof FormData ? Object.fromEntries(init.body.entries()) : JSON.parse(String(init?.body ?? "{}"));
    calls.push({ method, body });
    return Response.json({ ok: true, result: { message_id: calls.length } });
  }) as typeof fetch;
  return { calls, bot: createBot(db, env, fetcher)! };
}
const texts = (calls: { method: string; body: Record<string, unknown> }[], chat?: string) =>
  calls.filter((c) => c.method === "sendMessage" && (!chat || String(c.body.chat_id) === chat)).map((c) => String(c.body.text));

const income = (amount: string, extra = "Karta *1234. Balans: 1 000 000 UZS") => `Popolnenie: +${amount} UZS. ${extra}`;

async function setup() {
  const tg = fakeTelegram();
  const me = await client(env, "tolovchi", { bot: tg.bot });
  // Dev kirish Telegram hisobini oʻzi ochadi: botga yozish manzilini 555 qilamiz.
  const linked = await db.authAccount.updateMany({ where: { userId: me.id, provider: "TELEGRAM" }, data: { providerUserId: "555" } });
  if (!linked.count) await db.authAccount.create({ data: { userId: me.id, provider: "TELEGRAM", providerUserId: "555" } });
  await db.user.update({ where: { id: me.id }, data: { bonusBalance: 0 } });
  const hook = (body: unknown, auth: string | null = `Bearer ${SECRET}`) => {
    const req = request(me.app).post("/api/payments/sms-webhook");
    if (auth) req.set("authorization", auth);
    return typeof body === "string" ? req.set("content-type", "text/plain").send(body) : req.send(body as object);
  };
  const order = async (amount = 15_000) => (await me.post("/api/topups/sms").send({ amount }).expect(201)).body as { id: string; uniqueAmount: number; expiresAt: string };
  return { tg, me, hook, order };
}

describe("noyob summa", () => {
  it("birinchi foydalanuvchi aynan tarif narxini oladi, 20 daqiqa muddat, botda aniq koʻrsatma", async () => {
    const { tg, order } = await setup();
    const t = await order(15_000);
    expect(t.uniqueAmount).toBe(15_000);
    expect(Date.parse(t.expiresAt) - Date.now()).toBeGreaterThan(SMS_TTL_MS - 5000);
    await new Promise((r) => setTimeout(r, 50));
    const msg = texts(tg.calls, "555").at(-1)!;
    expect(msg).toContain(`Aynan ${formatSom(15_000)} soʻm tashlang, bir soʻm ham kam yoki koʻp emas. 20 daqiqa ichida.`);
    expect(msg).not.toContain("band");
  });

  it("bir xil summani qayta soʻrasa oʻz ochiq toʻlovi qaytadi", async () => {
    const { order } = await setup();
    const a = await order(15_000);
    const b = await order(15_000);
    expect(b.id).toBe(a.id);
    expect(await db.topUpRequest.count()).toBe(1);
  });

  it("band boʻlsa +100, +200 ...; 20 qadamdan keyin amount_busy; tasdiqlansa/muddat oʻtsa boʻshaydi", async () => {
    const buyer = await db.user.create({ data: { name: "Oluvchi" } });
    const other = await db.user.create({ data: { name: "Yana" } });
    const soon = new Date(Date.now() + 60_000);
    const first = await db.user.create({ data: { name: "Birinchi" } });
    await createSmsTopUp(db, first.id, 5_000);
    expect((await createSmsTopUp(db, buyer.id, 5_000)).uniqueAmount).toBe(5_100);
    expect((await createSmsTopUp(db, other.id, 5_000)).uniqueAmount).toBe(5_200);
    // 5 000 ... 7 000 (21 ta) band
    const filler = await db.user.create({ data: { name: "To'ldiruvchi" } });
    await db.topUpRequest.createMany({ data: Array.from({ length: 18 }, (_, i) => ({ userId: filler.id, amount: 5_000, uniqueAmount: 5_300 + i * 100, expiresAt: soon })) });
    const last = await db.user.create({ data: { name: "Oxirgi" } });
    await expect(createSmsTopUp(db, last.id, 5_000)).rejects.toMatchObject({ code: "amount_busy" });
    // Birinchining toʻlovi tasdiqlansa summa boʻshaydi
    const firstRow = await db.topUpRequest.findFirstOrThrow({ where: { userId: first.id } });
    await db.topUpRequest.update({ where: { id: firstRow.id }, data: { status: "APPROVED" } });
    expect((await createSmsTopUp(db, last.id, 5_000)).uniqueAmount).toBe(5_000);
    // Muddati oʻtgan ham boʻshatadi
    await db.topUpRequest.updateMany({ where: { userId: buyer.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const again = await db.user.create({ data: { name: "Yana bitta" } });
    expect((await createSmsTopUp(db, again.id, 5_000)).uniqueAmount).toBe(5_100);
  });

  it("parallel 5 ta soʻrov: hammasiga har xil summa", async () => {
    const users = await Promise.all(Array.from({ length: 5 }, (_, i) => db.user.create({ data: { name: `P${i}` } })));
    const rows = await Promise.all(users.map((u) => createSmsTopUp(db, u.id, 9_000)));
    expect(new Set(rows.map((r) => r.uniqueAmount)).size).toBe(5);
    expect(Math.min(...rows.map((r) => r.uniqueAmount!))).toBe(9_000);
  });

  it("band summa uchun botda ogohlantirish va yangi summa, balansga haqiqiy tushgan summa qoʻshiladi", async () => {
    const { tg, me, hook, order } = await setup();
    const other = await db.user.create({ data: { name: "Band qildi" } });
    await createSmsTopUp(db, other.id, 15_000);
    const t = await order(15_000);
    expect(t.uniqueAmount).toBe(15_100);
    await new Promise((r) => setTimeout(r, 50));
    expect(texts(tg.calls, "555").at(-1)!).toContain(`⚠️ ${formatSom(15_000)} soʻm hozir boshqa toʻlovda band. Iltimos, ${formatSom(15_100)} soʻm tashlang (20 daqiqa ichida).`);
    await hook({ text: income("15 100.00"), id: "busy-1" }).expect(200);
    expect((await user(me.id)).realBalance).toBe(15_100);
  });

  it("bazada ham: ikki PENDING toʻlov bir xil summaga ega boʻlolmaydi", async () => {
    const u = await db.user.create({ data: { name: "A" } });
    await db.topUpRequest.create({ data: { userId: u.id, amount: 15_000, uniqueAmount: 15_037, expiresAt: new Date(Date.now() + 60_000) } });
    await expect(db.topUpRequest.create({ data: { userId: u.id, amount: 15_000, uniqueAmount: 15_037, expiresAt: new Date(Date.now() + 60_000) } })).rejects.toThrow();
  });
});

describe("webhook himoyasi", () => {
  it("secret yoʻq/notoʻgʻri: 401; sozlanmagan: 503", async () => {
    const { hook } = await setup();
    await hook({ text: income("15 037.00") }, null).expect(401);
    await hook({ text: income("15 037.00") }, "Bearer notogri").expect(401);
    await hook({ text: income("15 037.00") }, `Bearer ${SECRET}x`).expect(401);
    const off = createApp(db, testEnv({ TELEGRAM_BOT_TOKEN: "123:TEST" }), { bot: null });
    await request(off).post("/api/payments/sms-webhook").set("authorization", `Bearer ${SECRET}`).send({ text: "x" }).expect(503);
  });

  it("daqiqasiga 30 ta: undan keyin 429", async () => {
    const { hook } = await setup();
    const statuses: number[] = [];
    for (let i = 0; i < 32; i++) statuses.push((await hook({ text: "reklama", id: `rl-${i}` })).status);
    expect(statuses.slice(0, 30).every((s) => s === 200)).toBe(true);
    expect(statuses.slice(30)).toEqual([429, 429]);
  });

  it("turli maydon nomlari va oddiy matn qabul qilinadi", () => {
    expect(normalizeSms({ message: "a", from: "Humo", timestamp: 1700000000000 })).toMatchObject({ text: "a", sender: "Humo", receivedAt: "1700000000000" });
    expect(normalizeSms({ Body: "b", Sender: "NBU", received_at: "2026-12-12T10:00:00Z", messageId: 7 })).toMatchObject({ text: "b", sender: "NBU", id: "7" });
    expect(normalizeSms("oddiy matn")).toMatchObject({ text: "oddiy matn" });
    expect(normalizeSms({ foo: 1 })).toBeNull();
  });
});

describe("avto-tasdiqlash", () => {
  it("moslik: balans toʻldiriladi, paid belgilari, foydalanuvchi va adminga xabar", async () => {
    const { tg, me, hook, order } = await setup();
    const t = await order(15_000);
    const res = await hook({ text: income(`${t.uniqueAmount.toLocaleString("en-US").replace(/,/g, " ")}.00`), sender: "Humo", id: "sms-1" }).expect(200);
    expect(res.body.outcome).toBe("paid");
    const row = await db.topUpRequest.findUniqueOrThrow({ where: { id: t.id } });
    expect(row).toMatchObject({ status: "APPROVED", smsId: "id:sms-1" });
    expect(row.paidAt).not.toBeNull();
    expect((await user(me.id)).realBalance).toBe(15_000);
    await new Promise((r) => setTimeout(r, 100));
    expect(texts(tg.calls, "555").some((x) => x.includes("To'lov qabul qilindi ✅"))).toBe(true);
    expect(texts(tg.calls, "900").some((x) => x.includes("avto-tasdiqlandi"))).toBe(true);
  });

  it("idempotent: bir xil id yoki matn+vaqt ikki marta kelsa ikkinchisi eʼtiborsiz", async () => {
    const { me, hook, order } = await setup();
    const a = await order(15_000);
    const text = income(String(a.uniqueAmount));
    expect((await hook({ text, id: "dup-1" }).expect(200)).body.outcome).toBe("paid");
    expect((await hook({ text, id: "dup-1" }).expect(200)).body.outcome).toBe("duplicate");
    // id yoʻq: matn + receivedAt xeshi
    const b = await order(20_000);
    const body = { text: income(String(b.uniqueAmount)), receivedAt: "2026-12-12T10:00:00Z" };
    expect((await hook(body).expect(200)).body.outcome).toBe("paid");
    expect((await hook(body).expect(200)).body.outcome).toBe("duplicate");
    expect((await user(me.id)).realBalance).toBe(35_000);
    expect(await db.smsEvent.count()).toBe(2);
  });

  it("muddati oʻtgan toʻlov avto berilmaydi: moslanmagan kirim adminga SMS matni bilan", async () => {
    const { tg, me, hook, order } = await setup();
    const t = await order(15_000);
    await db.topUpRequest.update({ where: { id: t.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const res = await hook({ text: income(String(t.uniqueAmount)), id: "late-1" }).expect(200);
    expect(res.body.outcome).toBe("unmatched");
    expect((await user(me.id)).realBalance).toBe(0);
    expect((await db.topUpRequest.findUniqueOrThrow({ where: { id: t.id } })).status).toBe("EXPIRED");
    await new Promise((r) => setTimeout(r, 100));
    const alert = texts(tg.calls, "900").find((x) => x.includes("Moslanmagan kirim"))!;
    expect(alert).toContain("Popolnenie");
  });

  it("mos toʻlov yoʻq: pul berilmaydi, admin ogohlantiriladi", async () => {
    const { tg, hook } = await setup();
    expect((await hook({ text: income("77 777.00"), id: "x-1" }).expect(200)).body.outcome).toBe("unmatched");
    await new Promise((r) => setTimeout(r, 100));
    expect(texts(tg.calls, "900").some((x) => x.includes("Moslanmagan kirim: 77 777"))).toBe(true);
  });

  it("chiqim eʼtiborsiz, tushunilmagan SMS adminga matni bilan", async () => {
    const { tg, me, hook, order } = await setup();
    const t = await order(15_000);
    expect((await hook({ text: `Spisanie: -${t.uniqueAmount} UZS. Pokupka`, id: "e-1" }).expect(200)).body.outcome).toBe("expense");
    expect((await user(me.id)).realBalance).toBe(0);
    expect((await hook({ text: "Salom, aksiya! Chegirma 50%", sender: "Reklama", id: "u-1" }).expect(200)).body.outcome).toBe("unknown");
    await new Promise((r) => setTimeout(r, 100));
    const alert = texts(tg.calls, "900").find((x) => x.includes("Tushunilmagan SMS"))!;
    expect(alert).toContain("Salom, aksiya!");
    expect(alert).toContain("Reklama");
  });

  it("2 ta bir xil summa (indeks yoʻq holatda): avtomatik berilmaydi, ikkala nomzod har bir adminga tugma bilan", async () => {
    const { tg, me, hook } = await setup();
    await db.$executeRawUnsafe('DROP INDEX "TopUpRequest_uniqueAmount_pending_key"');
    try {
      const soon = new Date(Date.now() + 60_000);
      await db.topUpRequest.createMany({ data: [1, 2].map(() => ({ userId: me.id, amount: 15_000, uniqueAmount: 15_037, expiresAt: soon })) });
      expect((await hook({ text: income("15 037.00"), id: "amb-1" }).expect(200)).body.outcome).toBe("ambiguous");
      expect((await user(me.id)).realBalance).toBe(0);
      expect(await db.topUpRequest.count({ where: { status: "APPROVED" } })).toBe(0);
      await new Promise((r) => setTimeout(r, 150));
      expect(texts(tg.calls, "900").some((x) => x.includes("bir nechta mos"))).toBe(true);
      expect(tg.calls.filter((c) => c.method === "sendMessage" && JSON.stringify(c.body).includes("tp:ok:")).length).toBe(4); // 2 admin × 2 nomzod
    } finally {
      await db.topUpRequest.deleteMany();
      await db.$executeRawUnsafe('CREATE UNIQUE INDEX "TopUpRequest_uniqueAmount_pending_key" ON "TopUpRequest"("uniqueAmount") WHERE "status" = \'PENDING\' AND "uniqueAmount" IS NOT NULL');
    }
  });

  it("poyga: bir vaqtda 5 ta SMS (turli id) — pul bir marta tushadi", async () => {
    const { me, hook, order } = await setup();
    const t = await order(15_000);
    const results = await Promise.all(Array.from({ length: 5 }, (_, i) => hook({ text: income(String(t.uniqueAmount)), id: `race-${i}` })));
    expect(results.map((r) => r.body.outcome).filter((o) => o === "paid")).toHaveLength(1);
    expect((await user(me.id)).realBalance).toBe(15_000);
  });
});

describe("mavjud qoʻlda oqim zaxirada", () => {
  it("avto-tasdiqdan keyin admin yana tasdiqlasa ikki marta berilmaydi", async () => {
    const { me, hook, order } = await setup();
    const t = await order(15_000);
    await hook({ text: income(String(t.uniqueAmount)), id: "m-1" }).expect(200);
    const admin = await client(env, undefined, { bot: null });
    await admin.post(`/api/admin/topups/${t.id}/approve`).send({}).expect(409);
    expect((await user(me.id)).realBalance).toBe(15_000);
  });

  it("chek keyin kelsa shu toʻlovga biriktiriladi (yangi yozuv yoʻq), admin qoʻlda tasdiqlashi mumkin va SMS keyin ham pul bermaydi", async () => {
    const { me, hook, order } = await setup();
    const t = await order(15_000);
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
    await me.post("/api/topups").field("amount", "15000").attach("file", png, "chek.png").expect(201);
    expect(await db.topUpRequest.count()).toBe(1);
    const row = await db.topUpRequest.findUniqueOrThrow({ where: { id: t.id } });
    expect(row.receiptPath).not.toBeNull();
    expect(row.expiresAt).toBeNull();
    const admin = await client(env, undefined, { bot: null });
    await admin.post(`/api/admin/topups/${t.id}/approve`).send({}).expect(200);
    expect((await user(me.id)).realBalance).toBe(15_000);
    expect((await hook({ text: income(String(t.uniqueAmount)), id: "m-2" }).expect(200)).body.outcome).toBe("unmatched");
    expect((await user(me.id)).realBalance).toBe(15_000);
  });

  it("SMS tasdiqlagandan keyin kelgan chek yangi kutilayotgan toʻlov ochmaydi", async () => {
    const { me, hook, order } = await setup();
    const t = await order(15_000);
    await hook({ text: income(String(t.uniqueAmount)), id: "m-3" }).expect(200);
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
    await me.post("/api/topups").field("amount", "15000").attach("file", png, "chek.png").expect(201);
    expect(await db.topUpRequest.count({ where: { status: "PENDING" } })).toBe(0);
    expect(await db.topUpRequest.count()).toBe(1);
  });

  it("expireStale faqat muddati oʻtgan, chek biriktirilmaganlarni yopadi", async () => {
    const u = await db.user.create({ data: { name: "A" } });
    const past = new Date(Date.now() - 1000);
    await db.topUpRequest.create({ data: { userId: u.id, amount: 5000, uniqueAmount: 5001, expiresAt: past } });
    await db.topUpRequest.create({ data: { userId: u.id, amount: 5000, uniqueAmount: 5002, expiresAt: null, receiptPath: "x" } });
    expect((await expireStale(db)).count).toBe(1);
  });

  it("webhook oʻzi ham ishlatilmagan holatda toʻgʻridan-toʻgʻri processSms", async () => {
    const u = await db.user.create({ data: { name: "A" } });
    const t = await createSmsTopUp(db, u.id, 10_000);
    const out = await processSms(db, { text: income(String(t.uniqueAmount)), sender: null, receivedAt: null, id: "direct-1" });
    expect(out.outcome).toBe("paid");
    void WEB;
  });
});

describe("CardXabar xabarlari", () => {
  const card = (amount: number, last4 = "3333", at = new Date()) => {
    const t = new Date(at.getTime() + 5 * 3_600_000);
    const p = (n: number) => String(n).padStart(2, "0");
    const time = `${p(t.getUTCDate())}.${p(t.getUTCMonth() + 1)}.${String(t.getUTCFullYear()).slice(2)} ${p(t.getUTCHours())}:${p(t.getUTCMinutes())}`;
    return `🟢 Perevod na kartu\n➕ ${amount.toLocaleString("en-US").replace(/,/g, " ")}.00 UZS\n💳 ***${last4}\n📍 PAYME P2P, UZ\n🕓 ${time}\n💵 183 145.71 UZS`;
  };

  it("mos xabar avto-tasdiqlanadi (karta CARD_NUMBER oxiri 3333)", async () => {
    const { me, hook, order } = await setup();
    const t = await order(15_000);
    expect((await hook({ text: card(t.uniqueAmount), sender: "CardXabar", id: "tg-1-10" }).expect(200)).body.outcome).toBe("paid");
    expect((await user(me.id)).realBalance).toBe(15_000);
  });

  it("boshqa kartaning xabari eʼtiborsiz", async () => {
    const { me, hook, order } = await setup();
    const t = await order(15_000);
    expect((await hook({ text: card(t.uniqueAmount, "9999"), id: "tg-1-11" }).expect(200)).body.outcome).toBe("other_card");
    expect((await user(me.id)).realBalance).toBe(0);
  });

  it("toʻlov yaratilishidan oldingi (eski) xabar qayta ishlatilmaydi", async () => {
    const { me, hook, order } = await setup();
    const t = await order(15_000);
    const old = new Date(Date.now() - 30 * 60_000);
    expect((await hook({ text: card(t.uniqueAmount, "3333", old), id: "tg-1-12" }).expect(200)).body.outcome).toBe("unmatched");
    expect((await user(me.id)).realBalance).toBe(0);
  });

  it("muddatdan keyingi vaqtli xabar berilmaydi; chiqim eʼtiborsiz", async () => {
    const { me, hook, order } = await setup();
    const t = await order(15_000);
    const late = new Date(Date.parse(t.expiresAt) + 10 * 60_000);
    expect((await hook({ text: card(t.uniqueAmount, "3333", late), id: "tg-1-13" }).expect(200)).body.outcome).toBe("unmatched");
    expect((await hook({ text: card(t.uniqueAmount).replace("➕", "➖"), id: "tg-1-14" }).expect(200)).body.outcome).toBe("expense");
    expect((await user(me.id)).realBalance).toBe(0);
  });

  it("moslanmaydigan 1 soʻm: pul berilmaydi, adminga Moslanmagan kirim", async () => {
    const { tg, hook } = await setup();
    expect((await hook({ text: card(1), id: "tg-1-15" }).expect(200)).body.outcome).toBe("unmatched");
    await new Promise((r) => setTimeout(r, 100));
    expect(texts(tg.calls, "900").some((x) => x.includes("Moslanmagan kirim: 1"))).toBe(true);
  });
});

describe("bekor qilish va sozlama", () => {
  it("egasi bekor qiladi: summa boʻshaydi; tasdiqlangan boʻlsa 409; begona 404", async () => {
    const { me, hook, order } = await setup();
    const a = await order(15_000);
    const stranger = await client(env, "begona", { bot: null });
    await stranger.post(`/api/topups/${a.id}/cancel`).expect(404);
    const res = await me.post(`/api/topups/${a.id}/cancel`).expect(200);
    expect(res.body.status).toBe("CANCELLED");
    // Summa boʻshadi: boshqa foydalanuvchi aynan 15 000 ni oladi
    const other = await db.user.create({ data: { name: "Keyingi" } });
    expect((await createSmsTopUp(db, other.id, 15_000)).uniqueAmount).toBe(15_000);
    // Bekor qilingan toʻlovga pul tushsa avto berilmaydi
    const b = await order(20_000);
    await hook({ text: income(String(b.uniqueAmount)), id: "c-1" }).expect(200);
    await me.post(`/api/topups/${b.id}/cancel`).expect(409);
    expect((await user(me.id)).realBalance).toBe(20_000);
  });

  it("bekor qilingan toʻlov summasiga kelgan pul berilmaydi (moslanmagan kirim)", async () => {
    const { me, hook, order } = await setup();
    const a = await order(15_000);
    await me.post(`/api/topups/${a.id}/cancel`).expect(200);
    expect((await hook({ text: income("15 000.00"), id: "c-2" }).expect(200)).body.outcome).toBe("unmatched");
    expect((await user(me.id)).realBalance).toBe(0);
  });

  it("/topups/config: karta, qoʻllab-quvvatlash, avto holati; kalit yoʻq boʻlsa auto=false va yaratib boʻlmaydi", async () => {
    const { me } = await setup();
    const cfg = (await me.get("/api/topups/config").expect(200)).body;
    expect(cfg).toMatchObject({ auto: true, cardNumber: "8600 1111 2222 3333", min: 1000 });
    const off = await client(testEnv({ TELEGRAM_BOT_TOKEN: "123:TEST", CARD_NUMBER: "8600 1111 2222 3333" }), "yopiq", { bot: null });
    expect((await off.get("/api/topups/config").expect(200)).body.auto).toBe(false);
    await off.post("/api/topups/sms").send({ amount: 10_000 }).expect(503);
  });
});
