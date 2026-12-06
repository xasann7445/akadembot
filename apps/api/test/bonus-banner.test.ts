import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { client, db, resetDb, testEnv, user } from "./helpers.js";

const env = testEnv();
beforeEach(resetDb);
afterAll(() => db.$disconnect());

describe("bonus banneri", () => {
  it("yangi foydalanuvchiga bir marta chiqadi, keyin hech qachon", async () => {
    const c = await client(env, "yangi");
    const first = (await c.get("/api/dashboard").expect(200)).body;
    expect(first.bonusBanner.amount).toBeGreaterThan(0);
    expect((await user(c.id)).bonusBannerSeenAt).not.toBeNull();
    expect((await c.get("/api/dashboard").expect(200)).body.bonusBanner).toBeNull();
  });

  it("boshqa qurilmadan kirganda ham chiqmaydi", async () => {
    const a = await client(env, "ikki");
    await a.get("/api/dashboard").expect(200);
    const b = await client(env, "ikki");
    expect(b.id).toBe(a.id);
    expect((await b.get("/api/dashboard").expect(200)).body.bonusBanner).toBeNull();
  });

  it("bir vaqtda soʻrovlardan faqat bittasi oladi", async () => {
    const c = await client(env, "poyga");
    const res = await Promise.all([1, 2, 3, 4].map(() => c.get("/api/dashboard")));
    expect(res.filter((r) => r.body.bonusBanner !== null)).toHaveLength(1);
  });

  it("bonusi yoʻq foydalanuvchiga chiqmaydi va belgilanmaydi", async () => {
    const c = await client(env, "bonussiz");
    await db.user.update({ where: { id: c.id }, data: { bonusBalance: 0 } });
    expect((await c.get("/api/dashboard").expect(200)).body.bonusBanner).toBeNull();
    expect((await user(c.id)).bonusBannerSeenAt).toBeNull();
  });
});
