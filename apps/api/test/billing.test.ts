import { DEFAULT_SETTINGS, calcPrice, essayWizard, validateAnswers } from "@akadembot/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { captureCharge, refundCharge, splitCharge } from "../src/billing/ledger.js";
import { createJob } from "../src/jobs/create.js";
import { client, db, essayAnswers, resetDb, testEnv, user } from "./helpers.js";

const env = testEnv();
beforeEach(resetDb);
afterAll(() => db.$disconnect());

const ledger = (userId: string) => db.ledgerEntry.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });

describe("narx formulasi", () => {
  const price = (service: "essay" | "referat" | "presentation", answers: object) =>
    calcPrice(service, answers as Record<string, unknown>, { ...DEFAULT_SETTINGS });

  it.each([
    [200, 2000],
    [600, 2000],
    [601, 2300],
    [700, 2300],
    [1000, 3200],
    [2000, 6200],
  ])("insho %i soʻz = %i soʻm", (words, expected) => {
    expect(price("essay", { words })).toBe(expected);
  });
  it("referat 15 betgacha 4000, keyin har bet +200", () => {
    expect(price("referat", { pages: 5 })).toBe(4000);
    expect(price("referat", { pages: 15 })).toBe(4000);
    expect(price("referat", { pages: 20 })).toBe(5000);
  });
  it("taqdimot 3000", () => expect(price("presentation", {})).toBe(3000));
});

describe("wizard tekshiruvi", () => {
  it("majburiy maydonlarni talab qiladi, notanishlarini tashlaydi", () => {
    const bad = validateAnswers(essayWizard, { hack: 1 });
    expect(bad.ok).toBe(false);
    expect(Object.keys(bad.errors).sort()).toEqual(["topic", "type"]);
    const good = validateAnswers(essayWizard, essayAnswers({ hack: 1 }));
    expect(good.ok).toBe(true);
    expect(good.answers).not.toHaveProperty("hack");
  });
  it("chegaradan chiqqan qiymatni rad etadi", () => {
    expect(validateAnswers(essayWizard, essayAnswers({ words: 5000 })).errors.words).toBe("out_of_range");
    expect(validateAnswers(essayWizard, essayAnswers({ type: "x" })).errors.type).toBe("invalid");
  });
});

describe("balans yadrosi", () => {
  it("avval bonusni sarflaydi, Premium uchun faqat asosiy balans", () => {
    expect(splitCharge(3000, { realBalance: 5000, bonusBalance: 1000 })).toEqual({ paidBonus: 1000, paidReal: 2000 });
    expect(splitCharge(3000, { realBalance: 5000, bonusBalance: 1000 }, true)).toEqual({ paidBonus: 0, paidReal: 3000 });
    expect(splitCharge(3000, { realBalance: 1000, bonusBalance: 5000 }, true)).toBeNull();
  });

  it("hold, capture va refund bir martadan ishlaydi", async () => {
    const me = await client(env);
    const job = await createJob(db, me.id, { service: "essay", answers: essayAnswers(), requestKey: "key-00000001" }, true);
    expect((await user(me.id)).bonusBalance).toBe(1000);

    const first = await db.$transaction((tx) => refundCharge(tx, job.id));
    const second = await db.$transaction((tx) => refundCharge(tx, job.id));
    expect([first, second]).toEqual([true, false]);
    expect((await user(me.id)).bonusBalance).toBe(3000);
    expect(await captureCharge(db, job.id)).toBe(false);
    expect((await ledger(me.id)).map((e) => e.type)).toEqual(["SIGNUP_BONUS", "CHARGE", "REFUND"]);
  });

  it("capture qilingan pul oddiy refund bilan qaytmaydi, admin qaytara oladi", async () => {
    const me = await client(env);
    const job = await createJob(db, me.id, { service: "essay", answers: essayAnswers(), requestKey: "key-00000002" }, true);
    expect(await captureCharge(db, job.id)).toBe(true);
    expect(await captureCharge(db, job.id)).toBe(false);
    expect(await db.$transaction((tx) => refundCharge(tx, job.id))).toBe(false);
    expect(await db.$transaction((tx) => refundCharge(tx, job.id, { includeCaptured: true }))).toBe(true);
    expect((await user(me.id)).bonusBalance).toBe(3000);
  });

  it("parallel takroriy soʻrov bitta ish yaratadi va bir marta yechadi", async () => {
    const me = await client(env);
    const body = { service: "essay", answers: essayAnswers(), requestKey: "key-00000003" };
    const results = await Promise.all(Array.from({ length: 5 }, () => me.post("/api/jobs").send(body)));
    expect(results.map((r) => r.status)).toEqual([201, 201, 201, 201, 201]);
    expect(new Set(results.map((r) => r.body.id)).size).toBe(1);
    expect((await user(me.id)).bonusBalance).toBe(1000);
    expect(await db.ledgerEntry.count({ where: { type: "CHARGE" } })).toBe(1);
  });

  it("bir vaqtda faqat bitta faol ish", async () => {
    const me = await client(env);
    await db.user.update({ where: { id: me.id }, data: { realBalance: 10_000 } });
    const make = (key: string) => me.post("/api/jobs").send({ service: "essay", answers: essayAnswers(), requestKey: key });
    const results = await Promise.all([make("key-parallel-a"), make("key-parallel-b")]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await db.job.count()).toBe(1);
    expect(await db.ledgerEntry.count({ where: { type: "CHARGE" } })).toBe(1);
  });

  it("pul yetmasa hech narsa yozilmaydi", async () => {
    const me = await client(env);
    const res = await me.post("/api/jobs").send({ service: "essay", answers: essayAnswers({ words: 2000 }), requestKey: "key-00000004" });
    expect(res.status).toBe(402);
    expect(res.body.error).toBe("insufficient_funds");
    expect(await db.job.count()).toBe(0);
    expect((await user(me.id)).bonusBalance).toBe(3000);
  });

  it("narx oʻzgargan boʻlsa rad etadi", async () => {
    const me = await client(env);
    const res = await me.post("/api/jobs").send({ service: "essay", answers: essayAnswers(), requestKey: "key-00000005", expectedPrice: 1 });
    expect(res.body.error).toBe("price_changed");
  });

  it("yopiq xizmatga ish yaratilmaydi", async () => {
    const me = await client(env);
    const res = await me.post("/api/jobs").send({ service: "test", answers: {}, requestKey: "key-00000006" });
    expect(res.status).toBe(400);
  });
});

describe("qoralama va mavzu taklifi", () => {
  it("saqlanadi, ish yaratilganda oʻchadi", async () => {
    const me = await client(env);
    await me.put("/api/drafts/essay").send({ step: 2, data: { topic: "Suv", junk: "x" } }).expect(200);
    const saved = (await me.get("/api/drafts/essay").expect(200)).body.draft;
    expect(saved).toMatchObject({ step: 2, data: { topic: "Suv" } });
    expect(saved.data).not.toHaveProperty("junk");
    await me.post("/api/jobs").send({ service: "essay", answers: essayAnswers(), requestKey: "key-00000007" }).expect(201);
    expect((await me.get("/api/drafts/essay")).body.draft).toBeNull();
  });

  it("boshqa foydalanuvchining ishini koʻrsatmaydi", async () => {
    const me = await client(env);
    const other = await client(env, "boshqa");
    const job = (await me.post("/api/jobs").send({ service: "essay", answers: essayAnswers(), requestKey: "key-00000008" })).body;
    await other.get(`/api/jobs/${job.id}`).expect(404);
  });

  it("AI taklifi qaytadi va sarf yoziladi", async () => {
    const me = await client(env);
    const res = await me.post("/api/ai/suggest-topic").send({ service: "essay", topic: "ekologiya" }).expect(200);
    expect(res.body.suggestion).toContain("Ekologiya");
    const usage = await db.apiUsage.findMany();
    expect(usage).toHaveLength(1);
    expect(usage[0]).toMatchObject({ provider: "mock", service: "essay", purpose: "topic.suggest" });
    expect(Number(usage[0]!.costUsd)).toBe(0);
  });
});
