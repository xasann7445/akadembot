import { Router } from "express";
import { z } from "zod";
import { LOCALES, THEMES, type DashboardDto, type MeDto, type ServiceId } from "@akadembot/shared";
import type { Env } from "../env.js";
import type { Db } from "../db.js";
import { requireAuth, type SessionUser } from "../auth/session.js";
import type { Access } from "../auth/roles.js";
import { HttpError } from "../lib/errors.js";
import { freeJobAvailable } from "../billing/ledger.js";

const settingsBody = z
  .object({ locale: z.enum(LOCALES), theme: z.enum(THEMES) })
  .partial()
  .strict();

export function toMeDto(user: SessionUser, admin: Access | null, unread: number, available: boolean, freeJob: boolean): MeDto {
  const telegram = user.accounts.find((a) => a.provider === "TELEGRAM");
  return {
    id: user.id,
    name: user.name,
    avatarUrl: user.avatarUrl,
    locale: user.locale,
    theme: user.theme,
    realBalance: user.realBalance,
    bonusBalance: user.bonusBalance,
    freeJobAvailable: freeJob,
    isAdmin: Boolean(admin),
    admin: admin ? { role: admin.role, permissions: admin.permissions } : null,
    linked: { telegram: Boolean(telegram), google: user.accounts.some((a) => a.provider === "GOOGLE") },
    unreadNotifications: unread,
    generationAvailable: available,
  };
}

export function meRoutes(db: Db, env: Env, available: boolean) {
  const router = Router();

  router.get("/me", requireAuth, async (req, res) => {
    const userId = req.user!.id;
    const unread = await db.notification.count({ where: { userId, readAt: null } });
    const freeJob = await freeJobAvailable(db, userId, req.user!.freeUsed);
    res.json(toMeDto(req.user!, req.admin ?? null, unread, available, freeJob));
  });

  router.patch("/me", requireAuth, async (req, res) => {
    const parsed = settingsBody.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, "invalid_input");
    await db.user.update({ where: { id: req.user!.id }, data: parsed.data });
    res.json({ ok: true });
  });

  router.get("/dashboard", requireAuth, async (req, res) => {
    const userId = req.user!.id;
    // Oy boshi Toshkent vaqti (UTC+5) boʻyicha.
    const local = new Date(Date.now() + 5 * 3600_000);
    const monthStart = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - 5 * 3600_000);

    const [done, active, thisMonth, drafts, files] = await Promise.all([
      db.job.count({ where: { userId, status: "DONE", deletedAt: null } }),
      db.job.count({ where: { userId, status: { in: ["QUEUED", "PROCESSING"] } } }),
      db.job.count({ where: { userId, createdAt: { gte: monthStart } } }),
      db.draft.findMany({ where: { userId }, orderBy: { updatedAt: "desc" }, take: 5 }),
      db.generatedFile.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 6 }),
    ]);

    const body: DashboardDto = {
      stats: { done, active, thisMonth },
      drafts: drafts.map((d) => ({
        id: d.id,
        service: d.service as ServiceId,
        title: d.title,
        step: d.step,
        updatedAt: d.updatedAt.toISOString(),
      })),
      files: files.map((f) => ({
        id: f.id,
        jobId: f.jobId,
        name: f.name,
        kind: f.kind,
        createdAt: f.createdAt.toISOString(),
      })),
    };
    res.json(body);
  });

  return router;
}
