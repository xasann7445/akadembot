import { createHash } from "node:crypto";
import path from "node:path";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { TOPUP_LIMITS, type LedgerDto, type TopUpDto, type TopUpInfoDto } from "@akadembot/shared";
import type { TopUpRequest } from "@prisma/client";
import { requireAuth } from "../auth/session.js";
import { lockUser } from "../billing/ledger.js";
import { redeemPromo } from "../billing/promo.js";
import type { Db } from "../db.js";
import type { Env } from "../env.js";
import { createStorage } from "../files/storage.js";
import { singleFile, sniffType } from "../files/upload.js";
import { HttpError } from "../lib/errors.js";
import { parse } from "../lib/validate.js";
import type { Bot } from "../telegram/bot.js";

const RECEIPT_MAX = 5 * 1024 * 1024;
const RECEIPT_TYPES = ["png", "jpg", "webp", "pdf"];
const DEMO_CARD = "8600 0000 0000 0000";

const amountBody = z.object({ amount: z.coerce.number().int().min(TOPUP_LIMITS.min).max(TOPUP_LIMITS.max) });
const promoBody = z.object({ code: z.string().trim().min(2).max(40) });

export const toTopUpDto = (t: TopUpRequest): TopUpDto => ({
  id: t.id,
  amount: t.amount,
  status: t.status,
  note: t.adminNote,
  createdAt: t.createdAt.toISOString(),
});

/** Karta sozlanmagan boʻlsa: devda demo raqam, productionda toʻldirish yopiq. */
export function cardInfo(env: Env): TopUpInfoDto {
  if (env.CARD_NUMBER) return { cardNumber: env.CARD_NUMBER, cardHolder: env.CARD_HOLDER ?? null, demo: false };
  const demo = env.NODE_ENV === "development";
  return { cardNumber: demo ? DEMO_CARD : null, cardHolder: null, demo };
}

export function billingRoutes(db: Db, env: Env, bot: Bot | null = null) {
  const router = Router();
  const storage = createStorage(env.FILES_DIR);
  const limiter = rateLimit({
    windowMs: 10 * 60_000,
    limit: 10,
    keyGenerator: (req) => req.user!.id,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "rate_limited" },
  });

  router.get("/topup/info", requireAuth, (_req, res) => {
    res.json(cardInfo(env));
  });

  router.get("/topups", requireAuth, async (req, res) => {
    const rows = await db.topUpRequest.findMany({ where: { userId: req.user!.id }, orderBy: { createdAt: "desc" }, take: 20 });
    res.json(rows.map(toTopUpDto));
  });

  router.post("/topups", requireAuth, limiter, singleFile(RECEIPT_MAX), async (req, res) => {
    const userId = req.user!.id;
    if (!cardInfo(env).cardNumber) throw new HttpError(503, "topup_unavailable");
    const { amount } = parse(amountBody, req.body);
    const file = req.file;
    if (!file) throw new HttpError(400, "invalid_input");
    const type = sniffType(file.originalname, file.buffer);
    if (!type || !RECEIPT_TYPES.includes(type)) throw new HttpError(400, "file_type");

    const receiptPath = await storage.save(path.posix.join("receipts", userId), type, file.buffer);
    const receiptHash = createHash("sha256").update(file.buffer).digest("hex");
    try {
      const topUp = await db.$transaction(async (tx) => {
        await lockUser(tx, userId);
        const pending = await tx.topUpRequest.count({ where: { userId, status: "PENDING" } });
        if (pending >= TOPUP_LIMITS.maxPending) throw new HttpError(409, "too_many_pending");
        return tx.topUpRequest.create({ data: { userId, amount, receiptPath, receiptHash } });
      });
      // Adminlarga Telegramda xabar: javobni kutdirmaymiz, xato foydalanuvchiga tegmaydi.
      void bot?.notifyTopUp(topUp.id).catch((e: Error) => console.error("telegram topup:", e.name));
      res.status(201).json(toTopUpDto(topUp));
    } catch (error) {
      await storage.remove(receiptPath).catch(() => {});
      throw error;
    }
  });

  router.post("/promo/redeem", requireAuth, limiter, async (req, res) => {
    const { code } = parse(promoBody, req.body);
    res.json(await redeemPromo(db, req.user!.id, code));
  });

  router.get("/ledger", requireAuth, async (req, res) => {
    const rows = await db.ledgerEntry.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: { job: { select: { title: true } } },
    });
    const body: LedgerDto[] = rows.map((r) => ({
      id: r.id,
      type: r.type,
      amount: r.realDelta + r.bonusDelta,
      title: r.job?.title ?? null,
      createdAt: r.createdAt.toISOString(),
    }));
    res.json(body);
  });

  return router;
}
