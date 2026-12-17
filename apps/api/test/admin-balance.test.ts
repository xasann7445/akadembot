import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createBot } from "../src/telegram/bot.js";
import { client, db, resetDb, testEnv } from "./helpers.js";

const env = testEnv({ TELEGRAM_BOT_TOKEN: "123:TEST", TELEGRAM_BOT_USERNAME: "akadem_test_bot" });
beforeEach(resetDb);
afterAll(() => db.$disconnect());

interface Call {
  method: string;
  body: Record<string, unknown>;
}

/** Telegram oʻrniga: yuborilgan xabarlarni yozib oladi. */
function setup() {
  const calls: Call[] = [];
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ method: String(url).split("/").pop()!, body: JSON.parse(String(init?.body)) });
    return Response.json({ ok: true, result: { message_id: 1 } });
  }) as typeof fetch;
  return { calls, bot: createBot(db, env, fetcher)! };
}

async function world() {
  const tg = setup();
  const admin = await client(env, undefined, { bot: tg.bot });
  const user = await client(env, "mijoz", { bot: tg.bot });
  await db.user.update({ where: { id: user.id }, data: { realBalance: 5000, bonusBalance: 2000, name: "Mijoz Aliyev" } });
  const adjust = (body: Record<string, unknown>, key = Math.random().toString(36).slice(2, 12)) =>
    admin.post(`/api/admin/users/${user.id}/balance`).send({ requestKey: key, reason: "Kompensatsiya", ...body });
  const balance = async () => {
    const u = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    return [u.realBalance, u.bonusBalance];
  };
  return { ...tg, admin, user, adjust, balance };
}

describe("admin: foydalanuvchi balansi", () => {
  it("asosiy balansga qoʻshadi: tarixga admin, sabab, oldingi va keyingi balans yoziladi; foydalanuvchi oʻz tarixida koʻradi; botga xabar ketadi", async () => {
    const { admin, user, adjust, balance, calls } = await world();
    const res = (await adjust({ balance: "real", delta: 10_000, reason: "Toʻlov xatosi uchun" }).expect(200)).body;
    expect(res).toMatchObject({ ok: true, before: { real: 5000, bonus: 2000 }, after: { real: 15_000, bonus: 2000 } });
    expect(await balance()).toEqual([15_000, 2000]);

    const row = await db.ledgerEntry.findFirstOrThrow({ where: { userId: user.id, type: "ADMIN" } });
    expect(row).toMatchObject({ realDelta: 10_000, bonusDelta: 0, note: "Toʻlov xatosi uchun", adminId: admin.id, realAfter: 15_000, bonusAfter: 2000 });
    expect(row.createdAt).toBeInstanceOf(Date);
    const audit = await db.auditLog.findFirstOrThrow({ where: { action: "user.balance" } });
    expect(audit).toMatchObject({ adminId: admin.id, target: user.id });
    expect(audit.details).toMatchObject({ delta: 10_000, reason: "Toʻlov xatosi uchun", before: { real: 5000 }, after: { real: 15_000 } });

    // Admin tarixi: kim, qancha, keyingi balans
    const detail = (await admin.get(`/api/admin/users/${user.id}`).expect(200)).body;
    expect(detail.ledger.find((e: { type: string }) => e.type === "ADMIN")).toMatchObject({ amount: 10_000, adminName: expect.any(String), after: { real: 15_000, bonus: 2000 }, title: "Toʻlov xatosi uchun" });
    // Foydalanuvchining oʻz tarixi: summa va sabab
    const mine = (await user.get("/api/ledger").expect(200)).body as { type: string; amount: number; title: string | null }[];
    expect(mine.find((e) => e.type === "ADMIN")).toMatchObject({ amount: 10_000, title: "Toʻlov xatosi uchun" });
    // Saytdagi bildirishnoma va botdagi xabar
    expect((await db.notification.findMany({ where: { userId: user.id } })).map((n) => n.body).join("\n")).toContain("qoʻshildi");
    const sent = calls.filter((c) => c.method === "sendMessage");
    expect(sent).toHaveLength(1);
    expect(String(sent[0]!.body.text)).toMatch(/10\D?000.*qoʻshildi/s);
  });

  it("ayirish va bonus balansni alohida tanlash; botga «ayirildi» xabari", async () => {
    const { adjust, balance, calls } = await world();
    await adjust({ balance: "bonus", delta: -1500 }).expect(200);
    expect(await balance()).toEqual([5000, 500]);
    await adjust({ balance: "real", delta: -5000 }).expect(200);
    expect(await balance()).toEqual([0, 500]);
    const texts = calls.filter((c) => c.method === "sendMessage").map((c) => String(c.body.text));
    expect(texts).toHaveLength(2);
    expect(texts.every((t) => t.includes("ayirildi"))).toBe(true);
    const rows = await db.ledgerEntry.findMany({ where: { type: "ADMIN" }, orderBy: { createdAt: "asc" } });
    expect(rows.map((r) => [r.realDelta, r.bonusDelta, r.realAfter, r.bonusAfter])).toEqual([[0, -1500, 5000, 500], [-5000, 0, 0, 500]]);
  });

  it("balans manfiy boʻlmaydi: katta summa 409, hech narsa yozilmaydi, xabar ketmaydi", async () => {
    const { adjust, balance, calls, user } = await world();
    expect((await adjust({ balance: "real", delta: -5001 }).expect(409)).body.error).toBe("balance_negative");
    expect((await adjust({ balance: "bonus", delta: -2001 }).expect(409)).body.error).toBe("balance_negative");
    // Bonus yetsa ham asosiy balansdan ayirib boʻlmaydi: balanslar alohida
    expect(await balance()).toEqual([5000, 2000]);
    expect(await db.ledgerEntry.count({ where: { userId: user.id, type: "ADMIN" } })).toBe(0);
    expect(await db.notification.count({ where: { userId: user.id } })).toBe(0);
    expect(calls.filter((c) => c.method === "sendMessage")).toHaveLength(0);
  });

  it("sabab majburiy, summa 0 yoki kasr boʻlmaydi", async () => {
    const { adjust, balance } = await world();
    await adjust({ balance: "real", delta: 100, reason: "" }).expect(400);
    await adjust({ balance: "real", delta: 100, reason: "ab" }).expect(400);
    await adjust({ balance: "real", delta: 0 }).expect(400);
    await adjust({ balance: "real", delta: 10.5 }).expect(400);
    await adjust({ balance: "other", delta: 10 }).expect(400);
    expect(await balance()).toEqual([5000, 2000]);
  });

  it("bir vaqtda ikki ayirish: qulf tufayli faqat bittasi oʻtadi, balans manfiy boʻlmaydi", async () => {
    const { adjust, balance, user } = await world();
    const results = await Promise.all([adjust({ balance: "real", delta: -3000 }, "race-key-0001"), adjust({ balance: "real", delta: -3000 }, "race-key-0002")]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await balance()).toEqual([2000, 2000]);
    expect(await db.ledgerEntry.count({ where: { userId: user.id, type: "ADMIN" } })).toBe(1);
    // Parallel qoʻshishlar yigʻindisi yoʻqolmaydi
    await Promise.all(Array.from({ length: 5 }, (_, i) => adjust({ balance: "real", delta: 100 }, `add-key-000${i}`)));
    expect(await balance()).toEqual([2500, 2000]);
  });

  it("bir xil kalit bilan takror yuborish pulni ikki marta oʻzgartirmaydi", async () => {
    const { adjust, balance, calls } = await world();
    await adjust({ balance: "real", delta: 700 }, "same-key-0001").expect(200);
    await adjust({ balance: "real", delta: 700 }, "same-key-0001").expect(200);
    expect(await balance()).toEqual([5700, 2000]);
    expect(calls.filter((c) => c.method === "sendMessage")).toHaveLength(1);
  });

  it("faqat admin: oddiy foydalanuvchiga 403, kirmaganga 401; balans oʻzgarmaydi", async () => {
    const { user, balance } = await world();
    const other = await client(env, "boshqa");
    const body = { balance: "real", delta: 1_000_000, reason: "oʻzimga", requestKey: "hack-key-0001" };
    await user.post(`/api/admin/users/${user.id}/balance`).send(body).expect(403);
    await other.post(`/api/admin/users/${user.id}/balance`).send(body).expect(403);
    await other.get("/api/admin/users").expect(403);
    await request(user.app).post(`/api/admin/users/${user.id}/balance`).set("origin", "http://localhost:3000").send(body).expect(401);
    expect(await balance()).toEqual([5000, 2000]);
    expect(await db.ledgerEntry.count({ where: { type: "ADMIN" } })).toBe(0);
  });

  it("foydalanuvchini ism, username yoki ID boʻyicha topadi", async () => {
    const { admin, user } = await world();
    await db.authAccount.updateMany({ where: { userId: user.id }, data: { username: "mijoz_ali" } });
    const find = async (q: string) => ((await admin.get(`/api/admin/users?q=${encodeURIComponent(q)}`).expect(200)).body.items as { id: string }[]).map((u) => u.id);
    expect(await find("Aliyev")).toEqual([user.id]);
    expect(await find("mijoz_ali")).toEqual([user.id]);
    expect(await find(user.id)).toEqual([user.id]);
    const account = await db.authAccount.findFirstOrThrow({ where: { userId: user.id } });
    expect(await find(account.providerUserId)).toEqual([user.id]);
  });

  describe("katta summalar", () => {
    it("chegara: 1 000 000 000 gacha ruxsat, undan oshsa 400; 10 000 000 tasdiqsiz oʻtadi, undan katta tasdiq talab qiladi", async () => {
      const { adjust, balance } = await world();
      await adjust({ balance: "real", delta: 10_000_000 }).expect(200);
      expect(await balance()).toEqual([10_005_000, 2000]);
      const noConfirm = await adjust({ balance: "real", delta: 10_000_001 }).expect(400);
      expect(noConfirm.body.error).toBe("large_confirm_required");
      await adjust({ balance: "real", delta: 1_000_000_001, confirmLarge: true }).expect(400);
      await adjust({ balance: "real", delta: 1_000_000_000, confirmLarge: true }).expect(200);
      expect(await balance()).toEqual([1_010_005_000, 2000]);
    });

    it("katta summa faoliyat jurnaliga large:true bilan yoziladi; oddiy summada large:false", async () => {
      const { adjust } = await world();
      await adjust({ balance: "bonus", delta: 500_000_000, confirmLarge: true }).expect(200);
      await adjust({ balance: "bonus", delta: 100 }).expect(200);
      const logs = await db.auditLog.findMany({ where: { action: "user.balance" }, orderBy: { createdAt: "asc" } });
      expect(logs.map((l) => (l.details as { large: boolean }).large)).toEqual([true, false]);
    });

    it("jami balans Int chegarasidan oshsa 409 balance_overflow, hech narsa yozilmaydi", async () => {
      const { adjust, balance, user } = await world();
      await db.user.update({ where: { id: user.id }, data: { realBalance: 2_000_000_000 } });
      const over = await adjust({ balance: "real", delta: 500_000_000, confirmLarge: true }).expect(409);
      expect(over.body.error).toBe("balance_overflow");
      expect(await balance()).toEqual([2_000_000_000, 2000]);
      expect(await db.ledgerEntry.count({ where: { userId: user.id, type: "ADMIN" } })).toBe(0);
      // aynan maksimumga yetish mumkin
      await adjust({ balance: "real", delta: 147_483_647, confirmLarge: true }).expect(200);
      expect(await balance()).toEqual([2_147_483_647, 2000]);
      await adjust({ balance: "real", delta: 1 }).expect(409);
    });

    it("katta summani ayirish ham tasdiq talab qiladi", async () => {
      const { adjust, balance, user } = await world();
      await db.user.update({ where: { id: user.id }, data: { realBalance: 900_000_000 } });
      await adjust({ balance: "real", delta: -50_000_000 }).expect(400);
      await adjust({ balance: "real", delta: -50_000_000, confirmLarge: true }).expect(200);
      expect(await balance()).toEqual([850_000_000, 2000]);
    });
  });
});
