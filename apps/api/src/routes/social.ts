import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import type { NotificationDto, ReferralDto, SupportMessageDto } from "@akadembot/shared";
import { requireAuth } from "../auth/session.js";
import type { Db } from "../db.js";
import type { Env } from "../env.js";
import { getSettings } from "../lib/settings.js";
import { parse } from "../lib/validate.js";

const readBody = z.object({ ids: z.array(z.string().max(40)).max(100).optional() });
const supportBody = z.object({ text: z.string().trim().min(2).max(2000) });

/** Referal, bildirishnomalar va yordam xabarlari. */
export function socialRoutes(db: Db, env: Env) {
  const router = Router();
  const supportLimit = rateLimit({
    windowMs: 10 * 60_000,
    limit: 10,
    keyGenerator: (req) => req.user!.id,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "rate_limited" },
  });

  router.get("/referral", requireAuth, async (req, res) => {
    const userId = req.user!.id;
    const [invited, earned, settings] = await Promise.all([
      db.user.count({ where: { referrerId: userId } }),
      db.ledgerEntry.aggregate({ where: { userId, type: "REFERRAL" }, _sum: { bonusDelta: true } }),
      getSettings(db),
    ]);
    const bot = env.TELEGRAM_BOT_TOKEN ? env.TELEGRAM_BOT_USERNAME : undefined;
    // Har bir doʻstdan ishlangan bonus: birinchi ish kaliti doʻst id si, foiz kaliti toʻlov id si bilan.
    const [people, entries] = await Promise.all([
      db.user.findMany({ where: { referrerId: userId }, orderBy: { createdAt: "desc" }, take: 100, select: { id: true, name: true, avatarUrl: true, createdAt: true } }),
      db.ledgerEntry.findMany({ where: { userId, type: "REFERRAL" }, select: { idempotencyKey: true, bonusDelta: true } }),
    ]);
    const topUpIds = entries.flatMap((e) => (e.idempotencyKey.startsWith("referral:topup:") ? [e.idempotencyKey.slice(15)] : []));
    const topUps = topUpIds.length ? await db.topUpRequest.findMany({ where: { id: { in: topUpIds } }, select: { id: true, userId: true } }) : [];
    const owner = new Map(topUps.map((t) => [t.id, t.userId]));
    const perFriend = new Map<string, number>();
    for (const e of entries) {
      const key = e.idempotencyKey;
      const friend = key.startsWith("referral:first:") ? key.slice(15) : owner.get(key.slice(15));
      if (friend) perFriend.set(friend, (perFriend.get(friend) ?? 0) + e.bonusDelta);
    }
    const body: ReferralDto = {
      rewarded: [...perFriend.values()].filter((v) => v > 0).length,
      friends: people.map((p) => ({ name: p.name, avatarUrl: p.avatarUrl, joinedAt: p.createdAt.toISOString(), earned: perFriend.get(p.id) ?? 0 })),
      siteLink: `${env.WEB_URL}/login?ref=${userId}`,
      botLink: bot ? `https://t.me/${bot}?start=ref_${userId}` : null,
      invited,
      earned: earned._sum.bonusDelta ?? 0,
      inviterBonus: settings["referral.inviterBonus"],
      percent: settings["referral.percent"],
      months: settings["referral.months"],
    };
    res.json(body);
  });

  router.get("/notifications", requireAuth, async (req, res) => {
    const rows = await db.notification.findMany({ where: { userId: req.user!.id }, orderBy: { createdAt: "desc" }, take: 50 });
    const body: NotificationDto[] = rows.map((n) => ({
      id: n.id,
      title: n.title,
      body: n.body,
      link: n.link,
      read: n.readAt !== null,
      createdAt: n.createdAt.toISOString(),
    }));
    res.json(body);
  });

  router.post("/notifications/read", requireAuth, async (req, res) => {
    const { ids } = parse(readBody, req.body ?? {});
    await db.notification.updateMany({
      where: { userId: req.user!.id, readAt: null, ...(ids ? { id: { in: ids } } : {}) },
      data: { readAt: new Date() },
    });
    res.json({ ok: true });
  });

  router.get("/support", requireAuth, async (req, res) => {
    const rows = await db.supportMessage.findMany({ where: { userId: req.user!.id }, orderBy: { createdAt: "desc" }, take: 50 });
    const body: SupportMessageDto[] = rows
      .reverse()
      .map((m) => ({ id: m.id, fromAdmin: m.fromAdmin, body: m.body, createdAt: m.createdAt.toISOString() }));
    res.json(body);
  });

  router.post("/support", requireAuth, supportLimit, async (req, res) => {
    const { text } = parse(supportBody, req.body);
    await db.supportMessage.create({ data: { userId: req.user!.id, body: text } });
    res.status(201).json({ ok: true });
  });

  return router;
}
