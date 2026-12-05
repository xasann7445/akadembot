import { Router } from "express";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { findWizard, type Answers, type DraftDto, type ServiceId } from "@akadembot/shared";
import { requireAuth } from "../auth/session.js";
import type { Db } from "../db.js";
import { HttpError } from "../lib/errors.js";
import { parse } from "../lib/validate.js";

const body = z.object({
  step: z.number().int().min(0).max(50),
  data: z.record(z.string().max(40), z.unknown()),
});

export function draftRoutes(db: Db) {
  const router = Router();
  const wizardOf = (service: string) => {
    const wizard = findWizard(service);
    if (!wizard) throw new HttpError(404, "not_found");
    return wizard;
  };

  router.get("/drafts/:service", requireAuth, async (req, res) => {
    const { service } = wizardOf(String(req.params.service));
    const draft = await db.draft.findUnique({ where: { userId_service: { userId: req.user!.id, service } } });
    const dto: DraftDto | null = draft && {
      service: draft.service as ServiceId,
      step: draft.step,
      data: draft.data as unknown as Answers,
      updatedAt: draft.updatedAt.toISOString(),
    };
    res.json({ draft: dto });
  });

  router.put("/drafts/:service", requireAuth, async (req, res) => {
    const wizard = wizardOf(String(req.params.service));
    const { step, data } = parse(body, req.body);
    if (JSON.stringify(data).length > 20_000) throw new HttpError(400, "invalid_input");
    // Faqat shu wizard maydonlari saqlanadi.
    const known = Object.fromEntries(Object.entries(data).filter(([key]) => wizard.steps.some((s) => s.id === key)));
    const title = typeof known.topic === "string" && known.topic.trim() ? known.topic.trim().slice(0, 200) : null;
    const values = { step, title, data: known as Prisma.InputJsonObject };
    const userId = req.user!.id;
    await db.draft.upsert({
      where: { userId_service: { userId, service: wizard.service } },
      create: { userId, service: wizard.service, ...values },
      update: values,
    });
    res.json({ ok: true });
  });

  router.delete("/drafts/:service", requireAuth, async (req, res) => {
    const { service } = wizardOf(String(req.params.service));
    await db.draft.deleteMany({ where: { userId: req.user!.id, service } });
    res.json({ ok: true });
  });

  return router;
}
