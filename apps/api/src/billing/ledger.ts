import type { Prisma } from "@prisma/client";
import type { Db } from "../db.js";
import { HttpError } from "../lib/errors.js";

/**
 * Balans yadrosi. Pul butun soʻmda; har harakat LedgerEntry ga yoziladi.
 *   hold    – ish yaratilganda pul balansdan ushlab qolinadi
 *   capture – ish muvaffaqiyatli tugaganda ushlangan pul yakuniy boʻladi
 *   refund  – xato boʻlsa pul qayerdan olingan boʻlsa, oʻsha yerga qaytadi
 * Hammasi idempotent: holat shartli oʻzgaradi va idempotencyKey takrorlanmaydi.
 */

export function splitCharge(price: number, balance: { realBalance: number; bonusBalance: number }, realOnly = false) {
  // Avval bonus sarflanadi; Premium/PRO faqat asosiy balansdan.
  const paidBonus = realOnly ? 0 : Math.min(price, balance.bonusBalance);
  const paidReal = price - paidBonus;
  return paidReal > balance.realBalance ? null : { paidReal, paidBonus };
}

/** Foydalanuvchi qatorini tranzaksiya oxirigacha qulflaydi. */
export async function lockUser(tx: Prisma.TransactionClient, userId: string) {
  const rows = await tx.$queryRaw<{ realBalance: number; bonusBalance: number }[]>`
    SELECT "realBalance", "bonusBalance" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
  const user = rows[0];
  if (!user) throw new HttpError(404, "not_found");
  return user;
}

/** Tranzaksiya ichida chaqiriladi, ish yozuvi allaqachon yaratilgan boʻlishi kerak. */
export async function holdFunds(
  tx: Prisma.TransactionClient,
  input: { userId: string; jobId: string; price: number; realOnly?: boolean },
) {
  const balance = await lockUser(tx, input.userId);
  const split = splitCharge(input.price, balance, input.realOnly);
  if (!split) throw new HttpError(402, "insufficient_funds");
  await tx.user.update({
    where: { id: input.userId },
    data: { realBalance: { decrement: split.paidReal }, bonusBalance: { decrement: split.paidBonus } },
  });
  await tx.job.update({ where: { id: input.jobId }, data: { ...split, chargeState: "HELD" } });
  await tx.ledgerEntry.create({
    data: {
      userId: input.userId,
      jobId: input.jobId,
      type: "CHARGE",
      realDelta: -split.paidReal,
      bonusDelta: -split.paidBonus,
      idempotencyKey: `hold:${input.jobId}`,
    },
  });
  return split;
}

export async function captureCharge(db: Db | Prisma.TransactionClient, jobId: string): Promise<boolean> {
  const { count } = await db.job.updateMany({ where: { id: jobId, chargeState: "HELD" }, data: { chargeState: "CAPTURED" } });
  return count === 1;
}

/**
 * Pulni qaytaradi. Odatda faqat ushlangan (HELD) pul qaytadi; admin
 * yakunlangan ish uchun ham qaytarishi mumkin (includeCaptured).
 */
export async function refundCharge(
  tx: Prisma.TransactionClient,
  jobId: string,
  options: { includeCaptured?: boolean; note?: string } = {},
): Promise<boolean> {
  const states = options.includeCaptured ? (["HELD", "CAPTURED"] as const) : (["HELD"] as const);
  const { count } = await tx.job.updateMany({
    where: { id: jobId, chargeState: { in: [...states] } },
    data: { chargeState: "REFUNDED" },
  });
  if (count !== 1) return false;
  const job = await tx.job.findUniqueOrThrow({ where: { id: jobId } });
  await tx.user.update({
    where: { id: job.userId },
    data: { realBalance: { increment: job.paidReal }, bonusBalance: { increment: job.paidBonus } },
  });
  await tx.ledgerEntry.create({
    data: {
      userId: job.userId,
      jobId,
      type: "REFUND",
      realDelta: job.paidReal,
      bonusDelta: job.paidBonus,
      idempotencyKey: `refund:${jobId}`,
      note: options.note,
    },
  });
  return true;
}
