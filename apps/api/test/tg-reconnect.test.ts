import { randomBytes } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createCardReader, TgError, type CardReader, type TgFactory, type TgSession, type Timers } from "../src/telegram/card-reader.js";
import { encryptSession } from "../src/telegram/session-crypto.js";
import { db, resetDb, testEnv } from "./helpers.js";

const KEY = randomBytes(32).toString("base64");
const env = testEnv({ TG_API_ID: "12345", TG_API_HASH: "hash", TG_SESSION_ENC_KEY: KEY });
const SEC = 1000;
const MIN = 60 * SEC;
const DOWN = "Karta xabarlarini oʻqish uzilgan";
const UP = "tiklandi";
const RELINK = "qayta ulash kerak";

/** Qoʻlda yuritiladigan soat: advance() muddati kelgan taymerlarni tartib bilan, kutib bajaradi. */
function fakeClock() {
  let time = 0;
  let next = 1;
  const tasks = new Map<number, { at: number; fn: () => Promise<void> }>();
  const timers: Timers = {
    set: (fn, ms) => {
      const id = next++;
      tasks.set(id, { at: time + ms, fn });
      return id;
    },
    clear: (id) => void tasks.delete(id as number),
  };
  return {
    timers,
    now: () => time,
    pending: () => tasks.size,
    async advance(ms: number) {
      const target = time + ms;
      for (;;) {
        const due = [...tasks].filter(([, t]) => t.at <= target).sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
        if (!due) break;
        tasks.delete(due[0]);
        time = due[1].at;
        await due[1].fn();
      }
      time = target;
    },
  };
}

let clock: ReturnType<typeof fakeClock>;
let alerts: string[];
let attempts: number[];
let net: "up" | "down" | "revoked" | "hang";
let socketOpen: boolean;
let canNotify: boolean;
let readers: CardReader[];

const factory: TgFactory = () => {
  const s: TgSession = {
    connect: async () => {
      attempts.push(clock.now() / SEC);
      if (net === "hang") return new Promise<void>(() => {});
      if (net === "down") throw new TgError("telegram_error");
      socketOpen = true;
    },
    sendCode: async () => ({ phoneCodeHash: "h" }),
    signIn: async () => "ok",
    signInPassword: async () => {},
    save: () => "",
    isAuthorized: async () => {
      // gram.ts AUTH_KEY_UNREGISTERED ni auth_revoked ga aylantiradi
      if (net === "revoked") throw new TgError("auth_revoked");
      if (net !== "up") throw new TgError("telegram_error");
      return true;
    },
    isConnected: () => socketOpen,
    listen: async () => {},
    recent: async () => {
      if (net !== "up") throw new TgError("telegram_error");
      return [];
    },
    logOut: async () => {},
    disconnect: async () => {},
  };
  return s;
};

function make(timeoutMs?: number) {
  const r = createCardReader({
    db,
    env,
    factory,
    timers: clock.timers,
    now: clock.now,
    timeoutMs,
    handle: async () => ({}),
    notifyAdmins: async (text) => {
      if (!canNotify) return false;
      alerts.push(text);
      return true;
    },
  });
  readers.push(r);
  return r;
}
const count = (part: string) => alerts.filter((a) => a.includes(part)).length;
const status = async () => (await db.tgAccount.findUniqueOrThrow({ where: { id: "main" } })).status;

beforeEach(async () => {
  for (const r of readers ?? []) r.stop();
  await resetDb();
  await db.setting.deleteMany({ where: { key: "tg.reader.alerted" } });
  await db.tgAccount.deleteMany();
  await db.tgAccount.create({ data: { id: "main", phoneLast4: "4567", sessionEnc: encryptSession("saqlangan", KEY), status: "connected", connectedAt: new Date() } });
  clock = fakeClock();
  alerts = [];
  attempts = [];
  readers = [];
  net = "up";
  socketOpen = false;
  canNotify = true;
});
afterAll(() => db.$disconnect());

describe("qayta urinish", () => {
  it("start() ulana olmasa: 5s, 15s, 60s, keyin har 5 daqiqada, cheksiz", async () => {
    net = "down";
    await make().start();
    await clock.advance(980 * SEC);
    expect(attempts).toEqual([0, 5, 20, 80, 380, 680, 980]);
    await clock.advance(60 * MIN);
    expect(attempts).toHaveLength(7 + 12);
    expect(await status()).toBe("connected");
  });

  it("aloqa qaytgach oʻzi ulanadi", async () => {
    net = "down";
    await make().start();
    await clock.advance(10 * SEC);
    net = "up";
    await clock.advance(10 * SEC);
    expect(attempts).toEqual([0, 5, 20]);
    expect(socketOpen).toBe(true);
    await clock.advance(30 * MIN);
    expect(attempts).toEqual([0, 5, 20]);
  });

  it("ishlab turgan ulanish uzilsa: xuddi shu jadval", async () => {
    await make().start();
    expect(attempts).toEqual([0]);
    net = "down";
    socketOpen = false;
    // uzilish 30-soniyadagi tekshiruvda seziladi
    await clock.advance((30 + 380) * SEC);
    expect(attempts).toEqual([0, 35, 50, 110, 410]);
  });

  it("soket ochiq koʻrinsa ham soʻrov oʻtmasa uzilgan hisoblanadi", async () => {
    await make().start();
    net = "down";
    await clock.advance(35 * SEC);
    expect(attempts).toEqual([0, 35]);
  });

  it("javobsiz osilib qolgan ulanish timeout boʻladi va qayta uriniladi", async () => {
    net = "hang";
    await make(20).start();
    await clock.advance(5 * SEC);
    expect(attempts).toEqual([0, 5]);
  });

  it("tiklangach kechikish yana 5 soniyadan boshlanadi", async () => {
    net = "down";
    await make().start();
    await clock.advance(80 * SEC);
    net = "up";
    await clock.advance(300 * SEC);
    attempts = [];
    net = "down";
    socketOpen = false;
    await clock.advance(30 * SEC + 25 * SEC);
    expect(attempts).toHaveLength(2);
    expect(attempts[1]! - attempts[0]!).toBe(15);
  });

  it("stop() va akkauntni uzish qayta urinishni toʻxtatadi", async () => {
    net = "down";
    const r = make();
    await r.start();
    r.stop();
    await clock.advance(60 * MIN);
    expect(attempts).toEqual([0]);

    await r.start();
    await r.disconnect();
    const before = attempts.length;
    await clock.advance(60 * MIN);
    expect(attempts).toHaveLength(before);
    expect(clock.pending()).toBe(0);
  });
});

describe("adminga xabar", () => {
  it("10 daqiqagacha jim, keyin roppa-rosa bir marta", async () => {
    net = "down";
    await make().start();
    await clock.advance(10 * MIN - SEC);
    expect(alerts).toEqual([]);
    await clock.advance(SEC);
    expect(count(DOWN)).toBe(1);
    await clock.advance(6 * 60 * MIN);
    expect(alerts).toHaveLength(1);
  });

  it("qisqa uzilishda hech qanday xabar yoʻq", async () => {
    net = "down";
    await make().start();
    await clock.advance(2 * MIN);
    net = "up";
    await clock.advance(60 * MIN);
    expect(alerts).toEqual([]);
  });

  it("tiklangach bir marta \"tiklandi\"; keyingi uzilishda yana bitta", async () => {
    net = "down";
    await make().start();
    await clock.advance(12 * MIN);
    net = "up";
    await clock.advance(30 * MIN);
    expect(count(DOWN)).toBe(1);
    expect(count(UP)).toBe(1);

    net = "down";
    socketOpen = false;
    await clock.advance(30 * MIN);
    expect(count(DOWN)).toBe(2);
    expect(count(UP)).toBe(1);
  });

  it("uzilish paytida server restart boʻlsa xabar takrorlanmaydi", async () => {
    net = "down";
    const first = make();
    await first.start();
    await clock.advance(12 * MIN);
    first.stop();
    const second = make();
    await second.start();
    await clock.advance(40 * MIN);
    expect(count(DOWN)).toBe(1);
    net = "up";
    await clock.advance(10 * MIN);
    expect(count(UP)).toBe(1);
  });

  it("bot orqali yetib bormasa keyinroq yuboriladi, baribir bir marta", async () => {
    net = "down";
    canNotify = false;
    await make().start();
    await clock.advance(20 * MIN);
    expect(alerts).toEqual([]);
    canNotify = true;
    await clock.advance(60 * MIN);
    expect(alerts).toHaveLength(1);
    expect(count(DOWN)).toBe(1);
  });
});

describe("sessiya bekor boʻlgan (AUTH_KEY_UNREGISTERED)", () => {
  it("startda: qayta urinmaydi, \"qayta ulash kerak\" bir marta", async () => {
    net = "revoked";
    await make().start();
    expect(await status()).toBe("disconnected");
    expect(count(RELINK)).toBe(1);
    expect(clock.pending()).toBe(0);
    await clock.advance(6 * 60 * MIN);
    expect(attempts).toEqual([0]);
    expect(alerts).toHaveLength(1);
  });

  it("ishlab turganda bekor qilinsa ham", async () => {
    await make().start();
    net = "revoked";
    await clock.advance(6 * 60 * MIN);
    expect(attempts).toEqual([0]);
    expect(await status()).toBe("disconnected");
    expect(alerts).toHaveLength(1);
    expect(count(RELINK)).toBe(1);
  });

  it("uzilish davomida maʼlum boʻlsa: urinishlar toʻxtaydi, \"uzilgan\" xabari ketmaydi", async () => {
    net = "down";
    await make().start();
    await clock.advance(30 * SEC);
    net = "revoked";
    await clock.advance(6 * 60 * MIN);
    expect(attempts).toEqual([0, 5, 20, 80]);
    expect(alerts).toHaveLength(1);
    expect(count(RELINK)).toBe(1);
  });

  it("shifrlash kaliti mos kelmasa ham qayta ulash soʻraladi", async () => {
    await db.tgAccount.update({ where: { id: "main" }, data: { sessionEnc: encryptSession("x", randomBytes(32).toString("base64")) } });
    await make().start();
    expect(attempts).toEqual([]);
    expect(count(RELINK)).toBe(1);
  });
});
