import { createHash, timingSafeEqual } from "node:crypto";
import express, { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { processSms, normalizeSms } from "../billing/sms-payments.js";
import type { Db } from "../db.js";
import type { Env } from "../env.js";
import { HttpError } from "../lib/errors.js";
import type { Bot } from "../telegram/bot.js";

/** Kalitlar xesh orqali solishtiriladi: uzunlik ham sezdirilmaydi, taqqoslash vaqti kalitga bogʻliq emas. */
export function secretMatches(provided: string | undefined, secret: string) {
  const digest = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(digest(provided ?? ""), digest(secret));
}

/** Karta oxirgi 4 raqami: CARD_LAST4 yoki CARD_NUMBER dan. Berilmasa tekshirilmaydi. */
export function cardLast4(env: Env) {
  return (env.CARD_LAST4 ?? env.CARD_NUMBER?.replace(/\D/g, "").slice(-4)) || undefined;
}

const bearer = (header: string | undefined) => header?.replace(/^Bearer\s+/i, "").trim();

/**
 * Telefondan (SMS forwarder, iOS Shortcuts) kelgan bank SMS lari. Sessiyasiz, faqat SMS_WEBHOOK_SECRET bilan himoyalangan,
 * shuning uchun umumiy sameOrigin/sessiya middleware dan oldin ulanadi.
 */
export function smsRoutes(db: Db, env: Env, bot: Bot | null) {
  const router = Router();
  const limiter = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: "draft-8", legacyHeaders: false, message: { error: "rate_limited" } });

  router.post(
    "/payments/sms-webhook",
    limiter,
    express.urlencoded({ extended: false, limit: "50kb" }),
    express.text({ type: ["text/*"], limit: "50kb" }),
    async (req, res) => {
      const secret = env.SMS_WEBHOOK_SECRET;
      if (!secret) throw new HttpError(503, "sms_not_configured");
      if (!secretMatches(bearer(req.header("authorization")), secret)) throw new HttpError(401, "unauthorized");
      const sms = normalizeSms(req.body);
      if (!sms) throw new HttpError(400, "invalid_input");
      const result = await processSms(db, sms, new Date(), { cardLast4: cardLast4(env) });
      // Adminlar/foydalanuvchiga xabar: javobni kutdirmaymiz, xatosi toʻlovga tegmaydi.
      void bot?.notifySms(result).catch((e: Error) => console.error("sms xabari:", e.name));
      res.json({ ok: true, outcome: result.outcome });
    },
  );
  return router;
}
