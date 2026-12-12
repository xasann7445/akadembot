import type { Prisma } from "@prisma/client";
import { HttpError } from "../lib/errors.js";

/** Bir vaqtda bitta ish uchun bitta oʻzgartirish/yuborish (shablon almashtirish, tahrir, Telegramga yuborish). */
export const busy = new Set<string>();

/**
 * Qator qulfi bilan tekshiruv: fayl yetkazilgan (`deliveredAt`) boʻlsa shablon va tahrir qotadi.
 * Tranzaksiya ichida chaqiriladi: yuborish bilan bir vaqtda kelsa, faqat bittasi yutadi.
 */
export async function assertNotDelivered(tx: Prisma.TransactionClient, jobId: string): Promise<void> {
  const rows = await tx.$queryRaw<{ deliveredAt: Date | null }[]>`SELECT "deliveredAt" FROM "Job" WHERE id = ${jobId} FOR UPDATE`;
  if (rows[0]?.deliveredAt) throw new HttpError(409, "template_locked");
}
