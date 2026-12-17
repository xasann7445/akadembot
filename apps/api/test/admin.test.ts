import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createProvider, type AiProvider } from "../src/ai/index.js";
import { createApp } from "../src/app.js";
import { processNextJob } from "../src/jobs/worker.js";
import { db, essayAnswers, resetDb, spendableUser, testEnv, WEB } from "./helpers.js";

const env = testEnv({ CARD_NUMBER: "8600 1111 2222 3333" });
const ai = createProvider(env);
beforeEach(resetDb);
afterAll(() => db.$disconnect());

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);

async function session(as?: string, appEnv = env) {
  const agent = request.agent(createApp(db, appEnv, { bot: null }));
  await agent.post("/api/auth/dev").set("origin", WEB).send(as ? { as } : {}).expect(200);
  await spendableUser((await agent.get("/api/me").expect(200)).body.id);
  const me = (await agent.get("/api/me").expect(200)).body;
  return {
    id: me.id as string,
    isAdmin: me.isAdmin as boolean,
    me: async () => (await agent.get("/api/me").expect(200)).body,
    get: (url: string) => agent.get(url),
    post: (url: string, body: object = {}) => agent.post(url).set("origin", WEB).send(body),
    put: (url: string, body: object) => agent.put(url).set("origin", WEB).send(body),
    patch: (url: string, body: object) => agent.patch(url).set("origin", WEB).send(body),
    receipt: (amount: number) => agent.post("/api/topups").set("origin", WEB).field("amount", String(amount)).attach("file", PNG, "chek.png"),
  };
}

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

describe("kirish huquqi", () => {
  const paths = ["/api/admin/stats", "/api/admin/users", "/api/admin/topups", "/api/admin/jobs", "/api/admin/settings", "/api/admin/promos", "/api/admin/support", "/api/admin/usage", "/api/admin/audit", "/api/admin/announcements"];

  it("oddiy foydalanuvchiga 403, kirmaganga 401", async () => {
    const user = await session("oddiy");
    expect(user.isAdmin).toBe(false);
    for (const url of paths) {
      await user.get(url).expect(403);
      await request(createApp(db, env)).get(url).expect(401);
    }
    await user.post(`/api/admin/users/${user.id}/balance`, { balance: "real", delta: 1_000_000, reason: "oʻzimga", requestKey: "hack-0000001" }).expect(403);
    expect((await user.me()).realBalance).toBe(0);
  });

  it("ADMIN_TELEGRAM_IDS berilsa faqat roʻyxatdagilar admin", async () => {
    const only = testEnv({ ADMIN_TELEGRAM_IDS: "dev-user:boshliq" });
    expect((await session("boshliq", only)).isAdmin).toBe(true);
    const dev = await session(undefined, only);
    expect(dev.isAdmin).toBe(false);
    await dev.get("/api/admin/stats").expect(403);
  });

  it("admin hamma boʻlimni ocha oladi", async () => {
    const admin = await session();
    expect(admin.isAdmin).toBe(true);
    for (const url of paths) await admin.get(url).expect(200);
  });
});

describe("admin amallari", () => {
  it("chekni koʻrib tasdiqlaydi, statistika va audit yangilanadi", async () => {
    const admin = await session();
    const user = await session("mijoz");
    await user.receipt(50_000).expect(201);
    await user.receipt(10_000).expect(201);

    const list = (await admin.get("/api/admin/topups").expect(200)).body.items;
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ amount: 50_000, receipt: "image", duplicate: true, userName: "Test mijoz" });
    const receipt = await admin.get(`/api/admin/topups/${list[0].id}/receipt`).expect(200);
    expect(receipt.headers["content-type"]).toBe("image/png");
    await user.get(`/api/admin/topups/${list[0].id}/receipt`).expect(403);

    await admin.post(`/api/admin/topups/${list[0].id}/approve`).expect(200);
    await admin.post(`/api/admin/topups/${list[0].id}/approve`).expect(409);
    await admin.post(`/api/admin/topups/${list[1].id}/reject`, { reason: "Takroriy chek" }).expect(200);
    expect((await user.me()).realBalance).toBe(50_000);

    const stats = (await admin.get("/api/admin/stats").expect(200)).body;
    expect(stats.today).toMatchObject({ revenue: 50_000, users: 2, profit: 50_000 });
    expect(stats.month.revenue).toBe(50_000);
    expect(stats.days).toHaveLength(30);

    const actions = (await admin.get("/api/admin/audit").expect(200)).body.items.map((a: { action: string }) => a.action);
    expect(actions.sort()).toEqual(["topup.approve", "topup.reject"]);
  });

  it("balansni sabab bilan oʻzgartiradi, takror va manfiyni rad etadi", async () => {
    const admin = await session();
    const user = await session("mijoz");
    const change = (delta: number, requestKey: string) => admin.post(`/api/admin/users/${user.id}/balance`, { balance: "real", delta, reason: "Kompensatsiya", requestKey });
    await change(7000, "adj-key-00001").expect(200);
    await change(7000, "adj-key-00001").expect(200);
    expect((await user.me()).realBalance).toBe(7000);
    expect((await change(-8000, "adj-key-00002").expect(409)).body.error).toBe("balance_negative");
    await admin.post(`/api/admin/users/${user.id}/balance`, { balance: "real", delta: 100, reason: "", requestKey: "adj-key-00003" }).expect(400);

    const found = (await admin.get("/api/admin/users?q=mijoz").expect(200)).body.items;
    expect(found).toHaveLength(1);
    expect((await admin.get(`/api/admin/users/${user.id}`).expect(200)).body.ledger[0]).toMatchObject({ type: "ADMIN", title: "Kompensatsiya" });
  });

  it("bloklangan foydalanuvchi chiqarib yuboriladi va qayta kira olmaydi", async () => {
    const admin = await session();
    const user = await session("buzgunchi");
    await admin.post(`/api/admin/users/${user.id}/block`, { blocked: true, reason: "Soxta chek" }).expect(200);
    await user.get("/api/me").expect(401);
    const again = await user.post("/api/auth/dev", { as: "buzgunchi" }).expect(403);
    expect(again.body.error).toBe("account_blocked");
    await admin.post(`/api/admin/users/${admin.id}/block`, { blocked: true, reason: "oʻzimni" }).expect(409);
    await admin.post(`/api/admin/users/${user.id}/block`, { blocked: false, reason: "Kechirildi" }).expect(200);
    await user.post("/api/auth/dev", { as: "buzgunchi" }).expect(200);
  });

  it("xato ishni bepul qayta ishga tushiradi, tayyor ish pulini bir marta qaytaradi", async () => {
    const admin = await session();
    const user = await session("mijoz");
    const job = (await user.post("/api/jobs", { service: "essay", answers: essayAnswers(), requestKey: "adm-job-00001" }).expect(201)).body;
    await processNextJob({ db, env, ai: failing });
    expect((await user.me()).bonusBalance).toBe(3000);
    const failed = (await admin.get("/api/admin/jobs?status=FAILED").expect(200)).body.items;
    expect(failed[0]).toMatchObject({ id: job.id, refunded: true, error: "AI ishlamadi" });

    await admin.post(`/api/admin/jobs/${job.id}/retry`).expect(200);
    await processNextJob({ db, env, ai });
    expect((await user.get(`/api/jobs/${job.id}`)).body.status).toBe("done");
    expect((await user.me()).bonusBalance).toBe(3000);
    await admin.post(`/api/admin/jobs/${job.id}/retry`).expect(409);
    await admin.post(`/api/admin/jobs/${job.id}/refund`, { reason: "sabab" }).expect(409);

    const paid = (await user.post("/api/jobs", { service: "essay", answers: essayAnswers(), requestKey: "adm-job-00002" }).expect(201)).body;
    await admin.post(`/api/admin/jobs/${paid.id}/refund`, { reason: "hali tayyor emas" }).expect(409);
    await processNextJob({ db, env, ai });
    expect((await user.me()).bonusBalance).toBe(1000);
    await admin.post(`/api/admin/jobs/${paid.id}/refund`, { reason: "Sifatsiz" }).expect(200);
    await admin.post(`/api/admin/jobs/${paid.id}/refund`, { reason: "Sifatsiz" }).expect(409);
    expect((await user.me()).bonusBalance).toBe(3000);

    const usage = (await admin.get("/api/admin/usage").expect(200)).body;
    expect(usage[0]).toMatchObject({ provider: "mock", service: "essay", costUsd: 0 });
  });

  it("narx, promokod, eʼlon va yordam javobi", async () => {
    const admin = await session();
    const user = await session("mijoz");

    await admin.put("/api/admin/settings", { values: { "price.essay.base": 2500, "referral.percent": 10 } }).expect(200);
    expect((await user.get("/api/pricing")).body["price.essay.base"]).toBe(2500);
    await admin.put("/api/admin/settings", { values: { "referral.percent": 150 } }).expect(400);
    await admin.put("/api/admin/settings", { values: { "yoq.kalit": 1 } }).expect(400);

    const promo = { code: "yangi-10", kind: "AMOUNT", amount: 1000, maxUses: 5, expiresAt: null };
    await admin.post("/api/admin/promos", promo).expect(201);
    await admin.post("/api/admin/promos", promo).expect(409);
    await admin.post("/api/admin/promos", { ...promo, code: "FOIZ", kind: "PERCENT", amount: 500 }).expect(400);
    await user.post("/api/promo/redeem", { code: "YANGI-10" }).expect(200);
    const [saved] = (await admin.get("/api/admin/promos")).body;
    expect(saved).toMatchObject({ code: "YANGI-10", usedCount: 1 });
    await admin.patch(`/api/admin/promos/${saved.id}`, { active: false }).expect(200);

    // Eʼlon avval qoralama boʻladi, foydalanuvchilarga "yuborish" bosilgandan keyin boradi.
    const announcementId = (await admin.post("/api/admin/announcements", { title: "Yangilik", body: "Referat endi tezroq." }).expect(201)).body.id;
    await admin.post(`/api/admin/announcements/${announcementId}/send`).expect(200);
    await user.post("/api/support", { text: "Salom, savol bor" }).expect(201);
    expect((await admin.get("/api/admin/support")).body[0]).toMatchObject({ userId: user.id, unread: 1 });
    expect((await admin.get(`/api/admin/support/${user.id}`)).body.messages).toHaveLength(1);
    expect((await admin.get("/api/admin/support")).body[0].unread).toBe(0);
    await admin.post(`/api/admin/support/${user.id}`, { text: "Albatta, yozing." }).expect(201);
    const titles = (await user.get("/api/notifications")).body.map((n: { title: string }) => n.title);
    expect(titles).toContain("Yangilik");
    expect(titles).toContain("Yordam xizmati javob berdi");
    expect(await db.auditLog.count()).toBe(6);
  });
});
