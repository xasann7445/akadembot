import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import request from "supertest";
import { createApp, type AppOptions } from "../src/app.js";
import { loadEnv, type Env } from "../src/env.js";
import { TEST_URL } from "./db-url.js";

export const db = new PrismaClient({ datasourceUrl: TEST_URL, transactionOptions: { maxWait: 10_000, timeout: 15_000 } });

export const WEB = "http://localhost:3000";

export function testEnv(extra: Record<string, string> = {}): Env {
  return loadEnv({
    NODE_ENV: "development",
    WEB_URL: WEB,
    DATABASE_URL: TEST_URL,
    AI_MOCK_DELAY_MS: "0",
    FILES_DIR: mkdtempSync(path.join(tmpdir(), "akadembot-")),
    ...extra,
  });
}

export async function resetDb() {
  const tables = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await db.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} CASCADE`);
}

/**
 * Yangi foydalanuvchi endi bonussiz, birinchi ishi bepul. Koʻp testlar esa narxni 3000 soʻmlik bonus bilan
 * toʻlashga tayanadi: shu holatni tiklaydi (bepul huquq ishlatilgan, bonus 3000). Yangi qoidani tekshiruvchi
 * testlar buni chaqirmaydi.
 */
export const spendableUser = (id: string) => db.user.update({ where: { id }, data: { freeUsed: true, bonusBalance: 3000 } });

/** Cookie saqlaydigan mijoz: dev kirish orqali foydalanuvchi ochadi. `fresh`: haqiqiy yangi foydalanuvchi (bonussiz, bepul huquq bilan). */
export async function client(env: Env, as?: string, { fresh = false, ...options }: AppOptions & { fresh?: boolean } = {}) {
  const app = createApp(db, env, options);
  const agent = request.agent(app);
  // superagent standart "Connection: close" yuboradi: Windows da katta javob (100 KB+) oʻqilayotganda server soketni
  // yopib ECONNRESET boʻlardi. Brauzer kabi keep-alive.
  const send = (method: "get" | "post" | "put" | "patch" | "delete", url: string) => agent[method](url).set("origin", WEB).set("connection", "keep-alive");
  await send("post", "/api/auth/dev").send(as ? { as } : {}).expect(200);
  const me = (await send("get", "/api/me").expect(200)).body;
  // Faqat hozir yaratilgan foydalanuvchiga (qayta kirishda balans buzilmasin).
  if (!fresh && me.bonusBalance === 0 && me.realBalance === 0 && me.freeJobAvailable && !(await db.job.count({ where: { userId: me.id } }))) {
    await spendableUser(me.id);
  }
  return {
    id: me.id as string,
    app,
    get: (url: string) => send("get", url),
    post: (url: string) => send("post", url),
    put: (url: string) => send("put", url),
    patch: (url: string) => send("patch", url),
    delete: (url: string) => send("delete", url),
  };
}

export const user = (id: string) => db.user.findUniqueOrThrow({ where: { id } });

export const essayAnswers = (extra: Record<string, unknown> = {}) => ({
  type: "school",
  language: "uz",
  topic: "Kitob oʻqishning foydasi",
  words: 500,
  level: "medium",
  ...extra,
});

/** Javobni Buffer sifatida oʻqiydi (fayl yuklab olish testlari). */
export async function download(test: request.Test): Promise<Buffer> {
  const res = await test
    .buffer(true)
    .parse((response, done) => {
      const chunks: Buffer[] = [];
      response.on("data", (c: Buffer) => chunks.push(c));
      response.on("end", () => done(null, Buffer.concat(chunks)));
    })
    .expect(200);
  return res.body as Buffer;
}
