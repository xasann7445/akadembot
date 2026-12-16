import { Router } from "express";
import { z } from "zod";
import { ADMIN_RANGES, type AdminCardDto, type AdminEventsDto, type AdminMemberDto, type AdminUnmatchedDto } from "@akadembot/shared";
import { audit } from "../admin/audit.js";
import { adminOverview } from "../admin/overview.js";
import { PERMISSIONS, type Roles } from "../auth/roles.js";
import { applyCard } from "../billing/card.js";
import { approveTopUp } from "../billing/topup.js";
import type { Db } from "../db.js";
import type { Env } from "../env.js";
import { HttpError } from "../lib/errors.js";
import { parse } from "../lib/validate.js";
import type { Bot } from "../telegram/bot.js";

const UNMATCHED = ["unmatched", "ambiguous"];
const WEEK = 7 * 86_400_000;

const permissions = z.array(z.enum(PERMISSIONS)).max(PERMISSIONS.length).transform((list) => [...new Set(list)]);
const addBody = z.object({ userId: z.string().min(1).max(60), permissions }).strict();
const patchBody = z.object({ permissions }).strict();
const cardBody = z.object({
  number: z.string().trim().transform((v) => v.replace(/[\s-]/g, "")).pipe(z.string().regex(/^\d{16,19}$/)),
  holder: z.string().trim().max(100).nullable(),
});

/**
 * Admin panelning yangi endpointlari: koʻrsatkichlar, moslanmagan kirimlar, adminlar, karta.
 * Ruxsat adminGuard da boʻlim boʻyicha tekshiriladi (auth/admin.ts); /admins va /card roʻyxatda yoʻq, yaʼni faqat egaga.
 */
export function adminPanelRoutes(db: Db, env: Env, roles: Roles, bot: Bot | null) {
  const router = Router();

  // ---------- Koʻrsatkichlar ----------
  router.get("/stats", async (req, res, next) => {
    // range siz soʻrov eski dashboard javobiga (admin.ts) oʻtadi.
    if (req.query.range === undefined) return next();
    res.json(await adminOverview(db, parse(z.enum(ADMIN_RANGES), req.query.range)));
  });

  // ---------- Qoʻngʻiroq ----------
  router.get("/events", async (req, res) => {
    const body: AdminEventsDto = { pending: 0, unmatched: 0 };
    const access = req.admin!;
    if (access.role === "owner" || access.permissions.includes("payments")) {
      [body.pending, body.unmatched] = await Promise.all([
        db.topUpRequest.count({ where: { status: "PENDING", OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] } }),
        db.smsEvent.count({ where: { outcome: { in: UNMATCHED }, createdAt: { gte: new Date(Date.now() - WEEK) } } }),
      ]);
    }
    res.json(body);
  });

  // ---------- Moslanmagan kirimlar ----------
  const candidateWhere = (amount: number) => ({
    status: { in: ["PENDING" as const, "EXPIRED" as const] },
    createdAt: { gte: new Date(Date.now() - WEEK) },
    OR: [{ uniqueAmount: amount }, { amount }],
  });

  router.get("/payments/unmatched", async (req, res) => {
    const events = await db.smsEvent.findMany({ where: { outcome: { in: UNMATCHED } }, orderBy: { createdAt: "desc" }, take: 50 });
    const body: AdminUnmatchedDto[] = await Promise.all(
      events.map(async (e) => ({
        id: e.id,
        amount: e.amount,
        outcome: e.outcome,
        createdAt: e.createdAt.toISOString(),
        text: req.admin!.role === "owner" ? e.text : null,
        candidates:
          e.amount === null
            ? []
            : (await db.topUpRequest.findMany({ where: candidateWhere(e.amount), include: { user: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 10 })).map((t) => ({
                id: t.id,
                userName: t.user.name,
                amount: t.amount,
                uniqueAmount: t.uniqueAmount,
                status: t.status,
                createdAt: t.createdAt.toISOString(),
              })),
      })),
    );
    res.json(body);
  });

  router.post("/payments/unmatched/approve", async (req, res) => {
    const input = parse(z.object({ eventId: z.string().min(1).max(200), topUpId: z.string().min(1).max(60) }), req.body);
    const event = await db.smsEvent.findUnique({ where: { id: input.eventId } });
    if (!event || event.amount === null) throw new HttpError(404, "not_found");
    if (!UNMATCHED.includes(event.outcome)) throw new HttpError(409, "already_reviewed");
    // Faqat summasi shu kirimga mos soʻrov tasdiqlanadi.
    const target = await db.topUpRequest.findFirst({ where: { id: input.topUpId, ...candidateWhere(event.amount) } });
    if (!target) throw new HttpError(409, "already_reviewed");
    if (req.admin!.role !== "owner" && target.userId === req.user!.id) throw new HttpError(403, "own_topup");
    const amount = event.amount;
    await approveTopUp(
      db,
      target.id,
      async (tx, t) => {
        // Bitta kirim bir marta ishlatiladi: parallel tasdiqda ikkinchisi butunlay bekor boʻladi.
        const { count } = await tx.smsEvent.updateMany({ where: { id: event.id, outcome: { in: UNMATCHED } }, data: { outcome: "paid", topUpId: t.id } });
        if (count !== 1) throw new HttpError(409, "already_reviewed");
        await audit(tx, req.user!.id, "topup.approve_unmatched", t.id, { amount, userId: t.userId });
      },
      req.user!.name,
      { paidAt: event.createdAt, smsId: event.id, amount },
      ["PENDING", "EXPIRED"],
    );
    void bot?.afterReview(target.id).catch((e: Error) => console.error("telegram topup:", e.name));
    res.json({ ok: true });
  });

  // ---------- Adminlar (faqat ega) ----------
  const telegramId = z.string().min(1).max(100);

  async function members(): Promise<AdminMemberDto[]> {
    const list = await roles.list();
    const ids = list.map((a) => a.telegramId);
    const [accounts, rows] = await Promise.all([
      db.authAccount.findMany({ where: { provider: "TELEGRAM", providerUserId: { in: ids } }, include: { user: { select: { id: true, name: true } } } }),
      db.adminMember.findMany({ where: { telegramId: { in: ids } } }),
    ]);
    return list.map((a) => {
      const account = accounts.find((x) => x.providerUserId === a.telegramId);
      return {
        telegramId: a.telegramId,
        role: a.role,
        permissions: a.permissions,
        userId: account?.user.id ?? null,
        name: account?.user.name ?? null,
        username: account?.username ?? null,
        addedAt: rows.find((r) => r.telegramId === a.telegramId)?.createdAt.toISOString() ?? null,
      };
    });
  }

  router.get("/admins", async (_req, res) => {
    res.json({ items: await members(), ownerLocked: Boolean(env.OWNER_TELEGRAM_ID) });
  });

  router.post("/admins", async (req, res) => {
    const input = parse(addBody, req.body);
    const account = await db.authAccount.findFirst({ where: { userId: input.userId, provider: "TELEGRAM" }, include: { user: true } });
    if (!account) throw new HttpError(409, "telegram_not_linked");
    if (account.user.blockedAt) throw new HttpError(409, "account_blocked");
    if (await roles.of(account.providerUserId)) throw new HttpError(409, "admin_exists");
    await db.$transaction(async (tx) => {
      await tx.adminMember.upsert({
        where: { telegramId: account.providerUserId },
        create: { telegramId: account.providerUserId, permissions: input.permissions, addedBy: req.user!.id },
        update: { role: "ADMIN", permissions: input.permissions, addedBy: req.user!.id },
      });
      await audit(tx, req.user!.id, "admin.add", input.userId, { name: account.user.name, permissions: input.permissions });
    });
    const notified = bot ? await bot.notifyNewAdmin(account.providerUserId) : false;
    res.status(201).json({ ok: true, notified });
  });

  /** Ega ustida hech qanday amal yoʻq: oʻchirish, pasaytirish, ruxsatini oʻzgartirish. */
  async function subAdmin(raw: unknown) {
    const access = await roles.of(parse(telegramId, raw));
    if (!access) throw new HttpError(404, "not_found");
    if (access.role === "owner") throw new HttpError(409, "owner_protected");
    return access;
  }

  router.patch("/admins/:telegramId", async (req, res) => {
    const input = parse(patchBody, req.body);
    const target = await subAdmin(req.params.telegramId);
    await db.$transaction(async (tx) => {
      await tx.adminMember.update({ where: { telegramId: target.telegramId }, data: { permissions: input.permissions } });
      await audit(tx, req.user!.id, "admin.permissions", target.telegramId, { from: target.permissions, to: input.permissions });
    });
    res.json({ ok: true });
  });

  router.delete("/admins/:telegramId", async (req, res) => {
    const target = await subAdmin(req.params.telegramId);
    await db.$transaction(async (tx) => {
      await tx.adminMember.delete({ where: { telegramId: target.telegramId } });
      await audit(tx, req.user!.id, "admin.remove", target.telegramId);
    });
    res.json({ ok: true });
  });

  /** Egalikni topshirish: alohida tasdiq soʻzi bilan. Eski ega hamma ruxsatli kichik admin boʻlib qoladi. */
  router.post("/admins/:telegramId/make-owner", async (req, res) => {
    const input = parse(z.object({ confirm: z.string() }), req.body);
    if (input.confirm !== "ASOSIY") throw new HttpError(400, "confirm_required");
    if (env.OWNER_TELEGRAM_ID) throw new HttpError(409, "owner_locked");
    const target = await subAdmin(req.params.telegramId);
    await db.$transaction(async (tx) => {
      await tx.adminMember.updateMany({ where: { role: "OWNER" }, data: { role: "ADMIN", permissions: [...PERMISSIONS] } });
      await tx.adminMember.update({ where: { telegramId: target.telegramId }, data: { role: "OWNER", permissions: [] } });
      await audit(tx, req.user!.id, "admin.make_owner", target.telegramId);
    });
    res.json({ ok: true });
  });

  // ---------- Toʻlov kartasi (faqat ega) ----------
  const cardDto = async (): Promise<AdminCardDto> => {
    const row = await db.cardSetting.findUnique({ where: { id: "main" } });
    if (row) return { number: row.number, holder: row.holder, source: "panel" };
    return env.CARD_NUMBER ? { number: env.CARD_NUMBER, holder: env.CARD_HOLDER ?? null, source: "env" } : { number: null, holder: null, source: "none" };
  };

  router.get("/card", async (_req, res) => {
    res.json(await cardDto());
  });

  router.put("/card", async (req, res) => {
    const input = parse(cardBody, req.body);
    const data = { number: input.number, holder: input.holder || null };
    await db.$transaction(async (tx) => {
      await tx.cardSetting.upsert({ where: { id: "main" }, create: data, update: data });
      await audit(tx, req.user!.id, "card.update", null, { last4: input.number.slice(-4) });
    });
    await applyCard(db, env);
    res.json(await cardDto());
  });

  return router;
}
