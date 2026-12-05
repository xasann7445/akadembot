import { Router } from "express";
import { z } from "zod";
import type { Env } from "../env.js";
import type { Db } from "../db.js";
import { parse } from "../lib/validate.js";
import { signInWith } from "./accounts.js";
import { DEV_USER_ID } from "./admin.js";
import { referrerFrom } from "./routes.js";
import { startSession } from "./session.js";

const body = z.object({ as: z.string().regex(/^[a-z0-9-]{1,30}$/).optional() });

/**
 * Faqat lokal sinov uchun. app.ts uni NODE_ENV=development boʻlgandagina
 * ulaydi, boshqa muhitda bunday yoʻl umuman mavjud emas.
 * "as" berilsa, alohida (admin boʻlmagan) test foydalanuvchi ochiladi.
 */
export function devAuthRoutes(db: Db, env: Env) {
  const router = Router();
  router.post("/dev", async (req, res) => {
    const { as } = parse(body, req.body ?? {});
    const userId = await signInWith(db, {
      provider: "TELEGRAM",
      providerUserId: as ? `${DEV_USER_ID}:${as}` : DEV_USER_ID,
      name: as ? `Test ${as}` : "Test foydalanuvchi",
    }, undefined, referrerFrom(req));
    await startSession(db, env, req, res, userId);
    res.json({ ok: true });
  });
  return router;
}
