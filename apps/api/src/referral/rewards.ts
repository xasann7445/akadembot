import type { Prisma, TopUpRequest } from "@prisma/client";
import { getSetting } from "../lib/settings.js";
import { notify } from "../notify/index.js";

type Tx = Prisma.TransactionClient;

/** Referal bonusi bonus balansga tushadi; kalit takroran berilishini oldini oladi. */
async function reward(tx: Tx, inviterId: string, amount: number, key: string, kind: "referralFirstJob" | "referralPercent") {
  if (amount <= 0) return;
  if (await tx.ledgerEntry.findUnique({ where: { idempotencyKey: key } })) return;
  await tx.user.update({ where: { id: inviterId }, data: { bonusBalance: { increment: amount } } });
  await tx.ledgerEntry.create({ data: { userId: inviterId, type: "REFERRAL", bonusDelta: amount, idempotencyKey: key } });
  await notify(tx, inviterId, kind, { amount }, "/profile");
}

/** Taklif qilingan doʻst birinchi ishini olganda. */
export async function rewardFirstJob(tx: Tx, friendId: string) {
  const friend = await tx.user.findUnique({ where: { id: friendId }, select: { referrerId: true } });
  if (!friend?.referrerId) return;
  await reward(tx, friend.referrerId, await getSetting(tx, "referral.inviterBonus"), `referral:first:${friendId}`, "referralFirstJob");
}

/** Doʻst balansini toʻldirganda foiz (roʻyxatdan oʻtgandan boshlab N oy). */
export async function rewardTopUp(tx: Tx, topUp: TopUpRequest) {
  const friend = await tx.user.findUnique({ where: { id: topUp.userId }, select: { referrerId: true, createdAt: true } });
  if (!friend?.referrerId) return;
  const until = new Date(friend.createdAt);
  until.setMonth(until.getMonth() + (await getSetting(tx, "referral.months")));
  if (Date.now() > until.getTime()) return;
  const percent = await getSetting(tx, "referral.percent");
  await reward(tx, friend.referrerId, Math.floor((topUp.amount * percent) / 100), `referral:topup:${topUp.id}`, "referralPercent");
}
