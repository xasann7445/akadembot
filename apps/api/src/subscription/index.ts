import type { RequiredChannel } from "@prisma/client";
import { adminIds } from "../auth/admin.js";
import type { Db } from "../db.js";
import type { Env } from "../env.js";
import { HttpError } from "../lib/errors.js";
import type { Call } from "../telegram/topups.js";

/**
 * getChatMember natijasi har foydalanuvchi uchun shuncha vaqt eslab qolinadi. "Tekshirish", generatsiya va toʻlov
 * keshni chetlab oʻtadi, kanaldagi oʻzgarish (chat_member yangilanishi) esa uni darhol bekor qiladi.
 */
export const CACHE_MS = 45 * 1000;
/** Ishlamayotgan kanal haqida adminga shundan tez-tez yozilmaydi. */
const ALERT_EVERY_MS = 60 * 60 * 1000;
const CACHE_MAX = 50_000;

const KEYS = { enabled: "sub.enabled", requireWeb: "sub.requireWeb" } as const;

export interface PublicChannel {
  id: string;
  title: string;
  url: string;
}

export interface SubscriptionState {
  /** Kamida bitta faol kanal bor va funksiya yoqilgan */
  active: boolean;
  /** Obuna boʻlinmagan kanallar */
  missing: PublicChannel[];
  /** Telegram ulanmagan, lekin sayt ham talab qiladi */
  needsTelegram: boolean;
}

const OK: SubscriptionState = { active: false, missing: [], needsTelegram: false };

const toPublic = (c: RequiredChannel): PublicChannel => ({ id: c.id, title: c.title, url: c.inviteLink });

/** @username, -100... ID yoki t.me havoladan getChat uchun identifikator. */
export function parseChannelRef(input: string): string | null {
  const raw = input.trim();
  if (/^-100\d{5,}$/.test(raw)) return raw;
  const user = raw.match(/^(?:https?:\/\/)?(?:t\.me|telegram\.me)\/([A-Za-z][A-Za-z0-9_]{3,31})\/?$/i)?.[1] ?? raw.match(/^@([A-Za-z][A-Za-z0-9_]{3,31})$/)?.[1];
  return user ? `@${user}` : null;
}

/** Majburiy obuna: tekshiruv, kesh, kanal qoʻshish. Funksiya oʻchiq yoki kanal yoʻq boʻlsa Telegramga murojaat yoʻq. */
export function createSubscriptions(db: Db, env: Env, call: Call) {
  const cache = new Map<string, { ok: boolean; at: number }>();
  /** Ketayotgan soʻrovlar: ilova ochilganda keladigan parallel soʻrovlar bitta getChatMember ni kutadi. */
  const inflight = new Map<string, Promise<boolean>>();
  let botId: number | null = null;

  async function settings() {
    const rows = await db.setting.findMany({ where: { key: { in: [KEYS.enabled, KEYS.requireWeb] } } });
    const get = (key: string) => rows.find((r) => r.key === key)?.value === 1;
    return { enabled: get(KEYS.enabled), requireWeb: get(KEYS.requireWeb) };
  }

  const setSetting = (key: string, on: boolean) =>
    db.setting.upsert({ where: { key }, create: { key, value: on ? 1 : 0 }, update: { value: on ? 1 : 0 } });

  const activeChannels = () => db.requiredChannel.findMany({ where: { active: true }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] });

  /** Funksiya yoqilgan va kamida bitta faol kanal bor. */
  async function isActive() {
    return (await settings()).enabled && (await db.requiredChannel.count({ where: { active: true } })) > 0;
  }

  /** alertedAt: kanal hozir ishlamayapti (admin panelda koʻrinadi); lastAlertAt: adminga oxirgi xabar (soatiga bitta). */
  async function alertAdmins(channel: RequiredChannel, reason: string) {
    console.error(`subscription: ${channel.chatId} tekshirib boʻlmadi (${reason})`);
    const now = new Date();
    await db.requiredChannel.updateMany({ where: { id: channel.id, alertedAt: null }, data: { alertedAt: now } });
    const claimed = await db.requiredChannel.updateMany({
      where: { id: channel.id, OR: [{ lastAlertAt: null }, { lastAlertAt: { lte: new Date(now.getTime() - ALERT_EVERY_MS) } }] },
      data: { lastAlertAt: now },
    });
    if (claimed.count === 0) return;
    const name = channel.username ? `@${channel.username}` : channel.title;
    const text = `⚠️ Majburiy kanal tekshiruvi ishlamayapti: ${reason}\n\nKanal: ${name}\nBot kanalda administrator ekanini tekshiring. Tuzalguncha foydalanuvchilar bloklanmaydi.`;
    for (const admin of adminIds(env)) {
      await call("sendMessage", { chat_id: admin, text }).catch(() => {});
    }
  }

  /** member/administrator/creator → bor; restricted → is_member; left/kicked → yoʻq. Telegram xatosida null. */
  async function isMember(channel: RequiredChannel, telegramId: string): Promise<boolean | null> {
    let res;
    try {
      res = await call("getChatMember", { chat_id: channel.chatId, user_id: Number(telegramId) }, 8_000);
    } catch (error) {
      await alertAdmins(channel, `Telegram javob bermadi (${(error as Error).name})`);
      return null;
    }
    const member = res.result as { status?: string; is_member?: boolean } | undefined;
    if (!res.ok || !member?.status) {
      // Bu ikkisi nosozlik emas, aniq javob: foydalanuvchi kanal aʼzosi emas.
      if (/USER_NOT_PARTICIPANT|PARTICIPANT_ID_INVALID/.test(res.description ?? "")) return false;
      await alertAdmins(channel, res.description ?? `HTTP ${res.status}`);
      return null;
    }
    if (channel.alertedAt) await db.requiredChannel.updateMany({ where: { id: channel.id }, data: { alertedAt: null } });
    const { status } = member;
    if (status === "member" || status === "administrator" || status === "creator") return true;
    if (status === "restricted") return member.is_member === true;
    return false;
  }

  /** Statistika: obuna boʻlmagan holda koʻrilgan, keyin obuna boʻlgan odam shu kanal hisobiga yoziladi. */
  async function track(channel: RequiredChannel, telegramId: string, member: boolean) {
    if (!member) {
      await db.channelSeen.upsert({ where: { channelId_telegramId: { channelId: channel.id, telegramId } }, create: { channelId: channel.id, telegramId }, update: {} });
    } else {
      await db.channelSeen.updateMany({ where: { channelId: channel.id, telegramId, joinedAt: null }, data: { joinedAt: new Date() } });
    }
  }

  function check(channel: RequiredChannel, telegramId: string, fresh: boolean): Promise<boolean> {
    const key = `${channel.chatId}:${telegramId}`;
    if (!fresh) {
      const hit = cache.get(key);
      if (hit && Date.now() - hit.at < CACHE_MS) return Promise.resolve(hit.ok);
      const running = inflight.get(key);
      if (running) return running;
    }
    let promise: Promise<boolean> | null = null;
    promise = (async () => {
      const member = await isMember(channel, telegramId);
      // Xato: fail-open. U ham keshlanadi, aks holda har soʻrov Telegramga (balki limitga) urilardi.
      const ok = member ?? true;
      // Soʻrov davomida kesh bekor qilingan yoki yangiroq tekshiruv boshlangan boʻlsa, eski javob yozilmaydi.
      if (inflight.get(key) === promise) {
        if (cache.size >= CACHE_MAX) cache.clear();
        cache.set(key, { ok, at: Date.now() });
      }
      if (member !== null) await track(channel, telegramId, member).catch(() => {});
      return ok;
    })().finally(() => {
      if (inflight.get(key) === promise) inflight.delete(key);
    });
    inflight.set(key, promise);
    return promise;
  }

  /** chat_member yangilanishi: foydalanuvchining shu kanaldagi holati oʻzgardi. */
  function invalidate(chatId: string, telegramId: string) {
    const key = `${chatId}:${telegramId}`;
    cache.delete(key);
    inflight.delete(key);
  }

  /** Obuna boʻlinmagan kanallar. Admin ozod. Telegram xatosi foydalanuvchini bloklamaydi. */
  async function missing(telegramId: string, options: { fresh?: boolean } = {}): Promise<PublicChannel[]> {
    if (adminIds(env).includes(telegramId)) return [];
    const { enabled } = await settings();
    if (!enabled) return [];
    const channels = await activeChannels();
    const results = await Promise.all(channels.map((c) => check(c, telegramId, options.fresh === true)));
    return channels.filter((_, i) => !results[i]).map(toPublic);
  }

  /** Sayt/Mini App uchun: foydalanuvchining holati. */
  async function state(user: { accounts: { provider: string; providerUserId: string }[] }, options: { fresh?: boolean } = {}): Promise<SubscriptionState> {
    const { enabled, requireWeb } = await settings();
    if (!enabled) return OK;
    const telegram = user.accounts.find((a) => a.provider === "TELEGRAM")?.providerUserId;
    if (!telegram) {
      // Telegram ulanmagan (masalan Google): faqat "Saytda ham talab qilish" yoqilgan boʻlsa.
      if (!requireWeb) return OK;
      const channels = await activeChannels();
      return channels.length ? { active: true, missing: channels.map(toPublic), needsTelegram: true } : OK;
    }
    if (adminIds(env).includes(telegram)) return OK;
    const channels = await activeChannels();
    if (!channels.length) return OK;
    return { active: true, missing: await missing(telegram, options), needsTelegram: false };
  }

  // ---------- Admin ----------
  async function resolveChannel(ref: string, inviteLink?: string) {
    const chatRef = parseChannelRef(ref);
    if (!chatRef) throw new HttpError(400, "channel_ref_invalid");
    const chat = await call("getChat", { chat_id: chatRef }, 15_000).catch(() => null);
    const info = chat?.result as { id?: number; title?: string; username?: string; type?: string } | undefined;
    if (!chat?.ok || !info?.id) throw new HttpError(404, "channel_not_found");
    if (info.type !== "channel" && info.type !== "supergroup" && info.type !== "group") throw new HttpError(400, "channel_ref_invalid");
    if (botId === null) {
      const me = await call("getMe", {}, 15_000).catch(() => null);
      botId = (me?.result as { id?: number } | undefined)?.id ?? null;
    }
    const member = botId === null ? null : await call("getChatMember", { chat_id: info.id, user_id: botId }, 15_000).catch(() => null);
    const status = (member?.result as { status?: string } | undefined)?.status;
    if (!member?.ok || (status !== "administrator" && status !== "creator")) throw new HttpError(422, "bot_not_admin");

    let link = inviteLink?.trim();
    if (link && !/^https:\/\/t\.me\/(\+|joinchat\/|[A-Za-z])[\w-]+\/?$/i.test(link)) throw new HttpError(400, "invite_link_invalid");
    if (!link && info.username) link = `https://t.me/${info.username}`;
    if (!link) {
      // Yopiq kanal: bot oʻzi havola yaratadi (taklif qilish huquqi kerak)
      const created = await call("createChatInviteLink", { chat_id: info.id, name: "AkademBot" }, 15_000).catch(() => null);
      link = (created?.result as { invite_link?: string } | undefined)?.invite_link;
    }
    if (!link) throw new HttpError(422, "invite_link_required");
    return { chatId: String(info.id), title: info.title ?? chatRef, username: info.username ?? null, inviteLink: link };
  }

  async function addChannel(ref: string, inviteLink?: string): Promise<RequiredChannel> {
    const data = await resolveChannel(ref, inviteLink);
    if (await db.requiredChannel.findUnique({ where: { chatId: data.chatId } })) throw new HttpError(409, "channel_exists");
    // Kanal qoʻshildi, kalit esa hali hech qachon tegilmagan: funksiya oʻzi yoqiladi. Admin oʻchirgan boʻlsa, oʻchiq qoladi.
    await db.setting.createMany({ data: [{ key: KEYS.enabled, value: 1 }], skipDuplicates: true });
    const last = await db.requiredChannel.aggregate({ _max: { position: true } });
    return db.requiredChannel.create({ data: { ...data, position: (last._max.position ?? 0) + 1 } });
  }

  return { settings, setSetting, isActive, missing, state, invalidate, addChannel, activeChannels, KEYS };
}

export type Subscriptions = ReturnType<typeof createSubscriptions>;
