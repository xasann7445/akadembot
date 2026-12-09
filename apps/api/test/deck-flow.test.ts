import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { commonLimits, findDeckTheme, fitLimits, FULL_LIMITS, type TypedDeck } from "@akadembot/shared";
import { createProvider } from "../src/ai/index.js";
import { processNextJob } from "../src/jobs/worker.js";
import { neutralDeckSetup } from "../src/templates/limits.js";
import { addTemplate, confirmDeck } from "./template-fixture.js";
import { client, db, resetDb, testEnv } from "./helpers.js";

const env = testEnv();
const deps = { db, env, ai: createProvider(env) };
beforeEach(resetDb);
afterAll(() => db.$disconnect());

// Yangi oqim: wizardda shablon yoʻq; narx toʻlanadi, matn yoziladi, keyin shablon tanlanib tasdiqlanadi.
const answers = { language: "uz", topic: "Suv resurslari", refine: "no", subject: "Ekologiya", teacher: "N. Rahimova", planMode: "ai", chapters: 4, density: "short", slides: 10 };
const create = (u: Awaited<ReturnType<typeof client>>, key: string) => u.post("/api/jobs").send({ service: "presentation", answers, requestKey: key });
const funded = async (real = 20_000, as?: string) => {
  const u = await client(env, as);
  await db.user.update({ where: { id: u.id }, data: { realBalance: real, bonusBalance: 0 } });
  return u;
};
const balance = async (id: string) => {
  const u = await db.user.findUniqueOrThrow({ where: { id } });
  return [u.realBalance, u.bonusBalance];
};

describe("toʻlov va matn yozish tartibi", () => {
  it("balans yetmasa: 402, ish ochilmaydi, AI chaqirilmaydi, pul oʻzgarmaydi", async () => {
    await addTemplate(env);
    const u = await funded(1000);
    const res = await create(u, "poor-key-0001").expect(402);
    expect(res.body.error).toBe("insufficient_funds");
    expect(await db.job.count()).toBe(0);
    expect(await processNextJob(deps)).toBe(false);
    expect(await db.apiUsage.count()).toBe(0);
    expect(await db.ledgerEntry.count({ where: { type: { in: ["CHARGE", "REFUND"] } } })).toBe(0);
    expect(await balance(u.id)).toEqual([1000, 0]);
  });

  it("pul avval ushlanadi, AI faqat shundan keyin ishlaydi; matn tayyor boʻlsa pul yakuniy, fayl esa hali yoʻq", async () => {
    await addTemplate(env);
    const u = await funded();
    const job = (await create(u, "pay-key-00001").expect(201)).body;
    const held = await db.job.findUniqueOrThrow({ where: { id: job.id } });
    expect(held).toMatchObject({ status: "QUEUED", chargeState: "HELD", price: 3000 });
    // Toʻlov bajarildi, lekin matn hali yozilmagan
    expect(await balance(u.id)).toEqual([17_000, 0]);
    expect(await db.apiUsage.count()).toBe(0);
    expect(await db.ledgerEntry.count({ where: { userId: u.id, type: "CHARGE" } })).toBe(1);

    await processNextJob(deps);
    expect(await db.apiUsage.count({ where: { jobId: job.id } })).toBeGreaterThan(0);
    const done = (await u.get(`/api/jobs/${job.id}`).expect(200)).body;
    expect(done).toMatchObject({ status: "done", files: [] });
    expect(done.input).not.toHaveProperty("template");
    expect((await db.job.findUniqueOrThrow({ where: { id: job.id } })).chargeState).toBe("CAPTURED");
    expect(await balance(u.id)).toEqual([17_000, 0]);
  });

  it("AI xato bersa pul toʻliq qaytadi", async () => {
    await addTemplate(env);
    const u = await funded();
    const job = (await create(u, "fail-key-0001").expect(201)).body;
    await processNextJob({ ...deps, generators: { presentation: async () => Promise.reject(new Error("AI yiqildi")) } });
    expect((await u.get(`/api/jobs/${job.id}`).expect(200)).body).toMatchObject({ status: "failed", refunded: true });
    expect(await balance(u.id)).toEqual([20_000, 0]);
    expect(await db.ledgerEntry.count({ where: { userId: u.id, type: "REFUND" } })).toBe(1);
  });
});

describe("matn tayyor: shablonni koʻrish va tasdiqlash", () => {
  async function ready() {
    const a = await addTemplate(env, { name: "Birinchi" });
    const b = await addTemplate(env, { name: "Tor hudud" });
    // Ikkinchi shablonning matn hududi juda tor
    await (await client(env)).put(`/api/admin/templates/${b.id}/design`).send({ safe: { x: 25, y: 25, w: 45, h: 45 } }).expect(200);
    const u = await funded();
    const job = (await create(u, "flow-key-0001").expect(201)).body;
    await processNextJob(deps);
    return { a, b, u, job };
  }

  it("birinchi koʻrinish birinchi faol shablonda; shablon tanlanguncha fayl, PDF va Telegramga yuborish yoʻq", async () => {
    const { a, u, job } = await ready();
    const got = (await u.get(`/api/jobs/${job.id}`).expect(200)).body;
    expect(got.result.theme).toBe(a.slug);
    expect(got.files).toEqual([]);
    expect((await u.post(`/api/jobs/${job.id}/pdf`).expect(409)).body.error).toBe("template_pending");
    expect((await u.post(`/api/jobs/${job.id}/telegram`).expect(409)).body.error).toBe("template_pending");
    expect((await u.post(`/api/jobs/${job.id}/template`).send({ template: a.slug }).expect(409)).body.error).toBe("template_pending");
    expect(await db.generatedFile.count({ where: { jobId: job.id } })).toBe(0);
  });

  it("tasdiqlash: tanlangan shablonda .pptx yasaladi; AI chaqirilmaydi, pul oʻzgarmaydi; ikkinchi marta rad etiladi; keyin almashtirish mumkin", async () => {
    const { a, b, u, job } = await ready();
    const usage = await db.apiUsage.count();
    const ledger = await db.ledgerEntry.count();
    const before = await balance(u.id);

    const body = await confirmDeck(u, job.id, b.slug);
    expect(body.files.map((f: { kind: string }) => f.kind)).toEqual(["PPTX"]);
    expect(body.result.theme).toBe(b.slug);
    expect(body.input.template).toBe(b.slug);
    expect(await db.apiUsage.count()).toBe(usage);
    expect(await db.ledgerEntry.count()).toBe(ledger);
    expect(await balance(u.id)).toEqual(before);
    expect((await u.post(`/api/jobs/${job.id}/confirm`).send({ template: a.slug }).expect(409)).body.error).toBe("already_confirmed");

    // Tasdiqlangandan keyin ham almashtirish mumkin (AI va pulsiz)
    const switched = (await u.post(`/api/jobs/${job.id}/template`).send({ template: a.slug }).expect(200)).body;
    expect(switched.input.template).toBe(a.slug);
    expect(switched.files.filter((f: { kind: string }) => f.kind === "PPTX")).toHaveLength(1);
    expect(await balance(u.id)).toEqual(before);
  });

  it("boshqa foydalanuvchi koʻrolmaydi va tasdiqlay olmaydi; yashirin shablon rad etiladi", async () => {
    const { a, u, job } = await ready();
    const stranger = await client(env, "begona");
    await stranger.get(`/api/jobs/${job.id}/templates`).expect(404);
    await stranger.post(`/api/jobs/${job.id}/confirm`).send({ template: a.slug }).expect(404);
    await db.template.update({ where: { id: a.id }, data: { enabled: false } });
    expect((await u.post(`/api/jobs/${job.id}/confirm`).send({ template: a.slug }).expect(409)).body.error).toBe("template_unavailable");
    expect((await u.get(`/api/jobs/${job.id}/templates`).expect(200)).body.items.map((t: { id: string }) => t.id)).not.toContain(a.slug);
  });

  it("matn limitlari shablonga bogʻliq emas: hamma faol shablonga sigʻadi; qaysi shablonga sigʻmasligi roʻyxatda koʻrinadi", async () => {
    const { b, u, job } = await ready();
    const list = (await u.get(`/api/jobs/${job.id}/templates`).expect(200)).body;
    expect(list.confirmed).toBe(false);
    // Umumiy limit bilan yozilgan matn tor hududli shablonga ham sigʻadi
    expect(list.items.map((t: { overflow: number[] }) => t.overflow)).toEqual([[], []]);
    // Matn uzaytirilsa (masalan, qoʻlda tahrir): tor shablonda ogohlantirish, kengida yoʻq
    const row = await db.job.findUniqueOrThrow({ where: { id: job.id } });
    const deck = row.result as unknown as TypedDeck;
    const at = deck.slides.findIndex((s) => s.kind === "title");
    deck.slides[at]!.data.title = "Juda uzun sarlavha ".repeat(40);
    await db.job.update({ where: { id: job.id }, data: { result: deck as never } });
    const after = (await u.get(`/api/jobs/${job.id}/templates`).expect(200)).body.items as { id: string; overflow: number[] }[];
    expect(after.find((t) => t.id === b.slug)!.overflow).toContain(at);
  });

  it("umumiy limit: har tur uchun eng kichik koeffitsient; shablon yoʻq boʻlsa neytral dizayn", async () => {
    const wide = findDeckTheme("");
    const tight = { ...wide, design: { ...wide.design, safe: { x: 25, y: 25, w: 45, h: 45 } } };
    const a = fitLimits(wide);
    const b = fitLimits(tight);
    const both = commonLimits([a, b]);
    for (const kind of Object.keys({ ...a.scale, ...b.scale })) {
      expect(both.scale[kind as keyof typeof both.scale] ?? 1).toBeLessThanOrEqual(Math.min(a.scale[kind as keyof typeof a.scale] ?? 1, b.scale[kind as keyof typeof b.scale] ?? 1));
    }
    expect(both.excluded).toEqual(expect.arrayContaining(b.excluded.filter((k) => a.excluded.includes(k))));
    expect(commonLimits([])).toBe(FULL_LIMITS);

    const none = await neutralDeckSetup(db);
    expect(none.dynamic).toBe(false);
    await addTemplate(env, { name: "Yagona" });
    expect((await neutralDeckSetup(db)).dynamic).toBe(true);
  });
});

describe("eski buyurtmalar buzilmaydi", () => {
  it("shablon oldindan tanlangan (eski) navbatdagi ish: fayl darrov yasaladi, tasdiqlash shart emas", async () => {
    const a = await addTemplate(env, { name: "Eski oqim" });
    const u = await funded(20_000);
    const job = await db.job.create({
      data: { userId: u.id, service: "presentation", title: "Eski", status: "QUEUED", price: 3000, paidReal: 3000, chargeState: "HELD", input: { ...answers, template: a.slug } as never, requestKey: "legacy-key-001" },
    });
    await processNextJob(deps);
    const done = (await u.get(`/api/jobs/${job.id}`).expect(200)).body;
    expect(done.status).toBe("done");
    expect(done.files.map((f: { kind: string }) => f.kind)).toEqual(["PPTX"]);
    expect(done.result.theme).toBe(a.slug);
    // Tasdiqlash kerak emas: u allaqachon tasdiqlangan hisoblanadi
    expect((await u.post(`/api/jobs/${job.id}/confirm`).send({ template: a.slug }).expect(409)).body.error).toBe("already_confirmed");
    expect((await u.get(`/api/jobs/${job.id}/templates`).expect(200)).body.confirmed).toBe(true);
  });
});
