import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { db, resetDb, testEnv } from "./helpers.js";

beforeEach(resetDb);
afterAll(() => db.$disconnect());

describe("GET /api/public/catalog (ochiq sayt uchun)", () => {
  it("sessiyasiz ham ochiladi va narxlarni qaytaradi", async () => {
    const app = createApp(db, testEnv({ NODE_ENV: "production" }), { bot: null });
    const res = await request(app).get("/api/public/catalog").expect(200);
    expect(res.body.prices.presentation).toBe(3000);
    expect(Array.isArray(res.body.templates)).toBe(true);
    expect(res.headers["cache-control"]).toContain("public");
  });

  it("maxfiy maydon bermaydi", async () => {
    const app = createApp(db, testEnv({ NODE_ENV: "production" }), { bot: null });
    const res = await request(app).get("/api/public/catalog").expect(200);
    expect(Object.keys(res.body).sort()).toEqual(["prices", "templates"]);
  });
});
