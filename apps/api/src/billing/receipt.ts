import { createHash, randomBytes } from "node:crypto";
import path from "node:path";
import { TOPUP_LIMITS } from "@akadembot/shared";
import type { TopUpRequest } from "@prisma/client";
import type { Db } from "../db.js";
import type { Storage } from "../files/storage.js";
import { sniffType } from "../files/upload.js";
import { HttpError } from "../lib/errors.js";
import { lockUser } from "./ledger.js";
import { attachReceiptToSms } from "./sms-payments.js";

export const RECEIPT_MAX = 5 * 1024 * 1024;
export const RECEIPT_TYPES = ["png", "jpg", "webp", "pdf"];
/** "Chekni botga yuborish" kodi shuncha vaqt amal qiladi. */
export const INTENT_TTL_MS = 30 * 60 * 1000;

export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
export const isIntentCode = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);

/** Chekni saqlaydi va kutilayotgan toʻlov yaratadi (sayt va bot uchun umumiy). */
export async function createReceiptTopUp(
  db: Db,
  storage: Storage,
  userId: string,
  amount: number,
  file: { name: string; data: Buffer },
  within?: (tx: Parameters<Parameters<Db["$transaction"]>[0]>[0], topUp: TopUpRequest) => Promise<unknown>,
): Promise<TopUpRequest> {
  if (file.data.length > RECEIPT_MAX) throw new HttpError(413, "file_too_large");
  const type = sniffType(file.name, file.data);
  if (!type || !RECEIPT_TYPES.includes(type)) throw new HttpError(400, "file_type");
  const receiptPath = await storage.save(path.posix.join("receipts", userId), type, file.data);
  const receiptHash = createHash("sha256").update(file.data).digest("hex");
  try {
    return await db.$transaction(async (tx) => {
      await lockUser(tx, userId);
      // Ochiq SMS toʻlovi boʻlsa chek shunga biriktiriladi (bitta toʻlov — bitta yozuv, yangi pending qoʻshilmaydi).
      const attached = await attachReceiptToSms(tx, userId, amount, { receiptPath, receiptHash });
      if (!attached) {
        const pending = await tx.topUpRequest.count({ where: { userId, status: "PENDING" } });
        if (pending >= TOPUP_LIMITS.maxPending) throw new HttpError(409, "too_many_pending");
      }
      const topUp = attached ?? (await tx.topUpRequest.create({ data: { userId, amount, receiptPath, receiptHash } }));
      await within?.(tx, topUp);
      return topUp;
    });
  } catch (error) {
    await storage.remove(receiptPath).catch(() => {});
    throw error;
  }
}

/** Telegram ulangan foydalanuvchi uchun 30 daqiqalik bir martalik kod. Kodning oʻzi bazada saqlanmaydi. */
export async function createIntent(db: Db, userId: string, amount: number) {
  const account = await db.authAccount.findFirst({ where: { userId, provider: "TELEGRAM" } });
  if (!account) throw new HttpError(409, "telegram_not_linked");
  const code = randomBytes(32).toString("base64url");
  const intent = await db.$transaction(async (tx) => {
    await lockUser(tx, userId);
    const pending = await tx.topUpRequest.count({ where: { userId, status: "PENDING" } });
    const open = await tx.topUpIntent.count({ where: { userId, usedAt: null, expiresAt: { gt: new Date() } } });
    // Kutilayotgan toʻlovlar va hali chek yuborilmagan kodlar birgalikda 3 tadan oshmaydi.
    if (pending + open >= TOPUP_LIMITS.maxPending) throw new HttpError(409, "too_many_pending");
    return tx.topUpIntent.create({
      data: { userId, telegramId: account.providerUserId, amount, codeHash: sha256(code), expiresAt: new Date(Date.now() + INTENT_TTL_MS) },
    });
  });
  return { intent, code };
}

export type IntentStatus = "awaiting" | "reviewing" | "approved" | "rejected" | "expired";

/** Sayt shu holatni polling bilan kuzatadi: chek keldi → tekshirilmoqda → tasdiqlandi. */
export async function intentStatus(db: Db, userId: string, id: string): Promise<{ status: IntentStatus; amount: number; expiresAt: string }> {
  const intent = await db.topUpIntent.findFirst({ where: { id, userId }, include: { topUp: true } });
  if (!intent) throw new HttpError(404, "not_found");
  const { topUp } = intent;
  let status: IntentStatus;
  if (topUp) status = topUp.status === "APPROVED" ? "approved" : topUp.status === "REJECTED" ? "rejected" : "reviewing";
  else status = intent.expiresAt <= new Date() ? "expired" : "awaiting";
  return { status, amount: intent.amount, expiresAt: intent.expiresAt.toISOString() };
}
