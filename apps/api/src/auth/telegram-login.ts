import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import type { Env } from "../env.js";
import type { Db } from "../db.js";
import { HttpError } from "../lib/errors.js";
import { cancelLoginToken, completeLogin, createLoginToken, isLoginToken, pollLoginToken } from "./login-token.js";
import type { Bot } from "../telegram/bot.js";
import { referrerFrom } from "./routes.js";
import { webAppLogin } from "./webapp.js";

const body = z.object({ token: z.string().refine(isLoginToken) });

/** Bot orqali kirish va Telegramni bogʻlash. Limit IP boʻyicha. */
export function telegramLoginRoutes(db: Db, env: Env, bot: Bot | null = null) {
  const router = Router();
  const limit = (max: number) =>
    rateLimit({ windowMs: 60_000, limit: max, standardHeaders: "draft-8", legacyHeaders: false, message: { error: "rate_limited" } });

  router.post("/start", limit(10), async (req, res) => {
    res.json(await createLoginToken(db, env, req, res, referrerFrom(req)));
  });

  router.post("/poll", limit(60), async (req, res) => {
    const parsed = body.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, "invalid_input");
    res.json(await pollLoginToken(db, env, req, res, parsed.data.token));
  });

  // Botdagi "Saytga oʻtish" tugmasi: istalgan brauzerda (Telegram ichidagisida ham) ochiladi.
  router.get("/complete", limit(30), async (req, res) => {
    const token = req.query.token;
    res.set("cache-control", "no-store");
    res.set("referrer-policy", "no-referrer");
    const done = isLoginToken(token) && (await completeLogin(db, env, req, res, token));
    if (!done) return res.redirect(`${env.WEB_URL}/login?error=link_expired`);
    void bot?.afterLoginComplete(token as string).catch((e: Error) => console.error("telegram login:", e.name));
    res.redirect(`${env.WEB_URL}/`);
  });

  // Telegram Mini App: imzolangan initData bilan avtomatik kirish. Token javobda: cookie ishlamasa ham sessiya bor.
  // Productionda 30/daqiqa; development da (e2e: bitta IP dan bir daqiqada koʻp Mini App kirishi) koʻproq.
  router.post("/webapp", limit(env.NODE_ENV === "development" ? 300 : 30), async (req, res) => {
    res.set("cache-control", "no-store");
    res.json(await webAppLogin(db, env, req, res, req.body?.initData));
  });

  router.post("/cancel", limit(20), async (req, res) => {
    const parsed = body.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, "invalid_input");
    await cancelLoginToken(db, req, parsed.data.token);
    res.json({ ok: true });
  });

  return router;
}
