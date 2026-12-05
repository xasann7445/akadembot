import { Prisma, type AuthProvider } from "@prisma/client";
import type { Db } from "../db.js";
import { HttpError } from "../lib/errors.js";
import { getSetting } from "../lib/settings.js";

export interface ExternalIdentity {
  provider: AuthProvider;
  providerUserId: string;
  name: string;
  avatarUrl?: string;
  username?: string;
  email?: string;
}

/**
 * Tashqi hisob boʻyicha foydalanuvchini topadi, bogʻlaydi yoki yaratadi.
 * currentUserId berilsa, hisob oʻsha foydalanuvchiga bogʻlanadi.
 */
export async function signInWith(
  db: Db,
  identity: ExternalIdentity,
  currentUserId?: string,
): Promise<string> {
  const { provider, providerUserId, name, avatarUrl, username, email } = identity;
  const where = { provider_providerUserId: { provider, providerUserId } };

  const existing = await db.authAccount.findUnique({ where });
  if (existing) {
    if (currentUserId && existing.userId !== currentUserId) {
      throw new HttpError(409, "account_taken");
    }
    await db.authAccount.update({ where, data: { username, email } });
    return existing.userId;
  }

  try {
    if (currentUserId) {
      await db.authAccount.create({
        data: { userId: currentUserId, provider, providerUserId, username, email },
      });
      return currentUserId;
    }

    return await db.$transaction(async (tx) => {
      const bonus = await getSetting(tx, "signup.bonus");
      const user = await tx.user.create({
        data: {
          name,
          avatarUrl,
          bonusBalance: bonus,
          accounts: { create: { provider, providerUserId, username, email } },
        },
      });
      await tx.ledgerEntry.create({
        data: {
          userId: user.id,
          type: "SIGNUP_BONUS",
          bonusDelta: bonus,
          idempotencyKey: `signup:${user.id}`,
        },
      });
      return user.id;
    });
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
    // Parallel soʻrov hisobni oldinroq yaratib boʻldi.
    const raced = await db.authAccount.findUnique({ where });
    if (raced && (!currentUserId || raced.userId === currentUserId)) return raced.userId;
    // Foydalanuvchida shu turdagi boshqa hisob allaqachon bogʻlangan.
    throw new HttpError(409, "provider_already_linked");
  }
}
