import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createProvider, type AiProvider } from "../src/ai/index.js";
import { refundCharge } from "../src/billing/ledger.js";
import { processNextJob } from "../src/jobs/worker.js";
import { adminStats } from "../src/admin/stats.js";
import { client, db, essayAnswers, resetDb, testEnv, user } from "./helpers.js";

const env = testEnv();
const ai = createProvider(env);
const failing: AiProvider = {
  id: "mock",
  model: "mock",
  text: async () => {
    throw new Error("AI ishlamadi");
  },
  json: async () => {
    throw new Error("AI ishlamadi");
  },
};
beforeEach(resetDb);
afterAll(() => db.$disconnect());

type Me = Awaited<ReturnType<typeof client>>;
const make = (me: Me, key: string, extra: Record<string, unknown> = {}) =>
  me.post("/api/jobs").send({ service: "essay", answers: essayAnswers(), requestKey: key, ...extra });

describe("roʻyxatdan oʻtish bonusi yoʻq", () => {
  it("yangi foydalanuvchi balansi 0, hisob yozuvi yoʻq, sozlama ham yoʻq", async () => {
    const me = await client(env, undefined, { fresh: true });
    const row = await user(me.id);
    expect([row.realBalance, row.bonusBalance, row.freeUsed]).toEqual([0, 0, false]);
    expect(await db.ledgerEntry.count()).toBe(0);
    const config = (await me.get("/api/auth/config").expect(200)).body;
    expect(config).not.toHaveProperty("signupBonus");
    expect(Object.keys((await me.get("/api/pricing").expect(200)).body)).not.toContain("signup.bonus");
    expect((await me.get("/api/dashboard").expect(200)).body).not.toHaveProperty("bonusBanner");
  });
});

describe("birinchi ish bepul", () => {
  it("narx 0, balansdan yechilmaydi; ish tugagach huquq ishlatilgan; ikkinchi ish pullik", async () => {
    const me = await client(env, undefined, { fresh: true });
    expect((await me.get("/api/me").expect(200)).body.freeJobAvailable).toBe(true);

    const job = (await make(me, "free-key-0001", { expectedPrice: 0 }).expect(201)).body;
    expect(job.price).toBe(0);
    expect(await db.job.findUniqueOrThrow({ where: { id: job.id } })).toMatchObject({ free: true, price: 0, paidReal: 0, paidBonus: 0, chargeState: "HELD" });
    // Ish ketayotganda huquq band
    expect((await me.get("/api/me").expect(200)).body.freeJobAvailable).toBe(false);
    expect((await user(me.id)).freeUsed).toBe(false);

    await processNextJob({ db, env, ai });
    expect((await db.job.findUniqueOrThrow({ where: { id: job.id } })).chargeState).toBe("CAPTURED");
    expect((await user(me.id)).freeUsed).toBe(true);
    expect((await me.get("/api/me").expect(200)).body.freeJobAvailable).toBe(false);

    // Ikkinchi ish: toʻlov birinchi, balans yetmasa 402, narx 0 deb kelish rad etiladi
    expect((await make(me, "free-key-0002", { expectedPrice: 0 }).expect(409)).body.error).toBe("price_changed");
    expect((await make(me, "free-key-0002").expect(402)).body.error).toBe("insufficient_funds");
    await db.user.update({ where: { id: me.id }, data: { realBalance: 5000 } });
    const paid = (await make(me, "free-key-0003").expect(201)).body;
    expect(paid.price).toBeGreaterThan(0);
    expect((await user(me.id)).realBalance).toBe(5000 - paid.price);
  });

  it("balans 0 boʻlsa ham birinchi ish ketadi (hatto qimmat ish ham)", async () => {
    const me = await client(env, undefined, { fresh: true });
    const res = await me.post("/api/jobs").send({ service: "essay", answers: essayAnswers({ words: 2000 }), requestKey: "free-key-0004" }).expect(201);
    expect(res.body.price).toBe(0);
  });

  it("ish xato bilan tugasa huquq qaytadi, pul yechilmaydi", async () => {
    const me = await client(env, undefined, { fresh: true });
    const job = (await make(me, "free-key-0005").expect(201)).body;
    await processNextJob({ db, env, ai: failing });
    expect((await db.job.findUniqueOrThrow({ where: { id: job.id } })).status).toBe("FAILED");
    expect((await user(me.id))).toMatchObject({ freeUsed: false, realBalance: 0, bonusBalance: 0 });
    expect((await me.get("/api/me").expect(200)).body.freeJobAvailable).toBe(true);
    // Qayta urinish yana bepul
    expect((await make(me, "free-key-0006", { expectedPrice: 0 }).expect(201)).body.price).toBe(0);
  });

  it("bir vaqtda ikki ish yuborilsa bepul faqat bittasiga tegadi", async () => {
    const me = await client(env, undefined, { fresh: true });
    await db.user.update({ where: { id: me.id }, data: { realBalance: 10_000 } });
    const results = await Promise.all([make(me, "race-key-00001"), make(me, "race-key-00002")]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await db.job.count({ where: { free: true } })).toBe(1);
    expect(await db.job.count()).toBe(1);
  });

  it("admin bepul ishni qaytarsa huquq ham qaytadi", async () => {
    const me = await client(env, undefined, { fresh: true });
    const job = (await make(me, "free-key-0007").expect(201)).body;
    await processNextJob({ db, env, ai });
    expect((await user(me.id)).freeUsed).toBe(true);
    await db.$transaction((tx) => refundCharge(tx, job.id, { includeCaptured: true }));
    expect((await user(me.id)).freeUsed).toBe(false);
  });

  it("ekranda koʻrsatilgan narx (0) bilan mos kelmasa rad etiladi", async () => {
    const me = await client(env, undefined, { fresh: true });
    const res = await make(me, "chat-like-key-1", { expectedPrice: 1 });
    expect(res.body.error).toBe("price_changed");
  });

  it("statistika: bepul ish daromadga 0, AI xarajati hisobda qoladi", async () => {
    const me = await client(env, undefined, { fresh: true });
    await make(me, "stat-key-000001").expect(201);
    await processNextJob({ db, env, ai });
    await db.apiUsage.updateMany({ data: { costUsd: 0.5 } });
    const stats = await adminStats(db);
    expect(stats.month.serviceSales).toBe(0);
    expect(stats.month.jobs).toBe(1);
    const essay = stats.services.find((s) => s.key === "essay")!;
    expect(essay).toMatchObject({ jobs: 1, avgPrice: 0 });
  });
});

describe("migratsiya mantigʻi: mavjud foydalanuvchilar", () => {
  it("ish yaratganlarda huquq ishlatilgan, yaratmaganlarda ochiq", async () => {
    const a = await db.user.create({ data: { name: "Eski" } });
    const b = await db.user.create({ data: { name: "Yangi" } });
    await db.job.create({ data: { userId: a.id, service: "essay", title: "x", input: {}, price: 2000 } });
    const sql = (await import("node:fs")).readFileSync(new URL("../prisma/migrations/20261219100000_first_free_job/migration.sql", import.meta.url), "utf8");
    const update = sql.split("\n").find((l) => l.startsWith("UPDATE"))!;
    await db.$executeRawUnsafe(update);
    expect((await user(a.id)).freeUsed).toBe(true);
    expect((await user(b.id)).freeUsed).toBe(false);
  });
});
