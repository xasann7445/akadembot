import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../auth/session.js";
import type { Db } from "../db.js";
import { createJob } from "../jobs/create.js";
import { toJobDto } from "../jobs/dto.js";
import { HttpError } from "../lib/errors.js";
import { getSettings } from "../lib/settings.js";
import { parse } from "../lib/validate.js";

const createBody = z.object({
  service: z.string(),
  answers: z.record(z.string(), z.unknown()),
  requestKey: z.string().min(8).max(80),
  expectedPrice: z.number().int().nonnegative().optional(),
});

export function jobRoutes(db: Db, onJobCreated: () => void) {
  const router = Router();

  router.get("/pricing", requireAuth, async (_req, res) => {
    res.json(await getSettings(db));
  });

  router.post("/jobs", requireAuth, async (req, res) => {
    const input = parse(createBody, req.body);
    const job = await createJob(db, req.user!.id, input);
    onJobCreated();
    res.status(201).json(toJobDto(job));
  });

  router.get("/jobs/:id", requireAuth, async (req, res) => {
    const job = await db.job.findFirst({
      where: { id: String(req.params.id), userId: req.user!.id, deletedAt: null },
      include: { files: true },
    });
    if (!job) throw new HttpError(404, "not_found");
    res.json(toJobDto(job));
  });

  return router;
}
