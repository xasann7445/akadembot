import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { formatSom, TOPUP_LIMITS, type LedgerDto, type TopUpDto, type TopUpInfoDto } from "@akadembot/shared";
import type { TopUpRequest } from "@prisma/client";
import { requireAuth } from "../auth/session.js";
import { createIntent, createReceiptTopUp, intentStatus, RECEIPT_MAX } from "../billing/receipt.js";
import { redeemPromo } from "../billing/promo.js";
import { createSmsTopUp, expireStale, SMS_TTL_MS } from "../billing/sms-payments.js";
import type { Db } from "../db.js";
import type { Env } from "../env.js";
import { createStorage } from "../files/storage.js";
import { singleFile } from "../files/upload.js";
import { HttpError } from "../lib/errors.js";
import { parse } from "../lib/validate.js";
import type { Bot } from "../telegram/bot.js";

const DEMO_CARD = "8600 0000 0000 0000";

const intentBody = z.object({ amount: z.coerce.number().int().min(TOPUP_LIMITS.min).max(TOPUP_LIMITS.max), chat: z.boolean().optional() });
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

  // Noyob summali toʻlov: SMS kelganda avtomatik tasdiqlanadi (chek yuborish yoʻli zaxira sifatida qoladi).
  router.post("/topups/sms", requireAuth, limiter, async (req, res) => {
    const info = cardInfo(env);
    if (!info.cardNumber) throw new HttpError(503, "topup_unavailable");
    if (!info.auto) throw new HttpError(503, "sms_not_configured");
    const { amount } = parse(amountBody, req.body);
    const topUp = await createSmsTopUp(db, req.user!.id, amount);
    void bot?.sendText(req.user!.id, smsInstruction(topUp.amount, topUp.uniqueAmount!, info.cardNumber)).catch(() => {});
    res.status(201).json(toTopUpDto(topUp));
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

  // "Chekni botga yuborish": toʻlov chek kelganda yaratiladi. Kod 30 daqiqa, bir marta, faqat shu Telegram akkaunti uchun.
  router.post("/topups/intent", requireAuth, limiter, async (req, res) => {
    if (!cardInfo(env).cardNumber) throw new HttpError(503, "topup_unavailable");
    if (!bot || !env.TELEGRAM_BOT_USERNAME) throw new HttpError(503, "telegram_not_configured");
    const { amount, chat } = parse(intentBody, req.body);
    const { intent, code } = await createIntent(db, req.user!.id, amount);
    // Mini App: foydalanuvchi allaqachon botda, soʻrov toʻgʻridan-toʻgʻri chatga boradi.
    let sent = false;
    if (chat) {
      const result = await bot.sendReceiptPrompt(intent.telegramId, amount);
      if (result !== "sent") {
        await db.topUpIntent.delete({ where: { id: intent.id } });
        throw new HttpError(409, result === "not_started" ? "telegram_not_started" : "telegram_failed");
      }
      sent = true;
    }
    res.status(201).json({
      id: intent.id,
      amount,
      expiresAt: intent.expiresAt.toISOString(),
      url: `https://t.me/${env.TELEGRAM_BOT_USERNAME}?start=pay_${code}`,
      sent,
    });
  });

  router.get("/topups/intent/:id", requireAuth, async (req, res) => {
    res.json(await intentStatus(db, req.user!.id, String(req.params.id)));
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
