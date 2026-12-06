import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { Request, Response } from "express";
import type { Env } from "../env.js";
import type { Db } from "../db.js";
import { HttpError } from "../lib/errors.js";
import { signInWith } from "./accounts.js";
import { cookieOptions, startSession } from "./session.js";

/** Bot orqali kirish: token 5 daqiqa yashaydi va bir marta ishlatiladi. */
export const LOGIN_TOKEN_TTL_MS = 5 * 60 * 1000;
export const LOGIN_PREFIX = "login_";
const BIND_COOKIE = "ab_login_bind";
const KEEP_EXPIRED_MS = 60 * 60 * 1000;

export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

const sameHash = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export const isLoginToken = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{32,64}$/.test(value);

export type PollResult =
  | { status: "pending"; started: boolean }
  | { status: "done" }
  | { status: "cancelled" | "expired" | "used" }
  | { status: "failed"; error: string };

/** Eskirgan tokenlarni oʻchiradi. */
export async function purgeLoginTokens(db: Db) {
  await db.loginToken.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - KEEP_EXPIRED_MS) } } });
}

export async function createLoginToken(
  db: Db,
  env: Env,
  req: Request,
  res: Response,
  referrerId: string | undefined,
) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_BOT_USERNAME) throw new HttpError(503, "telegram_not_configured");
  await purgeLoginTokens(db);
  const token = randomBytes(32).toString("base64url");
  const bind = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + LOGIN_TOKEN_TTL_MS);
  await db.loginToken.create({
    data: {
      tokenHash: sha256(token),
      browserHash: sha256(bind),
      linkUserId: req.user?.id,
      referrerId,
      expiresAt,
    },
  });
  res.cookie(BIND_COOKIE, bind, { ...cookieOptions(env), maxAge: LOGIN_TOKEN_TTL_MS });
  return {
    token,
    url: `https://t.me/${env.TELEGRAM_BOT_USERNAME}?start=${LOGIN_PREFIX}${token}`,
    expiresAt: expiresAt.toISOString(),
  };
}

/** Sayt tokenni tekshiradi; tasdiqlangan boʻlsa sessiya beradi yoki hisobni bogʻlaydi. */
export async function pollLoginToken(db: Db, env: Env, req: Request, res: Response, token: string): Promise<PollResult> {
  const row = await db.loginToken.findUnique({ where: { tokenHash: sha256(token) } });
  const bind: unknown = req.cookies?.[BIND_COOKIE];
  // Boshqa brauzer yoki notoʻgʻri token: sababini bildirmaymiz.
  if (!row || typeof bind !== "string" || !sameHash(sha256(bind), row.browserHash)) return { status: "expired" };
  if (row.status === "CANCELLED") return { status: "cancelled" };
  // Boshqa tab yoki botdagi tugma orqali allaqachon kirgan: asl tab ham kirgan boʻladi.
  if (req.user && !row.linkUserId && row.telegramId && row.status !== "PENDING") {
    await db.loginToken.updateMany({ where: { id: row.id, status: "CONFIRMED" }, data: { status: "USED" } });
    return { status: "done" };
  }
  if (row.status === "USED") return { status: "used" };
  if (row.expiresAt <= new Date()) return { status: "expired" };
  if (row.status === "PENDING") return { status: "pending", started: Boolean(row.telegramId) };

  // CONFIRMED: faqat bitta soʻrov tokenni ishlata oladi.
  const taken = await db.loginToken.updateMany({ where: { id: row.id, status: "CONFIRMED" }, data: { status: "USED" } });
  if (taken.count === 0) return { status: "used" };
  if (row.linkUserId !== (req.user?.id ?? null)) return { status: "expired" };

  try {
    const userId = await signInWith(
      db,
      { provider: "TELEGRAM", providerUserId: row.telegramId!, name: row.telegramName ?? "Telegram", username: row.telegramUser ?? undefined },
      req.user?.id,
      row.referrerId ?? undefined,
    );
    if (!req.user) await startSession(db, env, req, res, userId);
    return { status: "done" };
  } catch (error) {
    if (error instanceof HttpError) return { status: "failed", error: error.code };
    throw error;
  }
}

export async function cancelLoginToken(db: Db, req: Request, token: string) {
  const row = await db.loginToken.findUnique({ where: { tokenHash: sha256(token) } });
  const bind: unknown = req.cookies?.[BIND_COOKIE];
  if (!row || typeof bind !== "string" || !sameHash(sha256(bind), row.browserHash)) return;
  await db.loginToken.updateMany({ where: { id: row.id, status: { in: ["PENDING", "CONFIRMED"] } }, data: { status: "CANCELLED" } });
}

/** Botdagi "Saytga oʻtish" tugmasi bosilganda: bir martalik kalit boʻyicha brauzerga sessiya beradi. */
export async function completeLogin(db: Db, env: Env, req: Request, res: Response, token: string): Promise<boolean> {
  const row = await db.loginToken.findUnique({ where: { completeHash: sha256(token) } });
  if (!row || row.linkUserId || row.completeUsed || row.status === "CANCELLED" || row.status === "PENDING" || !row.telegramId) return false;
  if (row.expiresAt <= new Date()) return false;
  const taken = await db.loginToken.updateMany({ where: { id: row.id, completeUsed: false }, data: { completeUsed: true } });
  if (taken.count === 0) return false;
  try {
    const userId = await signInWith(
      db,
      { provider: "TELEGRAM", providerUserId: row.telegramId, name: row.telegramName ?? "Telegram", username: row.telegramUser ?? undefined },
      undefined,
      row.referrerId ?? undefined,
    );
    await startSession(db, env, req, res, userId);
    return true;
  } catch (error) {
    if (error instanceof HttpError) return false;
    throw error;
  }
}
