import { createRoles } from "../auth/roles.js";
import { createLogChannel } from "./log-channel.js";
import { freeJobAvailable } from "../billing/ledger.js";
import { setUserCreatedHook } from "../auth/accounts.js";
import { busy } from "../jobs/lock.js";
import type { GeneratedFile, Job } from "@prisma/client";
import { findSoffice, toPdf } from "../documents/pdf.js";
import { jobFolder } from "../jobs/worker.js";
import type { Db } from "../db.js";
import type { Env } from "../env.js";
import { createStorage } from "../files/storage.js";
import { randomBytes } from "node:crypto";
import { isLoginToken, LOGIN_TOKEN_TTL_MS, sha256 } from "../auth/login-token.js";
import { createSubscriptions } from "../subscription/index.js";
import { topUpTelegram, type TgUser } from "./topups.js";

export type SendResult = "sent" | "not_started" | "failed";

interface Update {
  update_id: number;
  message?: { chat: { id: number; type: string }; from?: TgUser; photo?: unknown[]; document?: unknown; text?: string };
  callback_query?: { id: string; data?: string; from: TgUser; message?: { message_id: number; chat: { id: number } } };
  chat_member?: { chat: { id: number }; new_chat_member: { user: { id: number } } };
}

const CONFIRM_TEXT =
  "Saytga kirishni tasdiqlaysizmi?\n\nAgar hozir oʻzingiz saytda kirish tugmasini bosmagan boʻlsangiz, tasdiqlamang.";
const STALE_TEXT = "Bu havola eskirgan yoki allaqachon ishlatilgan. Saytga qaytib, kirish tugmasini qayta bosing.";

/** Token boʻlmasa null: sayt botsiz ham toʻliq ishlaydi. */
/** Xato sababi (fetch "fetch failed" ning asl sababi cause da: ECONNRESET, "other side closed" va h.k.). Token yashiriladi. */
export function errorCause(error: unknown): string {
  const cause = (error as { cause?: { name?: string; code?: string; message?: string } } | null)?.cause;
  if (!cause) return "";
  return [cause.name, cause.code, cause.message].filter(Boolean).join(" ").replace(/bot\d+:[\w-]+/g, "bot***").slice(0, 200);
}

export const describeError = (error: unknown): string => {
  const e = error as { name?: string; message?: string } | null;
  const cause = errorCause(error);
  return `${e?.name ?? "Error"}: ${(e?.message ?? "").replace(/bot\d+:[\w-]+/g, "bot***").slice(0, 120)}${cause ? ` (sabab: ${cause})` : ""}`;
};

const DECK_CAPTION = "📊 Taqdimotingiz tayyor!";
const DECK_CAPTION_WITH_PDF = `${DECK_CAPTION}

⚠️ Ba'zi telefonlarda slaydlar biroz siljib yoki boshqacha ko'rinishi mumkin. Bu faqat telefondagi ko'rgich ilovasi sababli, fayl o'zi to'g'ri. Kompyuterda hammasi joyida chiqadi.

📱 Telefonda ko'rish uchun pastdagi PDF faylni oching 👇`;

export function createBot(db: Db, env: Env, fetcher: typeof fetch = fetch) {
  const token = env.TELEGRAM_BOT_TOKEN;
  if (!token) return null;
  const storage = createStorage(env.FILES_DIR);
  const roles = createRoles(db, env);
  const apiBase = (env.NODE_ENV === "development" && env.TELEGRAM_API_URL) || "https://api.telegram.org";
  // Telegram web_app tugmasi faqat https manzilni qabul qiladi (lokalda oddiy matn).
  const miniAppReady = env.WEB_URL.startsWith("https://");
  /** Botdagi "saytga oʻting" oʻrniga Mini App ochadigan tugma. */
  const openApp = (path = "", text = "🚀 Ochish") =>
    miniAppReady ? { inline_keyboard: [[{ text, web_app: { url: `${env.WEB_URL}${path}` } }]] } : undefined;

  /** /start <parametr> orqali toʻgʻridan-toʻgʻri ochiladigan sahifalar (yangisini shu yerga qoʻshing). */
  const START_TARGETS: Record<string, { path: string; text: string; button: string }> = {
    referal: { path: "/referal", text: "Doʻstlaringizni taklif qiling va bonus oling 👇", button: "👥 Referal sahifasini ochish" },
  };
  const startTarget = (text: string | undefined) => {
    const key = text?.match(/^\/start(?:@\w+)?\s+([a-z]{3,20})$/i)?.[1]?.toLowerCase();
    return key && Object.hasOwn(START_TARGETS, key) ? key : null;
  };

  async function call(method: string, body: FormData | object, timeoutMs = 60_000) {
    const form = body instanceof FormData;
    const res = await fetcher(`${apiBase}/bot${token}/${method}`, {
      method: "POST",
      headers: form ? undefined : { "content-type": "application/json" },
      body: form ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = (await res.json().catch(() => ({ ok: false }))) as { ok: boolean; result?: unknown; error_code?: number; description?: string };
    return { ...data, status: res.status };
  }

  async function sendDocument(chatId: string, name: string, data: Buffer, extra: { caption?: string; markup?: object; sent?: { messageId?: number } } = {}): Promise<SendResult> {
    const form = new FormData();
    form.append("chat_id", chatId);
    if (extra.caption) form.append("caption", extra.caption);
    if (extra.markup) form.append("reply_markup", JSON.stringify(extra.markup));
    form.append("document", new Blob([new Uint8Array(data)]), name);
    try {
      const res = await call("sendDocument", form);
      if (res.ok) {
        if (extra.sent) extra.sent.messageId = (res.result as { message_id?: number } | undefined)?.message_id;
        return "sent";
      }
      // 403: foydalanuvchi /start bosmagan yoki botni bloklagan; 400 "chat not found" ham shu.
      if (res.status === 403 || /chat not found/i.test(res.description ?? "")) return "not_started";
      console.error("telegram sendDocument:", res.description);
      return "failed";
    } catch (error) {
      // Xato matnidagi token yashiriladi; asl sabab (cause) ham yoziladi.
      console.error("telegram sendDocument:", describeError(error));
      return "failed";
    }
  }

  /** Ish fayllarini egasining Telegramiga yuboradi. */
  /** Yuborish davomida shablon almashtirish/tahrir kirmasligi uchun ish band qilinadi. */
  async function sendJob(job: Pick<Job, "id" | "userId" | "title" | "service">): Promise<SendResult | "not_linked"> {
    if (busy.has(job.id)) return "failed";
    busy.add(job.id);
    try {
      return await sendJobFiles(job);
    } finally {
      busy.delete(job.id);
    }
  }

  async function sendJobFiles(job: Pick<Job, "id" | "userId" | "title" | "service">): Promise<SendResult | "not_linked"> {
    const account = await db.authAccount.findFirst({ where: { userId: job.userId, provider: "TELEGRAM" } });
    if (!account) return "not_linked";
    const files = await db.generatedFile.findMany({ where: { jobId: job.id, userId: job.userId } });
    // Matn tayyor, lekin shablon hali tanlanmagan: fayl yoʻq, Mini App da shablon tanlash taklif qilinadi.
    if (files.length === 0) {
      const res = await call("sendMessage", {
        chat_id: account.providerUserId,
        text: `✅ Matn tayyor: ${job.title}

Shablonni tanlab, taqdimotni tasdiqlang — shundan keyin .pptx va PDF yuklab olinadi.`.slice(0, 1000),
        reply_markup: openApp(`/tasks/${job.id}`, "🎨 Shablonni tanlash"),
      }).catch(() => null);
      return res?.ok ? "sent" : "failed";
    }
    const deck = job.service === "presentation" ? files.find((f) => f.kind === "PPTX") : undefined;
    if (deck) return sendDeck(job, account.providerUserId, deck, files.find((f) => f.kind === "PDF"));
    let result: SendResult = "failed";
    for (const [index, file] of files.entries()) {
      // "✅ Tayyor" xabari birinchi faylga, Mini App da ochish tugmasi oxirgisiga yoziladi.
      result = await sendDocument(account.providerUserId, file.name, await storage.read(file.storagePath), {
        caption: index === 0 ? `✅ Tayyor: ${job.title ?? file.name}`.slice(0, 1000) : undefined,
        markup: index === files.length - 1 ? openApp(`/tasks/${job.id}`, "📂 Ochish") : undefined,
      });
      if (result !== "sent") return result;
    }
    // Muvaffaqiyatli yuborildi: birinchi yetkazish vaqti bir marta yoziladi (shundan keyin shablon va tahrir qotadi)
    await db.job.updateMany({ where: { id: job.id, service: "presentation", deliveredAt: null }, data: { deliveredAt: new Date() } }).catch(() => {});
    return result;
  }

  /**
   * Taqdimot: avval PPTX (izoh bilan), darrov keyin PDF nusxa. PDF yasalmasa PPTX baribir yetib boradi,
   * izohdagi "PDF" jumlasi esa oddiy matnga almashtiriladi. PDF PPTX ni kechiktirmaydi: u PPTX yuborilishi bilan
   * parallel yasaladi.
   */
  async function sendDeck(job: Pick<Job, "id" | "userId" | "title" | "service">, chatId: string, deck: GeneratedFile, existingPdf?: GeneratedFile): Promise<SendResult> {
    const soffice = findSoffice(env.SOFFICE_PATH);
    const pdfName = deck.name.replace(/\.pptx$/i, "") + ".pdf";
    const makePdf = async (): Promise<Buffer | null> => {
      try {
        if (existingPdf) return await storage.read(existingPdf.storagePath);
        if (!soffice) return null;
        const data = await toPdf(soffice, storage.resolve(deck.storagePath));
        const storagePath = await storage.save(jobFolder(job), "pdf", data);
        await db.generatedFile.create({ data: { jobId: job.id, userId: job.userId, kind: "PDF", name: pdfName, storagePath, size: data.length } });
        return data;
      } catch (error) {
        console.error("taqdimot PDF:", (error as Error).message);
        return null;
      }
    };
    const expectPdf = Boolean(existingPdf || soffice);
    const pdfJob = expectPdf ? makePdf() : Promise.resolve(null);
    const markup = openApp(`/tasks/${job.id}`, "📂 Ochish");

    const sent: { messageId?: number } = {};
    const result = await sendDocument(chatId, deck.name, await storage.read(deck.storagePath), {
      caption: expectPdf ? DECK_CAPTION_WITH_PDF : DECK_CAPTION,
      markup: expectPdf ? undefined : markup,
      sent,
    });
    if (result !== "sent") return result;
    // Muvaffaqiyatli yuborildi: birinchi yetkazish vaqti bir marta yoziladi (shundan keyin shablon va tahrir qotadi)
    await db.job.updateMany({ where: { id: job.id, service: "presentation", deliveredAt: null }, data: { deliveredAt: new Date() } }).catch(() => {});
    if (!expectPdf) return result;

    const pdf = await pdfJob;
    const pdfResult = pdf
      ? await sendDocument(chatId, pdfName, pdf, { caption: "📄 Telefonda ko'rish uchun PDF nusxa", markup })
      : "failed";
    if (pdfResult !== "sent" && sent.messageId) {
      // PDF kelmaydi: "pastdagi PDF" jumlasi olib tashlanadi. Foydalanuvchiga xato koʻrsatilmaydi.
      await call("editMessageCaption", { chat_id: chatId, message_id: sent.messageId, caption: DECK_CAPTION, ...(markup ? { reply_markup: markup } : {}) }).catch(() => null);
    }
    return result;
  }

  /** Foydalanuvchining Telegramiga oddiy xabar (bogʻlanmagan yoki bot bloklangan boʻlsa jim). */
  async function sendText(userId: string, text: string): Promise<boolean> {
    const account = await db.authAccount.findFirst({ where: { userId, provider: "TELEGRAM" } });
    if (!account) return false;
    const res = await call("sendMessage", { chat_id: account.providerUserId, text }).catch(() => null);
    return Boolean(res?.ok);
  }

  /** Yangi foydalanuvchi haqida adminlarga xabar (adminning oʻziga yuborilmaydi). */
  setUserCreatedHook(async ({ identity }) => {
    // Foydalanuvchi maʼlumoti: faqat asosiy adminga.
    const admins = await roles.ownerIds();
    if (!admins.length || (identity.provider === "TELEGRAM" && admins.includes(identity.providerUserId))) return;
    const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const total = await db.user.count();
    const tg = identity.provider === "TELEGRAM" ? identity.providerUserId : null;
    const viaBot = tg ? Boolean(await db.botUser.findUnique({ where: { telegramId: tg } })) : false;
    const text = [
      "<b>Yangi foydalanuvchi</b>",
      `Ism: ${esc(identity.name)}`,
      `Username: ${identity.username ? `@${esc(identity.username)}` : "yoʻq"}`,
      `Telegram ID: ${tg ?? "yoʻq"}`,
      `Qayerdan: ${viaBot ? "bot" : "sayt"}`,
      `Jami foydalanuvchilar: ${total}`,
    ].join("\n");
    for (const chat_id of admins) await call("sendMessage", { chat_id, text, parse_mode: "HTML" }).catch((e: Error) => console.error("yangi foydalanuvchi xabari:", e.name));
  });

  const topUps = topUpTelegram(db, roles, call, storage);
  const subs = createSubscriptions(db, roles, call);
  const logChannel = createLogChannel(db, call, storage, sendDocument);

  const reply = (chatId: number, text: string, markup?: object) =>
    call("sendMessage", { chat_id: chatId, text, ...(markup ? { reply_markup: markup } : {}) });

  /** /start login_TOKEN: tokenni shu Telegram foydalanuvchiga bogʻlab, tasdiq soʻraydi. */
  async function handleLoginStart(token: string, chatId: number, from: TgUser) {
    const row = isLoginToken(token) ? await db.loginToken.findUnique({ where: { tokenHash: sha256(token) } }) : null;
    const telegramId = String(from.id);
    const usable = row && row.status === "PENDING" && row.expiresAt > new Date() && (!row.telegramId || row.telegramId === telegramId);
    if (!row || !usable) {
      await reply(chatId, STALE_TEXT);
      return;
    }
    const name = [from.first_name, from.last_name].filter(Boolean).join(" ") || from.username || "Telegram";
    const claimed = await db.loginToken.updateMany({
      where: { id: row.id, status: "PENDING", OR: [{ telegramId: null }, { telegramId }] },
      data: { telegramId, telegramName: name, telegramUser: from.username ?? null },
    });
    if (claimed.count === 0) {
      await reply(chatId, STALE_TEXT);
      return;
    }
    await reply(chatId, CONFIRM_TEXT, {
      inline_keyboard: [[
        { text: "✅ Tasdiqlash", callback_data: `lt:ok:${row.id}` },
        { text: "❌ Bekor qilish", callback_data: `lt:no:${row.id}` },
      ]],
    });
  }

  /** Tasdiqlash yoki bekor qilish tugmasi. Faqat havolani ochgan foydalanuvchi bosa oladi. */
  async function handleLoginButton(query: NonNullable<Update["callback_query"]>) {
    const match = query.data?.match(/^lt:(ok|no):([a-z0-9]{20,40})$/);
    const chat = query.message?.chat.id;
    if (!match || !chat) return;
    const [, action, id] = match;
    const row = await db.loginToken.findUnique({ where: { id } });
    // Tugma URL ida token boʻladi: faqat kirish rejimida, bir martalik va 5 daqiqalik.
    const complete = action === "ok" && row && !row.linkUserId ? randomBytes(32).toString("base64url") : null;
    const where = { id, status: "PENDING" as const, telegramId: String(query.from.id), expiresAt: { gt: new Date() } };
    const changed = await db.loginToken.updateMany({
      where,
      data:
        action === "ok"
          ? {
              status: "CONFIRMED",
              completeHash: complete ? sha256(complete) : null,
              chatId: String(chat),
              messageId: query.message!.message_id,
              expiresAt: new Date(Date.now() + LOGIN_TOKEN_TTL_MS),
            }
          : { status: "CANCELLED" },
    });
    if (changed.count === 0) {
      await call("answerCallbackQuery", { callback_query_id: query.id, text: "Havola eskirgan yoki ishlatilgan." });
      await call("editMessageText", { chat_id: chat, message_id: query.message!.message_id, text: STALE_TEXT });
      return;
    }
    await call("answerCallbackQuery", { callback_query_id: query.id });
    const edit = (text: string, markup?: object) =>
      call("editMessageText", { chat_id: chat, message_id: query.message!.message_id, text, ...(markup ? { reply_markup: markup } : {}) });
    if (action === "no") {
      await edit("Kirish bekor qilindi.");
      return;
    }
    const url = complete ? `${env.WEB_URL}/auth/telegram/complete?token=${complete}` : `${env.WEB_URL}/profile`;
    const done = "✅ Kirish tasdiqlandi";
    const res = await edit(done, { inline_keyboard: [[{ text: "Saytga oʻtish", url }]] });
    // Tugma URL ini Telegram rad etsa (masalan lokal manzil), matn baribir yangilanadi.
    if (!res.ok) await edit(done);
    console.log("telegram: kirish tasdiqlandi");
  }

  /** "Saytga oʻtish" ishlatildi: tugma olib tashlanadi. */
  async function afterLoginComplete(token: string) {
    const row = await db.loginToken.findUnique({ where: { completeHash: sha256(token) } });
    if (!row?.chatId || !row.messageId) return;
    await call("editMessageText", { chat_id: row.chatId, message_id: row.messageId, text: "✅ Kirish tasdiqlandi", reply_markup: { inline_keyboard: [] } });
  }

  const SUB_TEXT = "📢 Botdan foydalanish uchun quyidagi kanallarga obuna boʻling";
  /** next: obunadan keyin ochilishi kerak sahifa (callback_data ichida olib yuriladi, holat saqlanmaydi). */
  const subKeyboard = (channels: { title: string; url: string }[], next?: string | null) => ({
    inline_keyboard: [
      // Bir nechta kanalda qaysi tugma qaysi kanal ekani koʻrinishi uchun nomi qoʻshiladi
      ...channels.map((c) => [{ text: channels.length > 1 ? `📢 Kanalga oʻtish: ${c.title}` : "📢 Kanalga oʻtish", url: c.url }]),
      [{ text: "✅ Obunani tekshirish", callback_data: next ? `sub:check:${next}` : "sub:check" }],
    ],
  });

  /** Chat pastidagi "📚 AkademBot" menyu tugmasi ham ilovani ochadi: obunasizga shu chatda yashiriladi. */
  async function setMenu(chatId: number, open: boolean) {
    if (!miniAppReady) return;
    await call("setChatMenuButton", { chat_id: chatId, menu_button: { type: open ? "default" : "commands" } }, 15_000).catch(() => null);
  }

  /** /start [ref_ID]: birinchi kelgan taklif saqlanadi. Obunasizda ham yoziladi (referal yoʻqolmasin). */
  async function rememberStart(telegramId: string, text: string) {
    const ref = text.match(/^\/start(?:@\w+)?\s+ref_([a-z0-9]{10,40})$/i)?.[1];
    const referrer = ref ? await db.user.findUnique({ where: { id: ref }, select: { id: true } }) : null;
    const known = await db.botUser.findUnique({ where: { telegramId } });
    if (!known) await db.botUser.create({ data: { telegramId, referrerId: referrer?.id } });
    return referrer;
  }

  /**
   * Obuna boʻlmagan foydalanuvchining har qanday xabari, buyrugʻi (/start ham) yoki tugmasi shu yerda toʻxtaydi.
   * Ozod: adminlar, toʻlov tugmalari (tp:) va saytga kirishni tasdiqlash (/start login_…, lt:) — bu auth.
   * true: yangilanish toʻxtatildi.
   */
  async function gate(update: Update): Promise<boolean> {
    const query = update.callback_query;
    const message = update.message;
    const from = query?.from ?? message?.from;
    const chat = query?.message?.chat.id ?? message?.chat.id;
    if (!from || !chat || (message && message.chat.type !== "private")) return false;
    if (query && /^(sub:check(?::[a-z]+)?$|lt:|tp:)/.test(query.data ?? "")) return false;
    if (message?.text && /^\/start(?:@\w+)?\s+login_/.test(message.text)) return false;
    const channels = await subs.missing(String(from.id)).catch(() => []);
    if (!channels.length) return false;
    if (message?.text && /^\/start(?:@\w+)?(?:\s|$)/.test(message.text)) await rememberStart(String(from.id), message.text);
    if (query) await call("answerCallbackQuery", { callback_query_id: query.id });
    await setMenu(chat, false);
    await reply(chat, SUB_TEXT, subKeyboard(channels, startTarget(message?.text)));
    return true;
  }

  async function handleSubCheck(query: NonNullable<Update["callback_query"]>) {
    const chat = query.message?.chat.id;
    const next = startTarget(`/start ${query.data?.split(":")[2] ?? ""}`);
    if (!chat) return;
    const messageId = query.message!.message_id;
    const channels = await subs.missing(String(query.from.id), { fresh: true });
    if (channels.length) {
      await call("answerCallbackQuery", { callback_query_id: query.id, show_alert: true, text: "Hali obuna boʻlmadingiz" });
      // Obuna boʻlingan kanallar tugmalardan tushib qoladi (oʻzgarmagan boʻlsa Telegram rad etadi, bu xato emas).
      await call("editMessageReplyMarkup", { chat_id: chat, message_id: messageId, reply_markup: subKeyboard(channels, next) }).catch(() => null);
      return;
    }
    await call("answerCallbackQuery", { callback_query_id: query.id });
    await call("deleteMessage", { chat_id: chat, message_id: messageId });
    await setMenu(chat, true);
    const menu = miniAppReady
      ? { inline_keyboard: [[{ text: "Saytga kirish", web_app: { url: env.WEB_URL } }], [{ text: "💳 Balansni toʻldirish", web_app: { url: `${env.WEB_URL}/balance` } }]] }
      : undefined;
    await reply(chat, `✅ Rahmat! Endi botdan foydalanishingiz mumkin.${menu ? "" : `\n\nSayt: ${env.WEB_URL}`}`, menu);
    // Obunadan oldingi /start <parametr> yoʻqolmaydi: koʻzlangan sahifa tugmasi ham yuboriladi.
    if (next) await sendTarget(chat, next);
  }

  /** Kimdir kanalga kirdi yoki chiqdi (bot admin boʻlgan chatlardan keladi): kesh darhol bekor boʻladi. */
  async function handleChatMember(change: NonNullable<Update["chat_member"]>) {
    const userId = change.new_chat_member.user.id;
    const chatId = String(change.chat.id);
    subs.invalidate(chatId, String(userId));
    if (!miniAppReady || !(await subs.isActive())) return;
    if (!(await db.requiredChannel.findFirst({ where: { chatId, active: true }, select: { id: true } }))) return;
    // Menyu tugmasi ham holatga moslanadi (botni ochmagan foydalanuvchida Telegram rad etadi, bu xato emas).
    await setMenu(userId, (await subs.missing(String(userId))).length === 0);
  }

  /** /start tugmalari: hammaga ilova, adminlarga uning tagida admin panel. */
  const startKeyboard = (admin: boolean) => ({
    inline_keyboard: [
      [{ text: "📱 Ilovani ochish", web_app: { url: env.WEB_URL } }],
      [{ text: "👥 Referal", web_app: { url: `${env.WEB_URL}/referal` } }],
      ...(admin ? [[{ text: "🛠 Admin panelni ochish", web_app: { url: `${env.WEB_URL}/admin` } }]] : []),
    ],
  });

  /** Yangi adminga xabar. Botni ochmagan boʻlsa Telegram rad etadi: false. */
  async function notifyNewAdmin(telegramId: string): Promise<boolean> {
    const res = await call("sendMessage", {
      chat_id: telegramId,
      text: "Siz admin qilindingiz. Admin panel quyidagi tugma orqali ochiladi, /start bosganda ham chiqadi.",
      ...(miniAppReady ? { reply_markup: { inline_keyboard: [[{ text: "🛠 Admin panelni ochish", web_app: { url: `${env.WEB_URL}/admin` } }]] } } : {}),
    }, 15_000).catch(() => null);
    return Boolean(res?.ok);
  }

  /** /start [ref_ID | login_TOKEN]: referalni eslab qoladi, salomlashadi yoki kirishni boshlaydi. */
  async function handleUpdate(update: Update) {
    if (update.chat_member) return handleChatMember(update.chat_member);
    // Botga yozgan foydalanuvchiga xabar yuborish yana mumkin (eʼlonlar "bloklagan" deb belgilagan boʻlsa tiklanadi).
    const writer = update.message?.chat.type === "private" ? update.message.from?.id : undefined;
    if (writer) void db.authAccount.updateMany({ where: { provider: "TELEGRAM", providerUserId: String(writer), botBlockedAt: { not: null } }, data: { botBlockedAt: null } }).catch(() => {});
    if (await gate(update)) return;
    if (update.callback_query?.data?.startsWith("sub:check")) return handleSubCheck(update.callback_query);
    if (update.callback_query) {
      return update.callback_query.data?.startsWith("tp:") ? topUps.handleButton(update.callback_query) : handleLoginButton(update.callback_query);
    }
    const message = update.message;
    if (message?.text && message.chat.type === "private" && message.from) {
      if (/^\/pending(?:@\w+)?$/.test(message.text.trim())) return void (await topUps.handlePending(message.from, message.chat.id));
      if (await topUps.handleReasonText(message.from, message.chat.id, message.text)) return;
    }
    const login = message?.text?.match(/^\/start(?:@\w+)?\s+login_([A-Za-z0-9_-]+)$/)?.[1];
    if (login && message?.chat.type === "private" && message.from) {
      return handleLoginStart(login, message.chat.id, message.from);
    }
    // /referal va /start referal: referal sahifasini Mini App sifatida ochadi.
    if (message?.text?.match(/^\/referal(?:@\w+)?$/i) && message.chat.type === "private" && message.from) {
      await sendTarget(message.chat.id, "referal");
      return;
    }
    const target = startTarget(message?.text);
    if (target && message && message.chat.type === "private" && message.from) {
      await rememberStart(String(message.from.id), message.text!);
      if (await subs.isActive()) await setMenu(message.chat.id, true);
      await sendTarget(message.chat.id, target);
      return;
    }
    // Zaxira: boshqa hech qaysi handler ushlamagan xabar (shaxsiy chatda) — saytni Mini App sifatida ochadigan tugma.
    if (message && message.chat.type === "private" && message.from && !message.text?.startsWith("/start")) {
      // Rasm yoki fayl — jim: hech narsa yozilmaydi (chek qabul qilinmaydi)
      if (message.photo || message.document) return;
      const markup = openApp("", "Saytga kirish");
      await call("sendMessage", {
        chat_id: message.chat.id,
        text: `Taqdimot, referat va boshqa ishlar uchun saytga kiring 👇${markup ? "" : `

${env.WEB_URL}`}`,
        ...(markup ? { reply_markup: markup } : {}),
      });
      return;
    }
    if (!message?.text?.startsWith("/start") || message.chat.type !== "private" || !message.from) return;
    const telegramId = String(message.from.id);
    const referrer = await rememberStart(telegramId, message.text);
    if (await subs.isActive()) await setMenu(message.chat.id, true);

    // Sayt oʻrniga Mini App: tugma bot ichida ochadi. Taklif BotUser da saqlangan, kirishda hisobga olinadi.
    const markup = miniAppReady ? startKeyboard(Boolean(await roles.of(telegramId))) : undefined;
    const url = referrer ? `${env.WEB_URL}/login?ref=${referrer.id}` : env.WEB_URL;
    // Hisobi yoʻq (yangi) yoki bepul huquqi hali ochiq foydalanuvchiga eslatma; ishlatilgach yoʻqoladi.
    const account = await db.authAccount.findUnique({
      where: { provider_providerUserId: { provider: "TELEGRAM", providerUserId: telegramId } },
      select: { user: { select: { id: true, freeUsed: true } } },
    });
    const free = !account || (await freeJobAvailable(db, account.user.id, account.user.freeUsed));
    const sent = await call("sendMessage", {
      chat_id: message.chat.id,
      text: `Assalomu alaykum! Men AkademBot yordamchisiman. Tayyor fayllaringizni shu yerga yuboraman.${free ? "\n\n🎁 Birinchi ishingiz bepul!" : ""}${markup ? "" : `

Sayt: ${url}`}`,
      ...(markup ? { reply_markup: markup } : {}),
    });
    // Foydalanuvchi ID si logga yozilmaydi.
    console.log(sent.ok ? "telegram: /start ga javob yuborildi" : `telegram: /start javobi ketmadi (${sent.status})`);
  }

  /** Qisqa xabar va koʻzlangan sahifani Mini App sifatida ochadigan tugma. */
  async function sendTarget(chatId: number, key: string) {
    const target = START_TARGETS[key]!;
    const markup = openApp(target.path, target.button);
    await call("sendMessage", {
      chat_id: chatId,
      text: `${target.text}${markup ? "" : `\n\n${env.WEB_URL}${target.path}`}`,
      ...(markup ? { reply_markup: markup } : {}),
    });
  }

  /** Chatdagi menyu tugmasi "📚 AkademBot" Mini App ni ochadi. */
  async function setupMenu() {
    if (!miniAppReady) return;
    const res = await call("setChatMenuButton", { menu_button: { type: "web_app", text: "📚 AkademBot", web_app: { url: env.WEB_URL } } }).catch(() => null);
    console.log(res?.ok ? "telegram: menyu tugmasi oʻrnatildi" : `telegram: menyu tugmasi oʻrnatilmadi (${res?.description ?? "xato"})`);
  }

  /** Long polling. Webhook shart emas, bitta server nusxasi uchun yetarli. */
  function startPolling(options: { pause?: (ms: number) => Promise<void> } = {}) {
    const pause = options.pause ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
    let offset = 0;
    let stopped = false;
    // Ketma-ket tarmoq xatolari: bittasi (Telegram yopgan eski ulanish) jimgina qayta urinadi, takrorlansa logga.
    let failures = 0;
    console.log("telegram: bot xabarlarni tinglayapti");
    void setupMenu();
    const loop = async () => {
      while (!stopped) {
        try {
          const res = await call("getUpdates", { offset, timeout: 30, allowed_updates: ["message", "callback_query", "chat_member"] }, 40_000);
          if (failures >= 2) console.log(`telegram polling: tiklandi (${failures} ta xatodan keyin)`);
          failures = 0;
          if (!res.ok) {
            // 429 da Telegram aytgan vaqtcha kutiladi.
            const retry = (res as { parameters?: { retry_after?: number } }).parameters?.retry_after;
            console.error("telegram getUpdates:", res.description);
            await pause(retry ? retry * 1000 : 15_000);
            continue;
          }
          for (const update of res.result as Update[]) {
            offset = update.update_id + 1;
            await handleUpdate(update).catch((error: Error) => console.error("telegram update:", error.name, errorCause(error)));
          }
        } catch (error) {
          failures += 1;
          if (failures >= 2) console.error(`telegram polling: ${describeError(error)} (ketma-ket ${failures})`);
          await pause(failures === 1 ? 1_000 : Math.min(60_000, 5_000 * 2 ** Math.min(failures - 2, 4)));
        }
      }
    };
    const done = loop();
    return Object.assign(
      () => {
        stopped = true;
      },
      { done },
    );
  }

  return { telegramCall: call, notifyNewAdmin, sendDocument, sendJob, sendText, handleUpdate, startPolling, afterLoginComplete, setupMenu, subscriptions: subs, logChannel, notifyTopUp: topUps.notifyTopUp, notifySms: topUps.notifySms, notifyAdmins: topUps.toAdmins, afterReview: topUps.afterReview };
}

export type Bot = NonNullable<ReturnType<typeof createBot>>;
