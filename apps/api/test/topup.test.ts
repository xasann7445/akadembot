import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { redeemPromo } from "../src/billing/promo.js";
import { approveTopUp, rejectTopUp } from "../src/billing/topup.js";
import { pdfFile } from "./fixtures.js";
import { db, resetDb, spendableUser, testEnv, WEB } from "./helpers.js";

const env = testEnv({ CARD_NUMBER: "8600 1111 2222 3333" });
beforeEach(resetDb);
afterAll(() => db.$disconnect());

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);

async function session(as?: string, appEnv = env) {
  const agent = request.agent(createApp(db, appEnv));
  await agent.post("/api/auth/dev").set("origin", WEB).send(as ? { as } : {}).expect(200);
  await spendableUser((await agent.get("/api/me").expect(200)).body.id);
  const me = (await agent.get("/api/me").expect(200)).body;
  return {
    id: me.id as string,
    me: async () => (await agent.get("/api/me").expect(200)).body,
    get: (url: string) => agent.get(url),
    post: (url: string, body: object) => agent.post(url).set("origin", WEB).send(body),
    receipt: (amount: number | string, data: Buffer = PNG, name = "chek.png") =>
      agent.post("/api/topups").set("origin", WEB).field("amount", String(amount)).attach("file", data, name),
  };
}

describe("chek yuborish va tasdiqlash", () => {
  it("tasdiqlanganda faqat bir marta real balansga tushadi", async () => {
    const me = await session();
    expect((await me.get("/api/topup/info").expect(200)).body.cardNumber).toBe("8600 1111 2222 3333");
    const topUp = (await me.receipt(25_000).expect(201)).body;
    expect(topUp.status).toBe("PENDING");
    expect((await me.me()).realBalance).toBe(0);

    const results = await Promise.allSettled([approveTopUp(db, topUp.id), approveTopUp(db, topUp.id), approveTopUp(db, topUp.id)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await me.me()).realBalance).toBe(25_000);
    expect(await db.ledgerEntry.count({ where: { type: "TOPUP" } })).toBe(1);
    await expect(rejectTopUp(db, topUp.id, "kech")).rejects.toMatchObject({ code: "already_reviewed" });
    const note = await db.notification.findFirstOrThrow({ where: { userId: me.id } });
    expect(note.body).toContain("25 000");
  });

  it("rad etilsa sabab bildirishnomada boʻladi, balans oʻzgarmaydi", async () => {
    const me = await session();
    const topUp = (await me.receipt(10_000, pdfFile("chek"), "chek.pdf").expect(201)).body;
    await rejectTopUp(db, topUp.id, "Chek oʻqilmaydi");
    expect((await me.me()).realBalance).toBe(0);
    expect((await me.get("/api/topups").expect(200)).body[0]).toMatchObject({ status: "REJECTED", note: "Chek oʻqilmaydi" });
    expect((await db.notification.findFirstOrThrow({ where: { userId: me.id } })).body).toContain("Chek oʻqilmaydi");
  });

  it("notoʻgʻri summa va faylni rad etadi, kutilayotganlar 3 tadan oshmaydi", async () => {
    const me = await session();
    await me.receipt(500).expect(400);
    await me.receipt(6_000_000).expect(400);
    await me.receipt("abc").expect(400);
    expect((await me.receipt(10_000, Buffer.from("matn"), "chek.png").expect(400)).body.error).toBe("file_type");
    expect((await me.receipt(10_000, Buffer.from("<svg/>"), "chek.svg").expect(400)).body.error).toBe("file_type");
    for (let i = 0; i < 3; i++) await me.receipt(10_000).expect(201);
    expect((await me.receipt(10_000).expect(409)).body.error).toBe("too_many_pending");
  });

  it("productionda karta sozlanmagan boʻlsa yopiq", async () => {
    const me = await session();
    // Sessiya bazada, shuning uchun production ilovasida ham amal qiladi.
    const prod = createApp(db, testEnv({ NODE_ENV: "production" }));
    expect((await request(prod).get("/api/topup/info")).status).toBe(401);
    const dev = createApp(db, testEnv());
    const agent = request.agent(dev);
    await agent.post("/api/auth/dev").set("origin", WEB).send({}).expect(200);
    expect((await agent.get("/api/topup/info")).body).toMatchObject({ demo: true });
    expect(me.id).toBeTruthy();
  });
});

describe("promokod", () => {
  it("summa bonusi bir foydalanuvchiga bir marta, limit va muddat bilan", async () => {
    const first = await session("bir");
    const second = await session("ikki");
    await db.promoCode.create({ data: { code: "START", amount: 5000, maxUses: 1 } });
    await db.promoCode.create({ data: { code: "ESKI", amount: 5000, expiresAt: new Date(Date.now() - 1000) } });
    await db.promoCode.create({ data: { code: "OCHIQ", amount: 100, active: false } });

    expect((await first.post("/api/promo/redeem", { code: " start " }).expect(200)).body).toEqual({ kind: "AMOUNT", value: 5000 });
    expect((await first.me()).bonusBalance).toBe(8000);
    expect((await first.post("/api/promo/redeem", { code: "START" }).expect(409)).body.error).toBe("promo_used");
    expect((await second.post("/api/promo/redeem", { code: "START" }).expect(409)).body.error).toBe("promo_exhausted");
    expect((await second.post("/api/promo/redeem", { code: "ESKI" }).expect(409)).body.error).toBe("promo_expired");
    await second.post("/api/promo/redeem", { code: "OCHIQ" }).expect(404);
    await second.post("/api/promo/redeem", { code: "YOQ" }).expect(404);
  });

  it("parallel soʻrovlarda limit oshmaydi", async () => {
    const users = await Promise.all(["a", "b", "c", "d"].map((n) => session(n)));
    await db.promoCode.create({ data: { code: "IKKITA", amount: 1000, maxUses: 2 } });
    const results = await Promise.allSettled(users.flatMap((u) => [redeemPromo(db, u.id, "IKKITA"), redeemPromo(db, u.id, "IKKITA")]));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
    expect((await db.promoCode.findUniqueOrThrow({ where: { code: "IKKITA" } })).usedCount).toBe(2);
  });

  it("foizli bonus faqat keyingi tasdiqlangan toʻlovga qoʻshiladi", async () => {
    const me = await session();
    await db.promoCode.create({ data: { code: "FOIZ", amount: 20, kind: "PERCENT" } });
    await me.post("/api/promo/redeem", { code: "FOIZ" }).expect(200);
    expect((await me.me()).bonusBalance).toBe(3000);
    for (const amount of [10_000, 10_000]) {
      await approveTopUp(db, (await me.receipt(amount).expect(201)).body.id);
    }
    expect(await me.me()).toMatchObject({ realBalance: 20_000, bonusBalance: 5000 });
  });
});
