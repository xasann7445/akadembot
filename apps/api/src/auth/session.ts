import { createHash, randomBytes } from "node:crypto";
import type { CookieOptions, NextFunction, Request, Response } from "express";
import type { User, AuthAccount } from "@prisma/client";
import type { Env } from "../env.js";
import type { Db } from "../db.js";
import { HttpError } from "../lib/errors.js";

export const SESSION_COOKIE = "ab_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export type SessionUser = User & { accounts: AuthAccount[] };

declare module "express-serve-static-core" {
  interface Request {
    user?: SessionUser;
  }
}

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export function cookieOptions(env: Env): CookieOptions {
  return { httpOnly: true, sameSite: "lax", secure: env.NODE_ENV === "production", path: "/" };
}

export async function startSession(db: Db, env: Env, req: Request, res: Response, userId: string): Promise<string> {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { blockedAt: true } });
  if (user.blockedAt) throw new HttpError(403, "account_blocked");
  const token = randomBytes(32).toString("base64url");
  await db.session.create({
    data: {
      userId,
      tokenHash: hash(token),
      userAgent: req.get("user-agent")?.slice(0, 200),
      expiresAt: new Date(Date.now() + SESSION_TTL_MS),
    },
  });
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions(env), maxAge: SESSION_TTL_MS });
  return token;
}

/** Mini App cookie ga tayanmaydi: "Authorization: Bearer <token>". Ikkalasi ham qabul qilinadi. */
export function sessionToken(req: Request): string | null {
  const bearer = req.get("authorization")?.match(/^Bearer ([A-Za-z0-9_-]{20,100})$/)?.[1];
  if (bearer) return bearer;
  const cookie: unknown = req.cookies?.[SESSION_COOKIE];
  return typeof cookie === "string" && cookie ? cookie : null;
}

export async function endSession(db: Db, env: Env, req: Request, res: Response) {
  const token = sessionToken(req);
  if (token) await db.session.deleteMany({ where: { tokenHash: hash(token) } });
  res.clearCookie(SESSION_COOKIE, cookieOptions(env));
}

/** Cookie boʻlsa req.user ni toʻldiradi; boʻlmasa jim oʻtadi. */
export function loadSession(db: Db) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    const token = sessionToken(req);
    if (token) {
      const session = await db.session.findUnique({
        where: { tokenHash: hash(token) },
        include: { user: { include: { accounts: true } } },
      });
      if (session && session.expiresAt > new Date() && !session.user.blockedAt) req.user = session.user;
    }
    next();
  };
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) throw new HttpError(401, "unauthorized");
  next();
}
