import type { Db } from "../db.js";
import type { Env } from "../env.js";
import { HttpError } from "../lib/errors.js";
import type { IncomingSms } from "../billing/sms-payments.js";
import { decryptSession, encryptSession } from "./session-crypto.js";

export class TgError extends Error {
  constructor(readonly code: "flood" | "invalid_code" | "code_expired" | "password_invalid" | "phone_invalid" | "auth_revoked" | "telegram_error") {
    super(code);
  }
}

export interface TgMessage {
  chatId: string;
  messageId: number;
  text: string;
  /** ms */
  date: number;
}

/** GramJS ustidagi yupqa qatlam (testlarda soxta bilan almashtiriladi). */
export interface TgSession {
  connect(): Promise<void>;
  sendCode(phone: string): Promise<{ phoneCodeHash: string }>;
  signIn(phone: string, phoneCodeHash: string, code: string): Promise<"ok" | "password">;
  signInPassword(password: string): Promise<void>;
  save(): string;
  isAuthorized(): Promise<boolean>;
  isConnected(): boolean;
  listen(botUsername: string, onMessage: (m: TgMessage) => void | Promise<void>): Promise<void>;
  recent(botUsername: string, limit: number): Promise<TgMessage[]>;
  logOut(): Promise<void>;
  disconnect(): Promise<void>;
}
export type TgFactory = (session: string | null) => TgSession;

export interface TgStatus {
  configured: boolean;
  /** none: ulanmagan | connected | disconnected: sessiya bekor boʻldi, qayta ulash kerak */
  state: "none" | "connected" | "disconnected";
  phoneLast4: string | null;
  lastMessageAt: string | null;
  /** Ulash jarayoni qaysi bosqichda */
  step: "code" | "password" | null;
}

interface Options {
  db: Db;
  env: Env;
  factory: TgFactory | null;
  /** Xabarni moslashtirishga uzatadi (idempotent). */
  handle: (sms: IncomingSms) => Promise<unknown>;
  /** false qaytsa yoki xato otsa: xabar yetib bormagan, keyinroq qayta yuboriladi. */
  notifyAdmins: (text: string) => Promise<unknown>;
  botUsername?: string;
  now?: () => number;
  /** Testlar uchun: taymerlar */
  timers?: Timers;
  /** Telegramga bitta murojaat shundan uzoq choʻzilsa, ulanish uzilgan hisoblanadi */
  timeoutMs?: number;
}

export interface Timers {
  set(fn: () => Promise<void>, ms: number): unknown;
  clear(handle: unknown): void;
}
const realTimers: Timers = {
  set: (fn, ms) => setTimeout(() => void fn(), ms).unref(),
  clear: (handle) => clearTimeout(handle as NodeJS.Timeout),
};

const LOGIN_TTL_MS = 5 * 60_000;
const START_LIMIT = { windowMs: 10 * 60_000, max: 3 };
const MAX_CODE_ATTEMPTS = 5;
const BACKFILL = 50;
const BACKFILL_EVERY_MS = 5 * 60_000;
const HEALTH_EVERY_MS = 30_000;
/** Qayta urinishlar orasi; roʻyxat tugagach har 5 daqiqada, cheksiz. */
const RETRY_MS = [5_000, 15_000, 60_000];
const RETRY_MAX_MS = 5 * 60_000;
const ALERT_AFTER_MS = 10 * 60_000;
const NOTIFY_RETRY_MS = 60_000;
/** Adminga "uzilgan" xabari ketgani. Bazada: uzilish paytidagi restart xabarni takrorlamaydi. */
const ALERTED_KEY = "tg.reader.alerted";

const DOWN_TEXT = "⚠️ Karta xabarlarini oʻqish uzilgan. 10 daqiqadan beri Telegramga ulanib boʻlmayapti, avtomatik toʻlovlar tasdiqlanmayapti. Har 5 daqiqada qayta urinilmoqda.";
const UP_TEXT = "✅ Karta xabarlarini oʻqish tiklandi.";
const REVOKED_TEXT = "⚠️ Karta xabarlarini oʻqish toʻxtadi: Telegram sessiyasi bekor boʻlgan, qayta ulash kerak. Admin panel → Sozlamalar → Telegram akkaunt.";

/** Telegram akkaunt: ulash (kod/2FA), @CardXabarBot xabarlarini oʻqish va uzish. Sessiya bazada shifrlangan. */
export function createCardReader({ db, env, factory, handle, notifyAdmins, botUsername = "CardXabarBot", now = Date.now, timers = realTimers, timeoutMs = 30_000 }: Options) {
  const configured = Boolean(factory && env.TG_API_ID && env.TG_API_HASH && env.TG_SESSION_ENC_KEY);
  const encKey = env.TG_SESSION_ENC_KEY ?? "";
  let active: TgSession | null = null;
  let pending: { session: TgSession; phone: string; hash: string; expiresAt: number; attempts: number; needPassword: boolean } | null = null;
  let starts: number[] = [];
  /** Har start/ulash/uzishda oshadi: eski urinishlar natijasi eʼtiborsiz qoladi. */
  let generation = 0;
  let loopTimer: unknown = null;
  let alarmTimer: unknown = null;
  let noticeTimer: unknown = null;
  let failures = 0;
  let outageSince: number | null = null;
  let lastBackfill = 0;
  const log = (line: string) => console.log(`[tg] ${line}`);

  const livePending = () => {
    if (pending && pending.expiresAt < now()) void cancelLogin();
    return pending;
  };

  async function cancelLogin() {
    const p = pending;
    pending = null;
    await p?.session.disconnect();
  }

  /** Xabarni moslashtirishga uzatadi. Matn logga yozilmaydi. */
  async function onMessage(m: TgMessage) {
    if (!m.text.trim()) return;
    const id = `tg-${m.chatId}-${m.messageId}`;
    try {
      const result = await handle({ text: m.text, sender: "CardXabar", id, receivedAt: new Date(m.date).toISOString() });
      await db.tgAccount.updateMany({ where: { id: "main" }, data: { lastMessageAt: new Date(m.date) } });
      // Har tekshiruvda oxirgi xabarlar qayta oʻqiladi: takrorlari yozilsa, haqiqiy xatolar logda koʻrinmay qoladi.
      const outcome = (result as { outcome?: string } | undefined)?.outcome ?? "ok";
      if (outcome !== "duplicate") log(`${id} -> ${outcome}`);
    } catch (error) {
      log(`${id} xato: ${error instanceof Error ? error.name : "noma'lum"}`);
    }
  }

  async function backfill(session: TgSession) {
    const list = await session.recent(botUsername, BACKFILL);
    for (const m of list.sort((a, b) => a.date - b.date)) await onMessage(m);
  }

  const within = <T>(work: Promise<T>): Promise<T> => {
    let t: NodeJS.Timeout;
    const late = new Promise<never>((_, reject) => {
      t = setTimeout(() => reject(new TgError("telegram_error")), timeoutMs);
    });
    return Promise.race([work, late]).finally(() => clearTimeout(t));
  };

  const delivered = async (text: string) => {
    try {
      return (await notifyAdmins(text)) !== false;
    } catch {
      return false;
    }
  };

  /** Siklni va taymerlarni toʻxtatadi, davom etayotgan urinishlarni bekor qiladi. */
  function reset() {
    generation++;
    for (const t of [loopTimer, alarmTimer, noticeTimer]) if (t !== null) timers.clear(t);
    loopTimer = alarmTimer = noticeTimer = null;
    failures = 0;
    outageSince = null;
    const was = active;
    active = null;
    return was;
  }

  function schedule(gen: number, ms: number) {
    if (loopTimer !== null) timers.clear(loopTimer);
    loopTimer = timers.set(() => tick(gen), ms);
  }

  /** Uzilish 10 daqiqadan oshdi: bir marta xabar. Yetib bormasa, uzilish davom etguncha qayta urinadi. */
  async function alarm(gen: number) {
    if (gen !== generation || outageSince === null) return;
    let done = false;
    try {
      done = Boolean(await db.setting.findUnique({ where: { key: ALERTED_KEY } }));
      if (!done && (await delivered(DOWN_TEXT))) {
        await db.setting.upsert({ where: { key: ALERTED_KEY }, create: { key: ALERTED_KEY, value: 1 }, update: {} });
        done = true;
      }
    } catch {
      /* baza javob bermadi: pastda qayta rejalanadi */
    }
    if (gen !== generation || outageSince === null) return;
    alarmTimer = done ? null : timers.set(() => alarm(gen), NOTIFY_RETRY_MS);
  }

  /** "Uzilgan" xabari ketgan boʻlsa va ulanish qaytgan boʻlsa: bir marta "tiklandi". */
  async function reportRecovery() {
    try {
      if (!(await db.setting.findUnique({ where: { key: ALERTED_KEY } }))) return;
      if (await delivered(UP_TEXT)) await db.setting.deleteMany({ where: { key: ALERTED_KEY } });
    } catch {
      /* keyingi tekshiruvda qayta urinadi */
    }
  }

  async function announceRevoked(gen: number) {
    if (gen !== generation || (await delivered(REVOKED_TEXT))) return;
    if (gen === generation) noticeTimer = timers.set(() => announceRevoked(gen), NOTIFY_RETRY_MS);
  }

  /** Sessiya bekor boʻlgan: qayta urinish foydasiz, admin qayta ulashi kerak. */
  async function markRevoked() {
    const was = reset();
    const gen = generation;
    await was?.disconnect();
    const { count } = await db.tgAccount.updateMany({ where: { id: "main", status: "connected" }, data: { status: "disconnected" } });
    await db.setting.deleteMany({ where: { key: ALERTED_KEY } });
    log("sessiya bekor boʻldi");
    if (count) await announceRevoked(gen);
  }

  /** Saqlangan sessiya bilan yangi ulanish. null: ulanadigan akkaunt yoʻq. */
  async function open(): Promise<TgSession | null> {
    const row = await db.tgAccount.findUnique({ where: { id: "main" } });
    if (!row || row.status !== "connected") return null;
    let saved: string;
    try {
      saved = decryptSession(row.sessionEnc, encKey);
    } catch {
      // Shifrlash kaliti almashgan yoki buzilgan sessiya: qayta ulash kerak.
      throw new TgError("auth_revoked");
    }
    const session = factory!(saved);
    try {
      await within(
        (async () => {
          await session.connect();
          if (!(await session.isAuthorized())) throw new TgError("auth_revoked");
          await session.listen(botUsername, (m) => onMessage(m));
          await backfill(session);
        })(),
      );
    } catch (error) {
      await session.disconnect();
      throw error;
    }
    return session;
  }

  async function check(session: TgSession) {
    if (!session.isConnected()) throw new TgError("telegram_error");
    if (now() - lastBackfill >= BACKFILL_EVERY_MS) {
      await within(backfill(session));
      lastBackfill = now();
    } else if (!(await within(session.isAuthorized()))) throw new TgError("auth_revoked");
  }

  async function healthy(gen: number) {
    if (outageSince !== null) log("ulanish tiklandi");
    failures = 0;
    outageSince = null;
    if (alarmTimer !== null) timers.clear(alarmTimer);
    alarmTimer = null;
    await reportRecovery();
    if (gen === generation) schedule(gen, HEALTH_EVERY_MS);
  }

  async function failed(gen: number, error: unknown) {
    if (gen !== generation) return;
    if (error instanceof TgError && error.code === "auth_revoked") {
      try {
        return await markRevoked();
      } catch {
        // Bazaga yozilmadi: keyingi urinish holatni qaytadan aniqlaydi.
        return schedule(generation, RETRY_MAX_MS);
      }
    }
    const was = active;
    active = null;
    void was?.disconnect();
    if (outageSince === null) {
      outageSince = now();
      alarmTimer = timers.set(() => alarm(gen), ALERT_AFTER_MS);
    }
    const delay = RETRY_MS[failures] ?? RETRY_MAX_MS;
    failures++;
    log(`ulanib boʻlmadi (${failures}-urinish), ${delay / 1000} soniyadan keyin qayta uriniladi`);
    schedule(gen, delay);
  }

  /** Bitta qadam: ulanish boʻlmasa ulanadi, boʻlsa tirikligini tekshiradi. Keyingi qadamni oʻzi rejalaydi. */
  async function tick(gen: number) {
    if (gen !== generation) return;
    loopTimer = null;
    try {
      if (active) await check(active);
      else {
        const session = await open();
        if (gen !== generation) return void (await session?.disconnect());
        if (!session) {
          reset();
          return;
        }
        active = session;
        lastBackfill = now();
        log("tinglash boshlandi");
      }
    } catch (error) {
      return failed(gen, error);
    }
    if (gen === generation) await healthy(gen);
  }

  async function finishLogin(session: TgSession, phone: string) {
    pending = null;
    const enc = encryptSession(session.save(), encKey);
    const data = { phoneLast4: phone.slice(-4), sessionEnc: enc, status: "connected", connectedAt: new Date(), lastMessageAt: null };
    await db.tgAccount.upsert({ where: { id: "main" }, create: { id: "main", ...data }, update: data });
    const old = reset();
    const gen = generation;
    await old?.disconnect();
    active = session;
    log("akkaunt ulandi");
    try {
      await within(
        (async () => {
          await session.listen(botUsername, (m) => onMessage(m));
          await backfill(session);
        })(),
      );
    } catch (error) {
      return failed(gen, error);
    }
    if (gen !== generation) return;
    lastBackfill = now();
    await healthy(gen);
  }

  const guard = () => {
    if (!configured) throw new HttpError(503, "tg_not_configured");
  };
  const fail = (error: unknown): never => {
    if (error instanceof TgError) {
      const status = error.code === "flood" ? 429 : error.code === "telegram_error" ? 502 : 400;
      throw new HttpError(status, error.code);
    }
    throw error;
  };

  return {
    configured,

    async status(): Promise<TgStatus> {
      const row = await db.tgAccount.findUnique({ where: { id: "main" } });
      const p = livePending();
      return {
        configured,
        state: !row ? "none" : row.status === "connected" ? "connected" : "disconnected",
        phoneLast4: row?.phoneLast4 ?? null,
        lastMessageAt: row?.lastMessageAt?.toISOString() ?? null,
        step: p ? (p.needPassword ? "password" : "code") : null,
      };
    },

    /** 1-bosqich: telefon raqamga kod yuboradi. 10 daqiqada 3 ta, bir vaqtda bitta jarayon. */
    async startLogin(phone: string) {
      guard();
      if (livePending()) throw new HttpError(409, "login_in_progress");
      starts = starts.filter((t) => t > now() - START_LIMIT.windowMs);
      if (starts.length >= START_LIMIT.max) throw new HttpError(429, "rate_limited");
      starts.push(now());
      const session = factory!(null);
      try {
        await session.connect();
        const { phoneCodeHash } = await session.sendCode(phone);
        pending = { session, phone, hash: phoneCodeHash, expiresAt: now() + LOGIN_TTL_MS, attempts: 0, needPassword: false };
      } catch (error) {
        await session.disconnect();
        fail(error);
      }
    },

    /** 2-bosqich: Telegram kodi. 2FA yoqilgan boʻlsa "password" qaytadi. */
    async submitCode(code: string): Promise<"ok" | "password"> {
      guard();
      const p = livePending();
      if (!p || p.needPassword) throw new HttpError(409, "no_login");
      if (++p.attempts > MAX_CODE_ATTEMPTS) {
        await cancelLogin();
        throw new HttpError(429, "rate_limited");
      }
      try {
        const result = await p.session.signIn(p.phone, p.hash, code);
        if (result === "password") {
          p.needPassword = true;
          p.attempts = 0;
          return "password";
        }
        await finishLogin(p.session, p.phone);
        return "ok";
      } catch (error) {
        if (error instanceof TgError && error.code === "code_expired") await cancelLogin();
        return fail(error);
      }
    },

    /** 3-bosqich (kerak boʻlsa): 2 bosqichli parol. Hech qayerda saqlanmaydi va loglanmaydi. */
    async submitPassword(password: string) {
      guard();
      const p = livePending();
      if (!p || !p.needPassword) throw new HttpError(409, "no_login");
      if (++p.attempts > MAX_CODE_ATTEMPTS) {
        await cancelLogin();
        throw new HttpError(429, "rate_limited");
      }
      try {
        await p.session.signInPassword(password);
        await finishLogin(p.session, p.phone);
      } catch (error) {
        fail(error);
      }
    },

    async cancel() {
      await cancelLogin();
    },

    /** Uzish: Telegramda sessiyani tugatadi (logOut) va bazadan oʻchiradi. */
    async disconnect() {
      await cancelLogin();
      const was = reset();
      if (was) {
        await was.logOut().catch(() => {});
        await was.disconnect();
      } else {
        // Faol ulanish yoʻq (masalan uzilgan holat): sessiyani bazadan olib, Telegramda ham tugatishga urinamiz.
        const row = await db.tgAccount.findUnique({ where: { id: "main" } });
        if (row && configured) {
          try {
            const s = factory!(decryptSession(row.sessionEnc, encKey));
            await s.connect();
            await s.logOut().catch(() => {});
            await s.disconnect();
          } catch {
            /* sessiya allaqachon yaroqsiz */
          }
        }
      }
      await db.tgAccount.deleteMany({ where: { id: "main" } });
      await db.setting.deleteMany({ where: { key: ALERTED_KEY } });
    },

    /** Server ishga tushganda: saqlangan sessiya bilan tinglaydi. Ulana olmasa yoki uzilsa, oʻzi qayta urinaveradi. */
    async start() {
      if (!configured) return;
      void reset()?.disconnect();
      await tick(generation);
    },

    stop() {
      void reset()?.disconnect();
    },
  };
}

export type CardReader = ReturnType<typeof createCardReader>;
