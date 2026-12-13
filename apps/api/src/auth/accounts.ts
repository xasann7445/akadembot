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

/** Yangi foydalanuvchi yaratilganda chaqiriladi (bot adminga xabar yuboradi). Xatosi kirishga taʼsir qilmaydi. */
type CreatedHook = (e: { userId: string; identity: ExternalIdentity }) => Promise<void>;
let onCreated: CreatedHook | null = null;
export const setUserCreatedHook = (fn: CreatedHook | null) => {
  onCreated = fn;
};

/**
 * Tashqi hisob boʻyicha foydalanuvchini topadi, bogʻlaydi yoki yaratadi.
 * currentUserId berilsa, hisob oʻsha foydalanuvchiga bogʻlanadi.
 * referrerId faqat yangi foydalanuvchi yaratilganda hisobga olinadi.
 */
export async function signInWith(
  db: Db,
  identity: ExternalIdentity,
  currentUserId?: string,
  referrerId?: string,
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

    const created = await db.$transaction(async (tx) => {
      const bonus = await getSetting(tx, "signup.bonus");
      // Telegram orqali kelganda taklif botdagi /start dan ham olinadi.
      const invitedBy =
        referrerId ?? (provider === "TELEGRAM" ? (await tx.botUser.findUnique({ where: { telegramId: providerUserId } }))?.referrerId : undefined);
      const referrer = invitedBy ? await tx.user.findUnique({ where: { id: invitedBy }, select: { id: true } }) : null;
      const user = await tx.user.create({
        data: {
          referrerId: referrer?.id,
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
    // Faqat yozuv haqiqatan yangi yaratilganda (parallel poyga P2002 ga tushadi): fonda, kutilmaydi.
    void onCreated?.({ userId: created, identity }).catch((e: Error) => console.error("yangi foydalanuvchi xabari:", e.name));
    return created;
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
    // Parallel soʻrov hisobni oldinroq yaratib boʻldi.
    const raced = await db.authAccount.findUnique({ where });
    if (raced && (!currentUserId || raced.userId === currentUserId)) return raced.userId;
    // Foydalanuvchida shu turdagi boshqa hisob allaqachon bogʻlangan.
    throw new HttpError(409, "provider_already_linked");
  }
}
