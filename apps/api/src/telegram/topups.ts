import path from "node:path";
import type { TopUpRequest } from "@prisma/client";
import { formatSom } from "@akadembot/shared";
import { audit } from "../admin/audit.js";
import { can, type Roles } from "../auth/roles.js";
import type { SmsOutcome } from "../billing/sms-payments.js";
import { approveTopUp, rejectTopUp } from "../billing/topup.js";
import type { Db } from "../db.js";
import type { Storage } from "../files/storage.js";

export type Call = (method: string, body: FormData | object, timeoutMs?: number) => Promise<{ ok: boolean; result?: unknown; description?: string; status: number }>;

export interface TgUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
}

export interface TgCallback {
  id: string;
  data?: string;
  from: TgUser;
  message?: { message_id: number; chat: { id: number } };
}

const REASONS: Record<string, string> = { r1: "Chek notoʻgʻri", r2: "Pul kelmadi", r3: "Summa mos emas" };
const PROMPT_TTL_MS = 10 * 60 * 1000;
const CALLBACK = /^tp:(ok|no|bk|r[1-4]):([a-z0-9]{20,40})$/;
const som = (n: number) => `${formatSom(n)} soʻm`;

/** Toshkent vaqti: 06.12.2026 09:41 */
export const tashkentTime = (date: Date) =>
  new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Tashkent", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false })
    .format(date)
    .replace(", ", " ");

const fullName = (u: TgUser) => [u.first_name, u.last_name].filter(Boolean).join(" ") || (u.username ? `@${u.username}` : String(u.id));

const mainKeyboard = (id: string) => ({
  inline_keyboard: [[{ text: "✅ Tasdiqlash", callback_data: `tp:ok:${id}` }, { text: "❌ Bekor qilish", callback_data: `tp:no:${id}` }]],
});

const reasonKeyboard = (id: string) => ({
  inline_keyboard: [
    [{ text: REASONS.r1!, callback_data: `tp:r1:${id}` }, { text: REASONS.r2!, callback_data: `tp:r2:${id}` }],
    [{ text: REASONS.r3!, callback_data: `tp:r3:${id}` }, { text: "Boshqa", callback_data: `tp:r4:${id}` }],
    [{ text: "↩️ Orqaga", callback_data: `tp:bk:${id}` }],
  ],
});

/** Qoʻlda karta toʻlovlarini Telegram orqali tasdiqlash. */
export function topUpTelegram(db: Db, roles: Roles, call: Call, storage: Storage) {
  const isAdmin = async (telegramId: number | string) => can(await roles.of(String(telegramId)), "payments");

  async function caption(topUp: TopUpRequest): Promise<string> {
    const user = await db.user.findUniqueOrThrow({ where: { id: topUp.userId }, include: { accounts: true } });
    const contact =
      user.accounts.find((a) => a.provider === "TELEGRAM" && a.username)?.username?.replace(/^/, "@") ??
      user.accounts.find((a) => a.email)?.email ??
      "—";
    return [
      `💰 Yangi toʻlov #${topUp.id}`,
      `👤 ${user.name} (${contact})`,
      `🆔 User ID: ${user.id}`,
      `💵 Summa: ${som(topUp.amount)}`,
      `💳 Hozirgi balans: ${som(user.realBalance + user.bonusBalance)}`,
      `🕐 ${tashkentTime(topUp.createdAt)}`,
    ].join("\n");
  }

  /** Bitta adminga chek va tugmalar bilan xabar yuboradi; xabar manzili saqlanadi. */
  async function sendToAdmin(chatId: string, topUp: TopUpRequest) {
    const text = await caption(topUp);
    const markup = JSON.stringify(mainKeyboard(topUp.id));
    const data = topUp.receiptPath ? await storage.read(topUp.receiptPath).catch(() => null) : null;
    const extension = topUp.receiptPath ? path.extname(topUp.receiptPath).slice(1) : "";
    const attach = (field: "photo" | "document") => {
      const form = new FormData();
      form.append("chat_id", chatId);
      form.append("caption", text);
      form.append("reply_markup", markup);
      form.append(field, new Blob([new Uint8Array(data!)]), `chek.${extension}`);
      return form;
    };

    let media = true;
    let sent = data && extension !== "pdf" ? await call("sendPhoto", attach("photo")) : null;
    if (!sent?.ok && data) sent = await call("sendDocument", attach("document"));
    if (!sent?.ok) {
      media = false;
      sent = await call("sendMessage", { chat_id: chatId, text: data ? text : `${text}\n\n(chek yoʻq)`, reply_markup: mainKeyboard(topUp.id) });
    }
    if (!sent.ok) return false;
    const messageId = (sent.result as { message_id: number }).message_id;
    await db.topUpMessage.create({ data: { topUpId: topUp.id, chatId, messageId, caption: text, media } });
    return true;
  }

  /** Yangi toʻlov: har bir adminga. */
  async function notifyTopUp(topUpId: string) {
    const topUp = await db.topUpRequest.findUnique({ where: { id: topUpId } });
    if (!topUp || topUp.status !== "PENDING") return;
    for (const chatId of await roles.idsWith("payments")) {
      // Bot bilan hali yozishmagan admin 403 oladi, qolganlarga yuboriladi.
      await sendToAdmin(chatId, topUp).catch((e: Error) => console.error("telegram topup:", e.name));
    }
  }

  const statusLine = (t: TopUpRequest) =>
    t.status === "APPROVED"
      ? `✅ Tasdiqlandi — ${t.smsId ? "SMS orqali avto" : (t.reviewedBy ?? "admin")}, ${tashkentTime(t.reviewedAt ?? new Date())}`
      : `❌ Bekor qilindi — ${t.reviewedBy ?? "admin"}, sabab: ${t.adminNote ?? "—"}`;

  /** Ko'rib chiqilgandan keyin: hamma adminlardagi xabarlar tahrirlanadi, foydalanuvchiga xabar ketadi. */
  async function afterReview(topUpId: string, notifyUser = true) {
    const topUp = await db.topUpRequest.findUnique({ where: { id: topUpId }, include: { messages: true } });
    if (!topUp || topUp.status === "PENDING") return;
    for (const m of topUp.messages) {
      const text = `${m.caption}\n\n${statusLine(topUp)}`;
      const body = m.media
        ? { method: "editMessageCaption", payload: { caption: text } }
        : { method: "editMessageText", payload: { text } };
      await call(body.method, { chat_id: m.chatId, message_id: m.messageId, ...body.payload, reply_markup: { inline_keyboard: [] } }).catch(() => {});
    }
    if (!notifyUser) return;
    const account = await db.authAccount.findFirst({ where: { userId: topUp.userId, provider: "TELEGRAM" } });
    if (!account) return;
    const text =
      topUp.status === "APPROVED" && topUp.smsId
        ? `To'lov qabul qilindi ✅\nBalansingizga ${som(topUp.amount)} qoʻshildi.`
        : topUp.status === "APPROVED"
        ? `✅ Toʻlovingiz tasdiqlandi. Balansingizga ${som(topUp.amount)} qoʻshildi.`
        : `❌ Toʻlovingiz rad etildi. Sabab: ${topUp.adminNote ?? "—"}`;
    await call("sendMessage", { chat_id: account.providerUserId, text }).catch(() => {});
  }

  /** Telegram orqali rad etish yoki tasdiqlash. Takroriy bosish xato bermaydi, faqat ogohlantiradi. */
  async function review(admin: TgUser, topUpId: string, action: { approve: true } | { reason: string }): Promise<"done" | "already" | "own"> {
    const name = fullName(admin);
    const account = await db.authAccount.findFirst({ where: { provider: "TELEGRAM", providerUserId: String(admin.id) } });
    // Kichik admin oʻz toʻlovini oʻzi tasdiqlay olmaydi.
    if ("approve" in action && account && (await roles.of(String(admin.id)))?.role !== "owner") {
      const own = await db.topUpRequest.count({ where: { id: topUpId, userId: account.userId } });
      if (own) return "own";
    }
    const log = (tx: Parameters<typeof audit>[0], t: TopUpRequest) =>
      account ? audit(tx, account.userId, "reason" in action ? "topup.reject" : "topup.approve", t.id, { amount: t.amount, userId: t.userId, via: "telegram" }) : Promise.resolve();
    try {
      if ("approve" in action) await approveTopUp(db, topUpId, log, name);
      else await rejectTopUp(db, topUpId, action.reason, log, name);
    } catch (error) {
      if ((error as { code?: string }).code === "already_reviewed") return "already";
      throw error;
    }
    await afterReview(topUpId);
    return "done";
  }

  async function alert(query: TgCallback, text: string, show = true) {
    await call("answerCallbackQuery", { callback_query_id: query.id, text, show_alert: show });
  }

  async function handleButton(query: TgCallback) {
    const match = query.data?.match(CALLBACK);
    if (!match) return;
    const [, action, topUpId] = match as unknown as [string, string, string];
    if (!(await isAdmin(query.from.id))) return alert(query, "Ruxsat yoʻq");

    const topUp = await db.topUpRequest.findUnique({ where: { id: topUpId } });
    const chat = query.message?.chat.id;
    const messageId = query.message?.message_id;
    if (!topUp || topUp.status !== "PENDING") {
      await alert(query, "Bu toʻlov allaqachon koʻrib chiqilgan");
      // Xabar eskirgan boʻlsa, uni ham yangilab qoʻyamiz.
      if (topUp) await afterReview(topUpId, false).catch(() => {});
      return;
    }
    const setKeyboard = (markup: object) =>
      chat && messageId ? call("editMessageReplyMarkup", { chat_id: chat, message_id: messageId, reply_markup: markup }) : Promise.resolve();

    if (action === "ok") {
      const result = await review(query.from, topUpId, { approve: true });
      if (result === "own") return alert(query, "Oʻz toʻlovingizni oʻzingiz tasdiqlay olmaysiz");
      return alert(query, result === "done" ? "Tasdiqlandi" : "Bu toʻlov allaqachon koʻrib chiqilgan", result === "already");
    }
    if (action === "no") {
      await setKeyboard(reasonKeyboard(topUpId));
      return call("answerCallbackQuery", { callback_query_id: query.id });
    }
    if (action === "bk") {
      await setKeyboard(mainKeyboard(topUpId));
      return call("answerCallbackQuery", { callback_query_id: query.id });
    }
    if (action === "r4") {
      await db.topUpPrompt.upsert({
        where: { adminTelegramId: String(query.from.id) },
        create: { adminTelegramId: String(query.from.id), topUpId },
        update: { topUpId, createdAt: new Date() },
      });
      await call("answerCallbackQuery", { callback_query_id: query.id });
      if (chat) await call("sendMessage", { chat_id: chat, text: `#${topUpId}: rad etish sababini matn bilan yozing. Bekor qilish: /cancel` });
      return;
    }
    const result = await review(query.from, topUpId, { reason: REASONS[action]! });
    return alert(query, result === "done" ? "Bekor qilindi" : "Bu toʻlov allaqachon koʻrib chiqilgan", result === "already");
  }

  /** Admin "Boshqa" ni tanlagan boʻlsa, keyingi matn rad etish sababi. true: xabar ishlatildi. */
  async function handleReasonText(admin: TgUser, chatId: number, text: string): Promise<boolean> {
    if (!(await isAdmin(admin.id))) return false;
    const prompt = await db.topUpPrompt.findUnique({ where: { adminTelegramId: String(admin.id) } });
    if (!prompt) return false;
    if (text.trim() === "/cancel" || Date.now() - prompt.createdAt.getTime() > PROMPT_TTL_MS) {
      await db.topUpPrompt.delete({ where: { adminTelegramId: prompt.adminTelegramId } });
      await call("sendMessage", { chat_id: chatId, text: "Bekor qilindi." });
      return text.trim() === "/cancel";
    }
    if (text.startsWith("/")) return false;
    const reason = text.trim().slice(0, 300);
    if (reason.length < 3) {
      await call("sendMessage", { chat_id: chatId, text: "Sabab juda qisqa. Qayta yozing yoki /cancel." });
      return true;
    }
    await db.topUpPrompt.delete({ where: { adminTelegramId: prompt.adminTelegramId } });
    const result = await review(admin, prompt.topUpId, { reason });
    await call("sendMessage", { chat_id: chatId, text: result === "done" ? "❌ Toʻlov bekor qilindi." : "Bu toʻlov allaqachon koʻrib chiqilgan." });
    return true;
  }

  /** /pending: tasdiqlanmagan toʻlovlar, har biri tugmalar bilan. */
  async function handlePending(admin: TgUser, chatId: number) {
    if (!(await isAdmin(admin.id))) return call("sendMessage", { chat_id: chatId, text: "Ruxsat yoʻq" });
    const rows = await db.topUpRequest.findMany({ where: { status: "PENDING" }, orderBy: { createdAt: "asc" }, take: 10 });
    if (!rows.length) return call("sendMessage", { chat_id: chatId, text: "Tasdiqlanmagan toʻlov yoʻq." });
    for (const topUp of rows) await sendToAdmin(String(chatId), topUp);
  }

  /** false: birorta ham adminga yetib bormadi (chaqiruvchi keyinroq qayta urinishi mumkin). */
  const toAdmins = async (text: string) => {
    let delivered = false;
    for (const chat_id of await roles.ownerIds()) {
      const res = await call("sendMessage", { chat_id, text: text.slice(0, 3900) }).catch(() => null);
      if (res?.ok) delivered = true;
    }
    return delivered;
  };

  /** SMS webhook natijasi: avto-tasdiq, moslanmagan kirim, bir nechta moslik yoki tushunilmagan SMS. */
  async function notifySms(result: SmsOutcome) {
    if (result.outcome === "duplicate" || result.outcome === "expense" || result.outcome === "other_card") return;
    if (result.outcome === "paid") {
      await afterReview(result.topUpId);
      const topUp = await db.topUpRequest.findUnique({ where: { id: result.topUpId }, include: { messages: true, user: true } });
      // Chek yuborilmagan (adminlarda tugmali xabar yoʻq): qisqa bildirishnoma.
      if (topUp && topUp.messages.length === 0) {
        await toAdmins(`✅ SMS orqali toʻlov avto-tasdiqlandi\n👤 ${topUp.user.name}\n💵 ${som(topUp.amount)} (kelgan: ${som(result.amount)})\n🕐 ${tashkentTime(new Date())}`);
      }
      return;
    }
    const from = result.sms.sender ? `\nJoʻnatuvchi: ${result.sms.sender}` : "";
    if (result.outcome === "unknown") {
      await toAdmins(`⚠️ Tushunilmagan SMS${from}\n\n${result.sms.text.slice(0, 600)}`);
      return;
    }
    const head =
      result.outcome === "ambiguous"
        ? `⚠️ Moslanmagan kirim: ${som(result.amount)} — bir nechta mos toʻlov bor, avtomatik berilmadi. Kimniki ekanini tanlab tasdiqlang:`
        : `⚠️ Moslanmagan kirim: ${som(result.amount)} — mos kutilayotgan toʻlov topilmadi, avtomatik berilmadi.${result.candidates.length ? " Shu summadagi ochiq toʻlovlar pastda, kerak boʻlsa qoʻlda tasdiqlang." : " Kutilayotganlar: /pending"}`;
    // Bank xabari matnida karta qoldigʻi bor: u faqat egaga, kichik adminga sarlavhaning oʻzi.
    const owners = await roles.ownerIds();
    await toAdmins(`${head}${from}\n\n${result.sms.text.slice(0, 600)}`);
    for (const chatId of await roles.idsWith("payments")) {
      if (!owners.includes(chatId)) await call("sendMessage", { chat_id: chatId, text: head }).catch(() => {});
      for (const candidate of result.candidates) await sendToAdmin(chatId, candidate).catch(() => {});
    }
  }

  return { notifyTopUp, notifySms, toAdmins, afterReview, handleButton, handleReasonText, handlePending };
}
