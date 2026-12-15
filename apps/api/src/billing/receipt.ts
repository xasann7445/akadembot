import { createHash } from "node:crypto";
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

export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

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
