import { Router } from "express";
import { z } from "zod";
import { audit } from "../admin/audit.js";
import type { Db } from "../db.js";
import type { Env } from "../env.js";
import { HttpError } from "../lib/errors.js";
import type { CardReader } from "../telegram/card-reader.js";

const phone = z.object({ phone: z.string().trim().transform((v) => v.replace(/[\s()-]/g, "")).pipe(z.string().regex(/^\+\d{9,15}$/)) });
const code = z.object({ code: z.string().trim().regex(/^\d{4,8}$/) });
const password = z.object({ password: z.string().min(1).max(256) });

/**
 * Admin: karta xabarlarini oʻqiydigan Telegram akkaunt. Faqat veb (kod botga yozilsa Telegram uni bekor qiladi).
 * Javoblarda sessiya yoki parol yoʻq. CSRF: umumiy sameOrigin. Productionda faqat HTTPS sayt (WEB_URL).
 */
export function tgAccountRoutes(db: Db, env: Env, reader: CardReader) {
  const router = Router();
  const parse = <T>(schema: z.ZodType<T>, body: unknown) => {
    const r = schema.safeParse(body);
    if (!r.success) throw new HttpError(400, "invalid_input");
    return r.data;
  };

  router.use((req, _res, next) => {
    if (env.NODE_ENV === "production" && !env.WEB_URL.startsWith("https://")) throw new HttpError(400, "https_required");
    next();
  });

  router.get("/", async (_req, res) => {
    res.json(await reader.status());
  });

  router.post("/login/phone", async (req, res) => {
    await reader.startLogin(parse(phone, req.body).phone);
    res.json(await reader.status());
  });

  router.post("/login/code", async (req, res) => {
    const result = await reader.submitCode(parse(code, req.body).code);
    if (result === "ok") await audit(db, req.user!.id, "tg.connect", null);
    res.json(await reader.status());
  });

  router.post("/login/password", async (req, res) => {
    await reader.submitPassword(parse(password, req.body).password);
    await audit(db, req.user!.id, "tg.connect", null);
    res.json(await reader.status());
  });

  router.delete("/login", async (_req, res) => {
    await reader.cancel();
    res.json(await reader.status());
  });

  router.delete("/", async (req, res) => {
    await reader.disconnect();
    await audit(db, req.user!.id, "tg.disconnect", null);
    res.json(await reader.status());
  });

  return router;
}
