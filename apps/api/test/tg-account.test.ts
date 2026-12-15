import { randomBytes } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createCardReader, TgError, type TgFactory, type TgMessage, type TgSession } from "../src/telegram/card-reader.js";
import { decryptSession, encryptSession } from "../src/telegram/session-crypto.js";
import { client, db, resetDb, testEnv } from "./helpers.js";

const KEY = randomBytes(32).toString("base64");
const env = testEnv({ ADMIN_TELEGRAM_IDS: "dev-user", TG_API_ID: "12345", TG_API_HASH: "hash", TG_SESSION_ENC_KEY: KEY });
beforeEach(resetDb);
afterAll(() => db.$disconnect());

interface Fake {
  codes: string[];
  needPassword: boolean;
  password: string;
  sessions: TgSession[];
  loggedOut: number;
  recent: TgMessage[];
  listeners: ((m: TgMessage) => void | Promise<void>)[];
  revoked: boolean;
}
function fake(over: Partial<Fake> = {}) {
  const f: Fake = { codes: ["11111"], needPassword: false, password: "pw", sessions: [], loggedOut: 0, recent: [], listeners: [], revoked: false, ...over };
  const factory: TgFactory = (saved) => {
    let signed = Boolean(saved);
    const s: TgSession = {
      connect: async () => {},
      sendCode: async () => ({ phoneCodeHash: "hash1" }),
      signIn: async (_p, _h, code) => {
        if (!f.codes.includes(code)) throw new TgError("invalid_code");
        if (f.needPassword) return "password";
        signed = true;
        return "ok";
      },
      signInPassword: async (pw) => {
        if (pw !== f.password) throw new TgError("password_invalid");
        signed = true;
      },
      save: () => (signed ? "SESSION-STRING-SECRET" : ""),
      isAuthorized: async () => !f.revoked,
      isConnected: () => true,
      listen: async (_u, cb) => void f.listeners.push(cb),
      recent: async () => {
        if (f.revoked) throw new TgError("auth_revoked");
        return f.recent;
      },
      logOut: async () => void f.loggedOut++,
      disconnect: async () => {},
    };
    f.sessions.push(s);
    return s;
  };
  return { f, factory };
}

function reader(factory: TgFactory | null, handled: string[] = [], alerts: string[] = [], e = env) {
  return createCardReader({
    db,
    env: e,
    factory,
    handle: async (sms) => (handled.push(`${sms.id}|${sms.receivedAt}`), { outcome: "unmatched" }),
    notifyAdmins: async (t) => void alerts.push(t),
  });
}

describe("sessiya shifrlash (AES-256-GCM)", () => {
  it("qaytadi, shifrlangan matnda ochiq sessiya yoʻq, har safar boshqa", () => {
    const a = encryptSession("1BAAOMTQ5LONG-SESSION", KEY);
    expect(a).not.toContain("LONG-SESSION");
    expect(a).not.toBe(encryptSession("1BAAOMTQ5LONG-SESSION", KEY));
    expect(decryptSession(a, KEY)).toBe("1BAAOMTQ5LONG-SESSION");
  });
  it("notoʻgʻri kalit yoki oʻzgartirilgan matn ochilmaydi", () => {
    const a = encryptSession("secret", KEY);
    expect(() => decryptSession(a, randomBytes(32).toString("base64"))).toThrow();
    expect(() => decryptSession(a.slice(0, -2) + "AA", KEY)).toThrow();
    expect(() => encryptSession("x", "short")).toThrow();
  });
});

describe("ulash oqimi", () => {
  it("telefon → kod → ulandi: sessiya bazada shifrlangan, javobda yoʻq", async () => {
    const { f, factory } = fake();
    const r = reader(factory);
    await r.startLogin("+998901234567");
    expect((await r.status()).step).toBe("code");
    await expect(r.submitCode("99999")).rejects.toMatchObject({ code: "invalid_code" });
    expect(await r.submitCode("11111")).toBe("ok");
    const status = await r.status();
    expect(status).toMatchObject({ state: "connected", phoneLast4: "4567", step: null });
    expect(JSON.stringify(status)).not.toContain("SESSION");
    const row = await db.tgAccount.findUniqueOrThrow({ where: { id: "main" } });
    expect(row.sessionEnc).not.toContain("SESSION-STRING");
    expect(decryptSession(row.sessionEnc, KEY)).toBe("SESSION-STRING-SECRET");
    expect(f.listeners).toHaveLength(1);
  });

  it("2FA: kod → parol kerak → notoʻgʻri parol → toʻgʻri parol; parol saqlanmaydi", async () => {
    const { factory } = fake({ needPassword: true });
    const r = reader(factory);
    await r.startLogin("+998901234567");
    expect(await r.submitCode("11111")).toBe("password");
    expect((await r.status()).step).toBe("password");
    await expect(r.submitPassword("xato")).rejects.toMatchObject({ code: "password_invalid" });
    await r.submitPassword("pw");
    expect((await r.status()).state).toBe("connected");
    expect(JSON.stringify(await db.tgAccount.findMany())).not.toContain('"pw"');
  });

  it("limit: 10 daqiqada 3 ta urinish; bir vaqtda bitta jarayon", async () => {
    const { factory } = fake();
    const r = reader(factory);
    await r.startLogin("+998901234567");
    await expect(r.startLogin("+998901234567")).rejects.toMatchObject({ code: "login_in_progress" });
    await r.cancel();
    await r.startLogin("+998901234567");
    await r.cancel();
    await r.startLogin("+998901234567");
    await r.cancel();
    await expect(r.startLogin("+998901234567")).rejects.toMatchObject({ code: "rate_limited" });
  });

  it("kod 5 martadan koʻp xato: jarayon bekor", async () => {
    const { factory } = fake();
    const r = reader(factory);
    await r.startLogin("+998901234567");
    for (let i = 0; i < 5; i++) await expect(r.submitCode("00000")).rejects.toMatchObject({ code: "invalid_code" });
    await expect(r.submitCode("00000")).rejects.toMatchObject({ code: "rate_limited" });
    expect((await r.status()).step).toBeNull();
  });

  it("sozlanmagan (TG_API_ID yoʻq): 503", async () => {
    const r = reader(null, [], [], testEnv());
    await expect(r.startLogin("+998901234567")).rejects.toMatchObject({ status: 503 });
    expect((await r.status()).configured).toBe(false);
  });
});

describe("oʻqish va uzish", () => {
  const connect = async (f: ReturnType<typeof fake>, handled: string[], alerts: string[]) => {
    const r = reader(f.factory, handled, alerts);
    await r.startLogin("+998901234567");
    await r.submitCode("11111");
    return r;
  };

  it("kelgan xabar moslashtirishga id va vaqt bilan uzatiladi; ulanishda oxirgi xabarlar qayta oʻqiladi", async () => {
    const f = fake({ recent: [{ chatId: "7", messageId: 1, text: "➕ 1 000.00 UZS", date: 1_800_000_000_000 }] });
    const handled: string[] = [];
    await connect(f, handled, []);
    expect(handled).toEqual(["tg-7-1|2027-01-15T08:00:00.000Z"]);
    await f.f.listeners[0]!({ chatId: "7", messageId: 2, text: "➕ 2 000.00 UZS", date: 1_800_000_060_000 });
    expect(handled).toHaveLength(2);
    expect((await db.tgAccount.findUniqueOrThrow({ where: { id: "main" } })).lastMessageAt).not.toBeNull();
  });

  it("server qayta ishga tushganda saqlangan sessiya bilan tinglaydi", async () => {
    const f = fake();
    await connect(f, [], []);
    const g = fake();
    const r2 = reader(g.factory);
    await r2.start();
    expect(g.f.listeners).toHaveLength(1);
    r2.stop();
  });

  it("sessiya bekor boʻlsa (AUTH_KEY_UNREGISTERED): holat uzilgan, adminga xabar", async () => {
    const f = fake();
    await connect(f, [], []);
    const g = fake({ revoked: true });
    const alerts: string[] = [];
    await reader(g.factory, [], alerts).start();
    expect((await db.tgAccount.findUniqueOrThrow({ where: { id: "main" } })).status).toBe("disconnected");
    expect(alerts.some((a) => a.includes("qayta ulanishi kerak"))).toBe(true);
  });

  it("uzish: logOut chaqiriladi va baza tozalanadi", async () => {
    const f = fake();
    const r = await connect(f, [], []);
    await r.disconnect();
    expect(f.f.loggedOut).toBe(1);
    expect(await db.tgAccount.count()).toBe(0);
    expect((await r.status()).state).toBe("none");
  });
});

describe("admin API", () => {
  it("faqat admin; oqim; javobda sessiya yoʻq", async () => {
    const { f, factory } = fake();
    const r = reader(factory);
    const admin = await client(env, undefined, { bot: null, reader: r });
    expect((await admin.get("/api/admin/telegram-account").expect(200)).body).toMatchObject({ configured: true, state: "none" });
    await admin.post("/api/admin/telegram-account/login/phone").send({ phone: "901234567" }).expect(400);
    await admin.post("/api/admin/telegram-account/login/phone").send({ phone: "+998 90 123 45 67" }).expect(200);
    await admin.post("/api/admin/telegram-account/login/code").send({ code: "00000" }).expect(400);
    const done = await admin.post("/api/admin/telegram-account/login/code").send({ code: "11111" }).expect(200);
    expect(JSON.stringify(done.body)).not.toContain("SESSION");
    expect(done.body).toMatchObject({ state: "connected", phoneLast4: "4567" });
    expect(await db.auditLog.count({ where: { action: "tg.connect" } })).toBe(1);
    await admin.delete("/api/admin/telegram-account").expect(200);
    expect(f.loggedOut).toBe(1);

    const user = await client(env, "oddiy", { bot: null, reader: r });
    await user.get("/api/admin/telegram-account").expect(403);
  });

  it("CSRF: boshqa saytdan oʻzgartirish rad etiladi", async () => {
    const { factory } = fake();
    const admin = await client(env, undefined, { bot: null, reader: reader(factory) });
    const res = await admin.post("/api/admin/telegram-account/login/phone").set("origin", "https://evil.example").send({ phone: "+998901234567" });
    expect(res.status).toBe(403);
  });
});
