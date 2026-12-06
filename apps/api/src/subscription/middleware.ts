import type { NextFunction, Request, Response } from "express";
import { isAdmin } from "../auth/admin.js";
import type { Env } from "../env.js";
import type { Subscriptions } from "./index.js";

/**
 * Generatsiya, toʻlov va AI yordamchi yoʻllari uchun: obuna boʻlmagan foydalanuvchiga
 * 403 { code: "SUBSCRIPTION_REQUIRED", channels }. Profil, balans va login ochiq qoladi.
 * Funksiya oʻchiq yoki kanal yoʻq boʻlsa Telegramga murojaat qilinmaydi.
 */
export function requireSubscription(subs: Subscriptions | null, env: Env, fresh = false) {
  return async (req: Request, res: Response, next: NextFunction) => {
    // Kirmagan foydalanuvchini keyingi requireAuth 401 bilan qaytaradi.
    if (!subs || !req.user || isAdmin(req.user, env)) return next();
    const state = await subs.state(req.user, { fresh });
    if (!state.active || (!state.needsTelegram && state.missing.length === 0)) return next();
    const code = state.needsTelegram ? "TELEGRAM_REQUIRED" : "SUBSCRIPTION_REQUIRED";
    res.status(403).json({ error: code.toLowerCase(), code, channels: state.missing });
  };
}
