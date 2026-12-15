import { createHash } from "node:crypto";
import { TOPUP_LIMITS } from "@akadembot/shared";
import { Prisma, type TopUpRequest } from "@prisma/client";
import type { Db } from "../db.js";
import { HttpError } from "../lib/errors.js";
import { lockUser } from "./ledger.js";
import { parseSms } from "./sms-parse.js";
import { approveTopUp } from "./topup.js";

type Client = Db | Prisma.TransactionClient;

/** SMS orqali toʻlov muddati. */
export const SMS_TTL_MS = 20 * 60 * 1000;
export const SMS_REVIEWER = "SMS (avto)";
/** Noyob summa: avval aynan tarif narxi; band boʻlsa +100, +200 ... eng koʻpi 20 qadam. */
export const AMOUNT_STEP = 100;
export const AMOUNT_MAX_STEPS = 20;

/** Muddati oʻtgan kutilayotgan toʻlovlar "expired" boʻladi. Chek biriktirilganlar (expiresAt null) tegilmaydi. */
export function expireStale(db: Client, now = new Date()) {
  return db.topUpRequest.updateMany({ where: { status: "PENDING", expiresAt: { lt: now } }, data: { status: "EXPIRED" } });
}

const live = (now: Date): Prisma.TopUpRequestWhereInput => ({ status: "PENDING", OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] });

/**
 * Foydalanuvchi uchun kutilayotgan toʻlov. Birinchi soʻragan aynan tarif narxini toʻlaydi; shu summa boshqaning PENDING
 * (muddati oʻtmagan) toʻlovida band boʻlsa narx+100, +200 ... taklif qilinadi. Shu tarifda ochiq toʻlov bor boʻlsa, oʻsha qaytadi.
 * Noyoblik faqat PENDING toʻlovlar orasida (bazada qisman unikal indeks ham bor).
 */
export async function createSmsTopUp(db: Db, userId: string, amount: number): Promise<TopUpRequest> {
  for (let attempt = 0; attempt < 10; attempt++) {
    try {
      return await db.$transaction(async (tx) => {
        await lockUser(tx, userId);
        const now = new Date();
        await expireStale(tx, now);
        const same = await tx.topUpRequest.findFirst({ where: { userId, amount, uniqueAmount: { not: null }, receiptPath: null, ...live(now) } });
        if (same) return same;
        const pending = await tx.topUpRequest.count({ where: { userId, status: "PENDING" } });
        if (pending >= TOPUP_LIMITS.maxPending) throw new HttpError(409, "too_many_pending");
        const taken = new Set(
          (await tx.topUpRequest.findMany({ where: { status: "PENDING", uniqueAmount: { gte: amount, lte: amount + AMOUNT_STEP * AMOUNT_MAX_STEPS } }, select: { uniqueAmount: true } })).map((r) => r.uniqueAmount!),
        );
        let unique: number | null = null;
        for (let step = 0; step <= AMOUNT_MAX_STEPS && unique === null; step++) if (!taken.has(amount + step * AMOUNT_STEP)) unique = amount + step * AMOUNT_STEP;
        if (unique === null) throw new HttpError(409, "amount_busy");
        return tx.topUpRequest.create({ data: { userId, amount, uniqueAmount: unique, expiresAt: new Date(now.getTime() + SMS_TTL_MS) } });
      });
    } catch (error) {
      // Boshqa foydalanuvchi shu summani bir vaqtda olib qoʻydi (unikal indeks): keyingisini tanlaymiz.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" && attempt < 9) continue;
      throw error;
    }
  }
  throw new HttpError(409, "amount_busy");
}

/**
 * Chek kelganda: shu foydalanuvchining ochiq SMS toʻlovi (shu summa, chek yoʻq) boʻlsa, chek shunga biriktiriladi.
 * Shunda bitta toʻlov uchun ikki yozuv boʻlmaydi va avto-tasdiqdan keyin admin yana tasdiqlasa ham pul bir marta tushadi.
 * Muddat olib tashlanadi: admin koʻrib chiqayotganda toʻlov "expired" boʻlib ketmasin.
 */
export async function attachReceiptToSms(tx: Prisma.TransactionClient, userId: string, amount: number, receipt: { receiptPath: string; receiptHash: string }) {
  // SMS allaqachon tasdiqlagan boʻlsa (chek keyin keldi): chek oʻsha yozuvga saqlanadi, yangi kutilayotgan toʻlov ochilmaydi,
  // aks holda admin uni tasdiqlab, bitta toʻlovga ikki marta pul berib yuborishi mumkin.
  const recentlyPaid = await tx.topUpRequest.findFirst({
    where: { userId, amount, status: "APPROVED", smsId: { not: null }, receiptPath: null, paidAt: { gt: new Date(Date.now() - 60 * 60_000) } },
    orderBy: { paidAt: "desc" },
  });
  if (recentlyPaid) {
    await tx.topUpRequest.update({ where: { id: recentlyPaid.id }, data: receipt });
    return tx.topUpRequest.findUniqueOrThrow({ where: { id: recentlyPaid.id } });
  }
  const open = await tx.topUpRequest.findFirst({
    where: { userId, amount, uniqueAmount: { not: null }, receiptPath: null, ...live(new Date()) },
    orderBy: { createdAt: "desc" },
  });
  if (!open) return null;
  // Chek bilan qoʻlda tasdiqlansa, foydalanuvchi aslida oʻtkazishi kerak boʻlgan summa (band boʻlsa +100...) hisoblanadi.
  const { count } = await tx.topUpRequest.updateMany({ where: { id: open.id, status: "PENDING", receiptPath: null }, data: { ...receipt, expiresAt: null, amount: open.uniqueAmount ?? open.amount } });
  return count === 1 ? tx.topUpRequest.findUniqueOrThrow({ where: { id: open.id } }) : null;
}

// ---------- SMS webhook ----------

export interface IncomingSms {
  text: string;
  sender: string | null;
  receivedAt: string | null;
  id: string | null;
}

const pickField = (body: Record<string, unknown>, names: string[]): string | null => {
  const lower = Object.fromEntries(Object.entries(body).map(([k, v]) => [k.toLowerCase().replace(/[_\-\s]/g, ""), v]));
  for (const name of names) {
    const value = lower[name];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }
  return null;
};

/** iOS Shortcuts va Android forwarder ilovalari maydonlarni turlicha nomlaydi. */
export function normalizeSms(input: unknown): IncomingSms | null {
  if (typeof input === "string") return input.trim() ? { text: input.trim().slice(0, 2000), sender: null, receivedAt: null, id: null } : null;
  if (!input || typeof input !== "object") return null;
  const body = input as Record<string, unknown>;
  const text = pickField(body, ["text", "message", "body", "sms", "content", "msg", "smsbody", "messagebody"]);
  if (!text) return null;
  return {
    text: text.slice(0, 2000),
    sender: pickField(body, ["sender", "from", "address", "number", "originatingaddress", "phone"])?.slice(0, 100) ?? null,
    receivedAt: pickField(body, ["receivedat", "received", "date", "timestamp", "time", "sentat", "datetime"])?.slice(0, 60) ?? null,
    id: pickField(body, ["id", "smsid", "messageid", "uid"])?.slice(0, 100) ?? null,
  };
}

/** Takroriy SMS kaliti: id boʻlsa shu, boʻlmasa matn + qabul vaqti xeshi (vaqt yoʻq boʻlsa 1 daqiqalik oraliq). */
export function smsKey(sms: IncomingSms, now = Date.now()) {
  if (sms.id) return `id:${sms.id}`;
  const when = sms.receivedAt ?? `m${Math.floor(now / 60_000)}`;
  return `h:${createHash("sha256").update(`${sms.text}\n${when}`).digest("hex")}`;
}

export type SmsOutcome =
  | { outcome: "duplicate" }
  | { outcome: "expense" }
  | { outcome: "other_card" }
  | { outcome: "unknown"; sms: IncomingSms }
  | { outcome: "paid"; topUpId: string; amount: number }
  | { outcome: "unmatched"; sms: IncomingSms; amount: number; candidates: TopUpRequest[] }
  | { outcome: "ambiguous"; sms: IncomingSms; amount: number; candidates: TopUpRequest[] };

/**
 * SMS ni qayta ishlaydi. Faqat aynan 1 ta kutilayotgan, muddati oʻtmagan toʻlov topilsa avtomatik beriladi:
 * holat oʻzgarishi "status = PENDING" sharti bilan, SMS izi bilan bitta tranzaksiyada (poyga holatida ikki marta bermaydi).
 */
export async function processSms(db: Db, sms: IncomingSms, now = new Date(), opts: { cardLast4?: string } = {}): Promise<SmsOutcome> {
  const key = smsKey(sms, now.getTime());
  try {
    await db.smsEvent.create({ data: { id: key, sender: sms.sender, text: sms.text, outcome: "processing" } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { outcome: "duplicate" };
    throw error;
  }
  const finish = (outcome: string, data: { amount?: number; topUpId?: string } = {}) => db.smsEvent.update({ where: { id: key }, data: { outcome, ...data } });

  const parsed = parseSms(sms.text);
  if (parsed.kind === "expense") {
    await finish("expense");
    return { outcome: "expense" };
  }
  if (parsed.kind === "unknown") {
    await finish("unknown");
    return { outcome: "unknown", sms };
  }

  // Boshqa kartaning xabari: eʼtiborsiz (karta raqami xabarda boʻlsa va sozlangan boʻlsa).
  if (opts.cardLast4 && parsed.last4 && parsed.last4 !== opts.cardLast4) {
    await finish("other_card");
    return { outcome: "other_card" };
  }

  await expireStale(db, now);
  const found = await db.topUpRequest.findMany({ where: { uniqueAmount: parsed.amount, ...live(now) }, take: 3 });
  // Xabar vaqti (daqiqagacha aniq): toʻlov yaratilgandan keyin va muddatidan oldin boʻlsin, aks holda eski xabar qayta ishlatilgan boʻlishi mumkin.
  const matches = parsed.at
    ? found.filter((t) => parsed.at!.getTime() + 59_999 >= t.createdAt.getTime() && (!t.expiresAt || parsed.at!.getTime() <= t.expiresAt.getTime()))
    : found;
  if (matches.length === 1) {
    const target = matches[0]!;
    try {
      await approveTopUp(db, target.id, (tx, t) => tx.smsEvent.update({ where: { id: key }, data: { outcome: "paid", amount: parsed.amount, topUpId: t.id } }), SMS_REVIEWER, { paidAt: now, smsId: key, amount: parsed.amount });
      return { outcome: "paid", topUpId: target.id, amount: parsed.amount };
    } catch (error) {
      // Shu orada boshqa yoʻl bilan (admin/boshqa SMS) yopildi: ikki marta bermaymiz.
      if (!(error instanceof HttpError) || error.code !== "already_reviewed") throw error;
      await finish("unmatched", { amount: parsed.amount });
      return { outcome: "unmatched", sms, amount: parsed.amount, candidates: [] };
    }
  }
  // 0 ta yoki 2+ moslik: pul berilmaydi, admin qoʻlda hal qiladi. Yordam uchun shu summadagi ochiq toʻlovlar koʻrsatiladi.
  const candidates = matches.length
    ? matches
    : await db.topUpRequest.findMany({ where: { amount: parsed.amount, uniqueAmount: { not: null }, ...live(now) }, orderBy: { createdAt: "desc" }, take: 5 });
  const outcome = matches.length > 1 ? "ambiguous" : "unmatched";
  await finish(outcome, { amount: parsed.amount });
  return { outcome, sms, amount: parsed.amount, candidates };
}
