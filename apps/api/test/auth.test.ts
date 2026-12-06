import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { loadEnv } from "../src/env.js";
import type { Db } from "../src/db.js";

const base = { WEB_URL: "http://localhost:3000", DATABASE_URL: "postgresql://x/y" };
// Bu testlar bazaga yetib bormaydi.
const noDb = {} as Db;
const post = (nodeEnv?: string) =>
  request(createApp(noDb, loadEnv({ ...base, NODE_ENV: nodeEnv })))
    .post("/api/auth/dev")
    .set("origin", base.WEB_URL);

describe("test kirish", () => {
  it.each(["production", "test", undefined])("NODE_ENV=%s da yoʻl mavjud emas", async (nodeEnv) => {
    const res = await post(nodeEnv);
    expect(res.status).toBe(404);
  });

  it("NODE_ENV berilmasa production hisoblanadi", () => {
    expect(loadEnv(base).NODE_ENV).toBe("production");
  });
});

describe("CSRF", () => {
  it("begona saytdan kelgan POST rad etiladi", async () => {
    const res = await request(createApp(noDb, loadEnv(base)))
      .post("/api/auth/logout")
      .set("origin", "https://evil.example");
    expect(res.status).toBe(403);
  });
});
