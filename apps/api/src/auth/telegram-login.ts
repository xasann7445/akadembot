import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import type { Env } from "../env.js";
import type { Db } from "../db.js";
import { HttpError } from "../lib/errors.js";
import { cancelLoginToken, createLoginToken, isLoginToken, pollLoginToken } from "./login-token.js";
import { referrerFrom } from "./routes.js";

const body = z.object({ token: z.string().refine(isLoginToken) });

/** Bot orqali kirish va Telegramni bogʻlash. Limit IP boʻyicha. */
export function telegramLoginRoutes(db: Db, env: Env) {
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

  router.post("/cancel", limit(20), async (req, res) => {
    const parsed = body.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, "invalid_input");
    await cancelLoginToken(db, req, parsed.data.token);
    res.json({ ok: true });
  });

  return router;
}
