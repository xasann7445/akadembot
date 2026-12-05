import type { NextFunction, Request, Response } from "express";
import type { Env } from "../env.js";
import { HttpError } from "../lib/errors.js";
import type { SessionUser } from "./session.js";

/** Test kirish foydalanuvchisining Telegram oʻrnidagi ID si. */
export const DEV_USER_ID = "dev-user";

export function adminIds(env: Env): string[] {
  const raw = env.ADMIN_TELEGRAM_IDS ?? env.ADMIN_TELEGRAM_ID ?? "";
  return raw.split(",").map((s) => s.trim()).filter(Boolean);
}

export function isAdmin(user: SessionUser, env: Env): boolean {
  const telegramId = user.accounts.find((a) => a.provider === "TELEGRAM")?.providerUserId;
  if (!telegramId) return false;
  const ids = adminIds(env);
  if (ids.length > 0) return ids.includes(telegramId);
  // Admin ID berilmagan: faqat lokal ishlab chiqishda test foydalanuvchi admin.
  return env.NODE_ENV === "development" && telegramId === DEV_USER_ID;
}

/** Barcha admin yoʻllari shu tekshiruvdan oʻtadi. Begonaga yoʻl yoʻqdek koʻrinadi. */
export function requireAdmin(env: Env) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) throw new HttpError(401, "unauthorized");
    if (!isAdmin(req.user, env)) throw new HttpError(404, "not_found");
    next();
  };
}
