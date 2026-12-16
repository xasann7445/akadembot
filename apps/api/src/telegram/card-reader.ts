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
  notifyAdmins: (text: string) => Promise<unknown>;
  botUsername?: string;
  now?: () => number;
}

const LOGIN_TTL_MS = 5 * 60_000;
const START_LIMIT = { windowMs: 10 * 60_000, max: 3 };
const MAX_CODE_ATTEMPTS = 5;
const BACKFILL = 50;
const CHECK_EVERY_MS = 5 * 60_000;

/** Telegram akkaunt: ulash (kod/2FA), @CardXabarBot xabarlarini oʻqish va uzish. Sessiya bazada shifrlangan. */
export function createCardReader({ db, env, factory, handle, notifyAdmins, botUsername = "CardXabarBot", now = Date.now }: Options) {
  const configured = Boolean(factory && env.TG_API_ID && env.TG_API_HASH && env.TG_SESSION_ENC_KEY);
  const encKey = env.TG_SESSION_ENC_KEY ?? "";
  let active: TgSession | null = null;
  let pending: { session: TgSession; phone: string; hash: string; expiresAt: number; attempts: number; needPassword: boolean } | null = null;
  let starts: number[] = [];
  let timer: NodeJS.Timeout | null = null;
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

  async function markDisconnected() {
    const row = await db.tgAccount.findUnique({ where: { id: "main" } });
    const was = active;
    active = null;
    if (timer) clearInterval(timer);
    timer = null;
    await was?.disconnect();
    if (row && row.status === "connected") {
      await db.tgAccount.update({ where: { id: "main" }, data: { status: "disconnected" } });
      await notifyAdmins("⚠️ Akkaunt qayta ulanishi kerak: karta xabarlarini oʻqiydigan Telegram sessiya bekor boʻldi. Admin panel → Telegram akkaunt.").catch(() => {});
      log("sessiya bekor boʻldi");
    }
  }

  async function attach(session: TgSession) {
    active = session;
    await session.listen(botUsername, (m) => onMessage(m));
    await backfill(session);
    if (timer) clearInterval(timer);
    timer = setInterval(() => {
      void (async () => {
        if (!active) return;
        try {
          if (!active.isConnected()) await active.connect();
          await backfill(active); // 5 daqiqada xabar kelmasa ham ulanish tirikligi tekshiriladi
        } catch (error) {
          if (error instanceof TgError && error.code === "auth_revoked") await markDisconnected();
          else log("tekshiruv xatosi");
        }
      })();
    }, CHECK_EVERY_MS);
    timer.unref();
  }

  async function finishLogin(session: TgSession, phone: string) {
    pending = null;
    const enc = encryptSession(session.save(), encKey);
    const data = { phoneLast4: phone.slice(-4), sessionEnc: enc, status: "connected", connectedAt: new Date(), lastMessageAt: null };
    await db.tgAccount.upsert({ where: { id: "main" }, create: { id: "main", ...data }, update: data });
    const old = active;
    active = null;
    await old?.disconnect();
    await attach(session);
    log("akkaunt ulandi");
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
      const was = active;
      active = null;
      if (timer) clearInterval(timer);
      timer = null;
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
    },

    /** Server ishga tushganda: saqlangan sessiyani ochib, tinglashni boshlaydi. */
    async start() {
      if (!configured) return;
      const row = await db.tgAccount.findUnique({ where: { id: "main" } });
      if (!row || row.status !== "connected") return;
      let session: TgSession | null = null;
      try {
        session = factory!(decryptSession(row.sessionEnc, encKey));
        await session.connect();
        if (!(await session.isAuthorized())) throw new TgError("auth_revoked");
        await attach(session);
        log("tinglash boshlandi");
      } catch (error) {
        if (error instanceof TgError && error.code === "auth_revoked") {
          active = session;
          await markDisconnected();
        } else if (error instanceof Error && !(error instanceof TgError)) {
          // Shifrlash kaliti almashgan yoki buzilgan sessiya: qayta ulash kerak.
          active = session;
          await markDisconnected();
        } else {
          log("ulanib boʻlmadi, keyinroq qayta uriniladi");
        }
      }
    },

    stop() {
      if (timer) clearInterval(timer);
      timer = null;
      void active?.disconnect();
      active = null;
    },
  };
}

export type CardReader = ReturnType<typeof createCardReader>;
