import type { Prisma, TopUpRequest } from "@prisma/client";
import { rewardTopUp } from "../referral/rewards.js";
import type { Db } from "../db.js";
import { HttpError } from "../lib/errors.js";
import { notify } from "../notify/index.js";
import { lockUser } from "./ledger.js";

/** Shu tranzaksiyada bajariladigan qoʻshimcha yozuv (audit). */
type From = ("PENDING" | "EXPIRED")[];
type Within = (tx: Prisma.TransactionClient, topUp: TopUpRequest) => Promise<unknown>;

/** Faqat kutilayotgan soʻrov holati oʻzgaradi: ikki marta bosilsa pul ikki marta tushmaydi. */
async function review(tx: Prisma.TransactionClient, id: string, from: From, data: { status: "APPROVED" | "REJECTED"; adminNote?: string; reviewedBy?: string; paidAt?: Date; smsId?: string; amount?: number }) {
  const { count } = await tx.topUpRequest.updateMany({
    where: { id, status: { in: from } },
    data: { ...data, reviewedAt: new Date() },
  });
  if (count !== 1) throw new HttpError(409, "already_reviewed");
  return tx.topUpRequest.findUniqueOrThrow({ where: { id } });
}

/** Foizli promokod keyingi tasdiqlangan toʻlovga bir marta qoʻllanadi. */
async function applyPercentPromo(tx: Prisma.TransactionClient, topUp: TopUpRequest) {
  const redemption = await tx.promoRedemption.findFirst({
    where: { userId: topUp.userId, appliedAt: null, promo: { kind: "PERCENT" } },
    orderBy: { createdAt: "asc" },
    include: { promo: true },
  });
  if (!redemption) return;
  const bonus = Math.floor((topUp.amount * redemption.promo.amount) / 100);
  await tx.promoRedemption.update({ where: { id: redemption.id }, data: { appliedAt: new Date() } });
  if (bonus <= 0) return;
  await tx.user.update({ where: { id: topUp.userId }, data: { bonusBalance: { increment: bonus } } });
  await tx.ledgerEntry.create({
    data: { userId: topUp.userId, type: "PROMO", bonusDelta: bonus, idempotencyKey: `promo:${redemption.id}`, note: redemption.promo.code },
  });
  await notify(tx, topUp.userId, "promoApplied", { amount: bonus }, "/balance");
}

/** extra: SMS/Telegram orqali avto-tasdiq (paidAt, smsId, amount = haqiqiy tushgan summa, balansga shu qoʻshiladi). Qoʻlda tasdiqlash oʻzgarmaydi. */
export function approveTopUp(db: Db, id: string, within?: Within, reviewer?: string, extra?: { paidAt: Date; smsId: string; amount: number }, from: From = ["PENDING"]) {
  return db.$transaction(async (tx) => {
    const topUp = await review(tx, id, from, { status: "APPROVED", reviewedBy: reviewer, ...extra });
    await lockUser(tx, topUp.userId);
    await tx.user.update({ where: { id: topUp.userId }, data: { realBalance: { increment: topUp.amount } } });
    await tx.ledgerEntry.create({
      data: { userId: topUp.userId, type: "TOPUP", realDelta: topUp.amount, idempotencyKey: `topup:${topUp.id}` },
    });
    await notify(tx, topUp.userId, "topUpApproved", { amount: topUp.amount }, "/balance");
    await applyPercentPromo(tx, topUp);
    await rewardTopUp(tx, topUp);
    await within?.(tx, topUp);
    return topUp;
  });
}

export function rejectTopUp(db: Db, id: string, reason: string, within?: Within, reviewer?: string) {
  return db.$transaction(async (tx) => {
    const topUp = await review(tx, id, ["PENDING"], { status: "REJECTED", adminNote: reason, reviewedBy: reviewer });
    await notify(tx, topUp.userId, "topUpRejected", { amount: topUp.amount, reason }, "/balance");
    await within?.(tx, topUp);
    return topUp;
  });
}
