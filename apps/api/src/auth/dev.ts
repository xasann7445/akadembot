import { Router } from "express";
import type { Env } from "../env.js";
import type { Db } from "../db.js";
import { signInWith } from "./accounts.js";
import { startSession } from "./session.js";

/**
 * Faqat lokal sinov uchun. app.ts uni NODE_ENV=development boʻlgandagina
 * ulaydi, boshqa muhitda bunday yoʻl umuman mavjud emas.
 */
export function devAuthRoutes(db: Db, env: Env) {
  const router = Router();
  router.post("/dev", async (req, res) => {
    const userId = await signInWith(db, {
      provider: "TELEGRAM",
      providerUserId: "dev-user",
      name: "Test foydalanuvchi",
    });
    await startSession(db, env, req, res, userId);
    res.json({ ok: true });
  });
  return router;
}
