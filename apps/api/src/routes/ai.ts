import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { findWizard } from "@akadembot/shared";
import { trackedAi, type AiProvider } from "../ai/index.js";
import { suggestTopic } from "../ai/suggest.js";
import { requireAuth } from "../auth/session.js";
import type { Db } from "../db.js";
import { HttpError } from "../lib/errors.js";
import { parse } from "../lib/validate.js";

const body = z.object({
  service: z.string(),
  topic: z.string().trim().min(3).max(200),
  language: z.string().max(10).default("uz"),
  subject: z.string().trim().max(150).optional(),
});

export function aiRoutes(db: Db, ai: AiProvider) {
  const router = Router();
  // Bepul endpoint: suiisteʼmol qilinmasligi uchun foydalanuvchi boʻyicha limit.
  const limit = rateLimit({
    windowMs: 10 * 60_000,
    limit: 30,
    keyGenerator: (req) => req.user!.id,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "rate_limited" },
  });

  router.post("/ai/suggest-topic", requireAuth, limit, async (req, res) => {
    const input = parse(body, req.body);
    if (!findWizard(input.service)) throw new HttpError(400, "invalid_input");
    const tracked = trackedAi(db, ai, { userId: req.user!.id, service: input.service });
    try {
      const { suggestion } = await suggestTopic(tracked, input);
      res.json({ suggestion });
    } catch (error) {
      // Taklif ixtiyoriy: xato boʻlsa foydalanuvchi oʻz mavzusi bilan davom etadi.
      console.error("topic.suggest:", (error as Error).message);
      res.json({ suggestion: null });
    }
  });

  return router;
}
