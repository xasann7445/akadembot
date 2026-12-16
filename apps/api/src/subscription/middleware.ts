import type { NextFunction, Request, Response } from "express";
import { isAdmin } from "../auth/admin.js";
import type { Env } from "../env.js";
import type { Subscriptions } from "./index.js";

/** Obuna holatining oʻzini soʻrash va kirish/chiqish: obunasiz ham ochiq. */
const OPEN = /^\/(auth(\/.*)?|subscription(\/check)?\/?)$/i;
/** Ish yaratish va toʻlov oldidan kesh ishlatilmaydi. */
const FRESH = /^\/(jobs|topups|topups\/sms|chat\/threads\/[^/]+\/confirm)\/?$/i;

/**
 * Majburiy obuna: "/api" ostidagi HAR BIR autentifikatsiyalangan soʻrov uchun markaziy tekshiruv.
 * Obuna boʻlmasa 403 { code: "NOT_SUBSCRIBED", channels }. Adminlar, auth va obuna endpointlari mustasno
 * (health va SMS webhook bu middlewaredan oldin ulangan). Funksiya oʻchiq yoki kanal yoʻq boʻlsa Telegramga murojaat yoʻq.
 */
export function subscriptionGuard(subs: Subscriptions | null, env: Env) {
  return async (req: Request, res: Response, next: NextFunction) => {
    // Kirmagan foydalanuvchini keyingi requireAuth 401 bilan qaytaradi.
    if (!subs || !req.user || isAdmin(req.user, env) || OPEN.test(req.path)) return next();
    const fresh = req.method === "POST" && FRESH.test(req.path);
    const state = await subs.state(req.user, { fresh });
    if (!state.active || (!state.needsTelegram && state.missing.length === 0)) return next();
    const code = state.needsTelegram ? "TELEGRAM_REQUIRED" : "NOT_SUBSCRIBED";
    res.status(403).json({ error: code.toLowerCase(), code, channels: state.missing });
  };
}
