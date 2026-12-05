import { Prisma, type PromoCode } from "@prisma/client";
import type { Db } from "../db.js";
import { HttpError } from "../lib/errors.js";
import { lockUser } from "./ledger.js";

export const normalizeCode = (code: string) => code.trim().toUpperCase();

export async function redeemPromo(db: Db, userId: string, input: string) {
  const code = normalizeCode(input);
  try {
    return await db.$transaction(async (tx) => {
      // Qator qulflanadi: limit parallel soʻrovlarda ham oshib ketmaydi.
      const rows = await tx.$queryRaw<PromoCode[]>`SELECT * FROM "PromoCode" WHERE "code" = ${code} FOR UPDATE`;
      const promo = rows[0];
      if (!promo || !promo.active) throw new HttpError(404, "promo_invalid");
      if (promo.expiresAt && promo.expiresAt.getTime() < Date.now()) throw new HttpError(409, "promo_expired");
      if (await tx.promoRedemption.findUnique({ where: { promoId_userId: { promoId: promo.id, userId } } })) {
        throw new HttpError(409, "promo_used");
      }
      if (promo.maxUses !== null && promo.usedCount >= promo.maxUses) throw new HttpError(409, "promo_exhausted");

      await lockUser(tx, userId);
      const redemption = await tx.promoRedemption.create({
        data: { promoId: promo.id, userId, appliedAt: promo.kind === "AMOUNT" ? new Date() : null },
      });
      await tx.promoCode.update({ where: { id: promo.id }, data: { usedCount: { increment: 1 } } });
      if (promo.kind === "AMOUNT") {
        await tx.user.update({ where: { id: userId }, data: { bonusBalance: { increment: promo.amount } } });
        await tx.ledgerEntry.create({
          data: { userId, type: "PROMO", bonusDelta: promo.amount, idempotencyKey: `promo:${redemption.id}`, note: promo.code },
        });
      }
      return { kind: promo.kind, value: promo.amount };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new HttpError(409, "promo_used");
    throw error;
  }
}
