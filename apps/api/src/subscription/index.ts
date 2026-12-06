import type { RequiredChannel } from "@prisma/client";
import { adminIds } from "../auth/admin.js";
import type { Db } from "../db.js";
import type { Env } from "../env.js";
import { HttpError } from "../lib/errors.js";
import type { Call } from "../telegram/topups.js";

/** Obuna natijasi shuncha vaqt eslab qolinadi (AI generatsiya va toʻlov oldidan esa qayta tekshiriladi). */
export const CACHE_MS = 5 * 60 * 1000;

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
  let botId: number | null = null;

  async function settings() {
    const rows = await db.setting.findMany({ where: { key: { in: [KEYS.enabled, KEYS.requireWeb] } } });
    const get = (key: string) => rows.find((r) => r.key === key)?.value === 1;
    return { enabled: get(KEYS.enabled), requireWeb: get(KEYS.requireWeb) };
  }

  const setSetting = (key: string, on: boolean) =>
    db.setting.upsert({ where: { key }, create: { key, value: on ? 1 : 0 }, update: { value: on ? 1 : 0 } });

  const activeChannels = () => db.requiredChannel.findMany({ where: { active: true }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] });

  /** Adminga bir marta: "Bot @kanal da admin emas". Muvaffaqiyatli tekshiruvdan keyin yana yuborish mumkin. */
  async function alertAdmins(channel: RequiredChannel, reason: string) {
    console.error(`subscription: ${channel.chatId} tekshirib boʻlmadi (${reason})`);
    const claimed = await db.requiredChannel.updateMany({ where: { id: channel.id, alertedAt: null }, data: { alertedAt: new Date() } });
    if (claimed.count === 0) return;
    const name = channel.username ? `@${channel.username}` : channel.title;
    for (const admin of adminIds(env)) {
      await call("sendMessage", { chat_id: admin, text: `⚠️ Bot ${name} da admin emas yoki kanalga kira olmayapti. Majburiy obuna tekshiruvi vaqtincha oʻtkazib yuborilmoqda.` }).catch(() => {});
    }
  }

  /** member/administrator/creator → bor; restricted → is_member; left/kicked → yoʻq. Xatoda null. */
  async function isMember(channel: RequiredChannel, telegramId: string): Promise<boolean | null> {
    let res;
    try {
      res = await call("getChatMember", { chat_id: channel.chatId, user_id: Number(telegramId) }, 15_000);
    } catch (error) {
      await alertAdmins(channel, (error as Error).name);
      return null;
    }
    const member = res.result as { status?: string; is_member?: boolean } | undefined;
    if (!res.ok || !member?.status) {
      await alertAdmins(channel, res.description ?? "xato");
      return null;
    }
    if (channel.alertedAt) await db.requiredChannel.update({ where: { id: channel.id }, data: { alertedAt: null } });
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

  /** Obuna boʻlinmagan kanallar. Admin ozod. Xatolik foydalanuvchini bloklamaydi. */
  async function missing(telegramId: string, options: { fresh?: boolean } = {}): Promise<PublicChannel[]> {
    if (adminIds(env).includes(telegramId)) return [];
    const { enabled } = await settings();
    if (!enabled) return [];
    const channels = await activeChannels();
    const result: PublicChannel[] = [];
    for (const channel of channels) {
      const key = `${channel.chatId}:${telegramId}`;
      const hit = cache.get(key);
      let ok: boolean;
      if (!options.fresh && hit && Date.now() - hit.at < CACHE_MS) ok = hit.ok;
      else {
        const member = await isMember(channel, telegramId);
        if (member === null) continue;
        ok = member;
        cache.set(key, { ok, at: Date.now() });
        await track(channel, telegramId, ok).catch(() => {});
      }
      if (!ok) result.push(toPublic(channel));
    }
    return result;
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
    const last = await db.requiredChannel.aggregate({ _max: { position: true } });
    return db.requiredChannel.create({ data: { ...data, position: (last._max.position ?? 0) + 1 } });
  }

  return { settings, setSetting, missing, state, addChannel, activeChannels, KEYS, clearCache: () => cache.clear() };
}

export type Subscriptions = ReturnType<typeof createSubscriptions>;
