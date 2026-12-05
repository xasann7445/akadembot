import { createHash, createHmac } from "node:crypto";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { loadEnv } from "../src/env.js";
import { verifyTelegramAuth } from "../src/auth/telegram.js";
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

describe("Telegram imzosi", () => {
  const token = "123:test-token";
  const now = 1_800_000_000;
  const sign = (fields: Record<string, string | number>) => {
    const checkString = Object.keys(fields)
      .sort()
      .map((k) => `${k}=${fields[k]}`)
      .join("\n");
    const secret = createHash("sha256").update(token).digest();
    return { ...fields, hash: createHmac("sha256", secret).update(checkString).digest("hex") };
  };
  const data = sign({ id: 42, first_name: "Ali", auth_date: now - 10 });

  it("toʻgʻri imzoni qabul qiladi", () => {
    expect(verifyTelegramAuth(data, token, now)).toBe(true);
  });
  it("oʻzgartirilgan maʼlumotni rad etadi", () => {
    expect(verifyTelegramAuth({ ...data, id: 43 }, token, now)).toBe(false);
  });
  it("boshqa bot tokeni bilan rad etadi", () => {
    expect(verifyTelegramAuth(data, "999:other", now)).toBe(false);
  });
  it("eskirgan imzoni rad etadi", () => {
    expect(verifyTelegramAuth(data, token, now + 2 * 86_400)).toBe(false);
  });
});
