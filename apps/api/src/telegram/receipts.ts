import { formatSom } from "@akadembot/shared";
import { createReceiptTopUp, isIntentCode, RECEIPT_MAX, sha256 } from "../billing/receipt.js";
import type { Db } from "../db.js";
import type { Env } from "../env.js";
import type { Storage } from "../files/storage.js";
import { HttpError } from "../lib/errors.js";
import type { Call, TgUser } from "./topups.js";

export interface ReceiptMessage {
  chat: { id: number; type: string };
  from?: TgUser;
  photo?: { file_id: string; file_size?: number }[];
  document?: { file_id: string; file_name?: string; mime_type?: string; file_size?: number };
}

export const hasReceiptFile = (m: { photo?: unknown[]; document?: unknown }) => Boolean(m.photo?.length || m.document);

const STALE = "Bu havola eskirgan yoki allaqachon ishlatilgan. Saytda toʻlov sahifasidan «Chekni botga yuborish» tugmasini qayta bosing.";
const NO_INTENT = "Avval saytda toʻlov summasini tanlab, «Chekni botga yuborish» tugmasini bosing. Shundan keyin chekni shu yerga yuboring.";
const som = (n: number) => `${formatSom(n)} soʻm`;
export const receiptPrompt = (amount: number) => `💳 ${som(amount)} toʻlov uchun chek rasmini (yoki PDF) shu yerga yuboring`;

/** "Chekni botga yuborish": botga kelgan chek rasmi yoki PDF ni toʻlovga biriktiradi. */
export function receiptTelegram(
  db: Db,
  env: Env,
  call: Call,
  storage: Storage,
  fetcher: typeof fetch,
  notifyTopUp: (id: string) => Promise<unknown>,
) {
  const reply = (chatId: number | string, text: string) => call("sendMessage", { chat_id: chatId, text });

  /** Mini App: foydalanuvchining chatiga soʻrov yuboradi. */
  async function sendPrompt(telegramId: string, amount: number): Promise<"sent" | "not_started" | "failed"> {
    try {
      const res = await reply(telegramId, receiptPrompt(amount));
      if (res.ok) return "sent";
      return res.status === 403 || /chat not found/i.test(res.description ?? "") ? "not_started" : "failed";
    } catch (error) {
      console.error("telegram receipt prompt:", (error as Error).name);
      return "failed";
    }
  }

  /** /start pay_KOD: kod toʻgʻri va shu foydalanuvchiniki boʻlsa, chek soʻraladi. */
  async function handleStart(code: string, chatId: number, from: TgUser) {
    const intent = isIntentCode(code) ? await db.topUpIntent.findUnique({ where: { codeHash: sha256(code) } }) : null;
    // Boshqa odamning kodi ham "eskirgan" deb javob beriladi: kod mavjudligi sezdirilmaydi.
    if (!intent || intent.usedAt || intent.expiresAt <= new Date() || intent.telegramId !== String(from.id)) {
      await reply(chatId, STALE);
      return;
    }
    await reply(chatId, receiptPrompt(intent.amount));
  }

  async function download(message: ReceiptMessage): Promise<{ name: string; data: Buffer } | "too_large" | null> {
    const photo = message.photo?.at(-1);
    const doc = message.document;
    const fileId = photo?.file_id ?? doc?.file_id;
    const size = photo?.file_size ?? doc?.file_size ?? 0;
    if (!fileId) return null;
    if (size > RECEIPT_MAX) return "too_large";
    const info = await call("getFile", { file_id: fileId });
    const filePath = (info.result as { file_path?: string; file_size?: number } | undefined)?.file_path;
    if (!info.ok || !filePath) return null;
    const res = await fetcher(`https://api.telegram.org/file/bot${env.TELEGRAM_BOT_TOKEN}/${filePath}`, { signal: AbortSignal.timeout(60_000) });
    if (!res.ok) return null;
    const data = Buffer.from(await res.arrayBuffer());
    if (data.length > RECEIPT_MAX) return "too_large";
    return { name: doc?.file_name ?? filePath.split("/").pop() ?? "chek", data };
  }

  /** Chatga kelgan rasm yoki PDF: eng oxirgi ochiq kodga biriktiriladi va adminlarga ✅/❌ xabari ketadi. */
  async function handleReceipt(message: ReceiptMessage) {
    const from = message.from;
    if (!from || message.chat.type !== "private") return;
    const telegramId = String(from.id);
    const intent = await db.topUpIntent.findFirst({
      where: { telegramId, usedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
    });
    if (!intent) {
      await reply(message.chat.id, NO_INTENT);
      return;
    }
    // Kod bir marta ishlatiladi: avval band qilinadi, chek qabul qilinmasa qaytariladi.
    const claimed = await db.topUpIntent.updateMany({ where: { id: intent.id, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
    if (claimed.count === 0) {
      await reply(message.chat.id, STALE);
      return;
    }
    const release = () => db.topUpIntent.updateMany({ where: { id: intent.id, topUpId: null }, data: { usedAt: null } });
    try {
      const file = await download(message);
      if (file === "too_large") {
        await release();
        await reply(message.chat.id, "Fayl 5 MB dan katta. Kichikroq rasm yoki PDF yuboring.");
        return;
      }
      if (!file) {
        await release();
        await reply(message.chat.id, "Faylni olib boʻlmadi. Qayta yuboring.");
        return;
      }
      const topUp = await createReceiptTopUp(db, storage, intent.userId, intent.amount, file, (tx, created) =>
        tx.topUpIntent.update({ where: { id: intent.id }, data: { topUpId: created.id } }),
      );
      void notifyTopUp(topUp.id).catch((e: Error) => console.error("telegram topup:", e.name));
      await reply(message.chat.id, "✅ Chek qabul qilindi, tekshirilmoqda");
    } catch (error) {
      await release();
      if (error instanceof HttpError && error.code === "file_type") {
        await reply(message.chat.id, "Faqat rasm (JPG, PNG, WEBP) yoki PDF yuboring.");
      } else if (error instanceof HttpError && error.code === "too_many_pending") {
        await reply(message.chat.id, "Kutilayotgan toʻlovlar soni chegaradan oshdi. Avvalgilari tekshirilgach qayta urinib koʻring.");
      } else {
        console.error("telegram receipt:", (error as Error).name);
        await reply(message.chat.id, "Chekni qabul qilib boʻlmadi. Birozdan keyin qayta yuboring.");
      }
    }
  }

  return { sendPrompt, handleStart, handleReceipt };
}
