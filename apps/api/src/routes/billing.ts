import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { formatSom, TOPUP_LIMITS, type LedgerDto, type TopUpDto, type TopUpInfoDto } from "@akadembot/shared";
import type { TopUpRequest } from "@prisma/client";
import { requireAuth } from "../auth/session.js";
import { createReceiptTopUp, RECEIPT_MAX } from "../billing/receipt.js";
import { redeemPromo } from "../billing/promo.js";
import { createSmsTopUp, expireStale, SMS_TTL_MS } from "../billing/sms-payments.js";
import type { Db } from "../db.js";
import type { Env } from "../env.js";
import { createStorage } from "../files/storage.js";
import { singleFile } from "../files/upload.js";
import { HttpError } from "../lib/errors.js";
import { parse } from "../lib/validate.js";
import type { Bot } from "../telegram/bot.js";
import type { CardReader } from "../telegram/card-reader.js";

const DEMO_CARD = "8600 0000 0000 0000";

const amountBody = z.object({ amount: z.coerce.number().int().min(TOPUP_LIMITS.min).max(TOPUP_LIMITS.max) });
const promoBody = z.object({ code: z.string().trim().min(2).max(40) });

export const toTopUpDto = (t: TopUpRequest): TopUpDto => ({
  id: t.id,
  amount: t.amount,
  status: t.status,
  note: t.adminNote,
  createdAt: t.createdAt.toISOString(),
  uniqueAmount: t.uniqueAmount,
  expiresAt: t.expiresAt?.toISOString() ?? null,
});

/** Karta sozlanmagan boʻlsa: devda demo raqam, productionda toʻldirish yopiq. */
export function cardInfo(env: Env): TopUpInfoDto {
  const auto = Boolean(env.SMS_WEBHOOK_SECRET);
  if (env.CARD_NUMBER) return { cardNumber: env.CARD_NUMBER, cardHolder: env.CARD_HOLDER ?? null, demo: false, auto };
  const demo = env.NODE_ENV === "development";
  return { cardNumber: demo ? DEMO_CARD : null, cardHolder: null, demo, auto };
}

/** Foydalanuvchiga botda yoziladigan aniq koʻrsatma. */
export const smsInstruction = (base: number, amount: number, card: string | null) =>
  `${amount !== base ? `⚠️ ${formatSom(base)} soʻm hozir boshqa toʻlovda band. Iltimos, ${formatSom(amount)} soʻm tashlang (${SMS_TTL_MS / 60_000} daqiqa ichida).\n\n` : ""}Aynan ${formatSom(amount)} soʻm tashlang, bir soʻm ham kam yoki koʻp emas. ${SMS_TTL_MS / 60_000} daqiqa ichida.${card ? `\n\n💳 ${card}` : ""}`;

export function billingRoutes(db: Db, env: Env, bot: Bot | null = null, reader: Pick<CardReader, "status"> | null = null) {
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

  /**
   * Avtomatik toʻlov ishlaydimi: karta va webhook kaliti sozlangan hamda Telegram akkaunt ulangan boʻlsa.
   * (Faqat lokal ishlab chiqishda akkaunt shart emas: webhookni qoʻlda chaqirib sinash mumkin.)
   */
  const autoAvailable = async () => {
    const info = cardInfo(env);
    if (!info.cardNumber || !info.auto) return false;
    if (env.NODE_ENV === "development") return true;
    return (await reader?.status())?.state === "connected";
  };

  router.get("/topups/config", requireAuth, async (_req, res) => {
    const info = cardInfo(env);
    res.json({
      auto: await autoAvailable(),
      cardNumber: info.cardNumber,
      cardHolder: info.cardHolder,
      supportUrl: env.SUPPORT_TELEGRAM_URL ?? null,
      min: TOPUP_LIMITS.min,
      max: TOPUP_LIMITS.max,
    });
  });

  // Noyob summali toʻlov: SMS kelganda avtomatik tasdiqlanadi (chek yuborish yoʻli zaxira sifatida qoladi).
  router.post("/topups/sms", requireAuth, limiter, async (req, res) => {
    const info = cardInfo(env);
    if (!info.cardNumber) throw new HttpError(503, "topup_unavailable");
    if (!(await autoAvailable())) throw new HttpError(503, "sms_not_configured");
    const { amount } = parse(amountBody, req.body);
    const topUp = await createSmsTopUp(db, req.user!.id, amount);
    void bot?.sendText(req.user!.id, smsInstruction(topUp.amount, topUp.uniqueAmount!, info.cardNumber)).catch(() => {});
    res.status(201).json(toTopUpDto(topUp));
  });

  // Foydalanuvchi oʻz kutilayotgan toʻlovini bekor qiladi: noyob summa boʻshaydi. Tasdiqlangan boʻlsa 409.
  router.post("/topups/:id/cancel", requireAuth, async (req, res) => {
    const where = { id: String(req.params.id), userId: req.user!.id };
    const { count } = await db.topUpRequest.updateMany({ where: { ...where, status: "PENDING" }, data: { status: "CANCELLED" } });
    const row = await db.topUpRequest.findFirst({ where });
    if (!row) throw new HttpError(404, "not_found");
    if (!count && row.status === "APPROVED") throw new HttpError(409, "already_paid");
    res.json(toTopUpDto(row));
  });

  router.get("/topups", requireAuth, async (req, res) => {
    await expireStale(db);
    const rows = await db.topUpRequest.findMany({ where: { userId: req.user!.id }, orderBy: { createdAt: "desc" }, take: 20 });
    res.json(rows.map(toTopUpDto));
  });

  router.post("/topups", requireAuth, limiter, singleFile(RECEIPT_MAX), async (req, res) => {
    const userId = req.user!.id;
    if (!cardInfo(env).cardNumber) throw new HttpError(503, "topup_unavailable");
    const { amount } = parse(amountBody, req.body);
    const file = req.file;
    if (!file) throw new HttpError(400, "invalid_input");
    const topUp = await createReceiptTopUp(db, storage, userId, amount, { name: file.originalname, data: file.buffer });
    // Adminlarga Telegramda xabar: javobni kutdirmaymiz, xato foydalanuvchiga tegmaydi.
    void bot?.notifyTopUp(topUp.id).catch((e: Error) => console.error("telegram topup:", e.name));
    res.status(201).json(toTopUpDto(topUp));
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
      title: r.job?.title ?? r.note ?? null,
      createdAt: r.createdAt.toISOString(),
    }));
    res.json(body);
  });

  return router;
}
