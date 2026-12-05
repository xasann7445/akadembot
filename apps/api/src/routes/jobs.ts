import { Router, type Response } from "express";
import { z } from "zod";
import { requireAuth } from "../auth/session.js";
import type { Db } from "../db.js";
import type { Env } from "../env.js";
import { createStorage } from "../files/storage.js";
import { createJob } from "../jobs/create.js";
import { toJobDetail, toJobDto } from "../jobs/dto.js";
import { hub } from "../jobs/hub.js";
import { jobFolder } from "../jobs/worker.js";
import { HttpError } from "../lib/errors.js";
import { getSettings } from "../lib/settings.js";
import { parse } from "../lib/validate.js";

const createBody = z.object({
  service: z.string(),
  answers: z.record(z.string(), z.unknown()),
  requestKey: z.string().min(8).max(80),
  expectedPrice: z.number().int().nonnegative().optional(),
});

const PAGE = 20;

export function jobRoutes(db: Db, env: Env, onJobCreated: () => void) {
  const router = Router();
  const storage = createStorage(env.FILES_DIR);

  const own = async (id: string, userId: string) => {
    const job = await db.job.findFirst({ where: { id, userId, deletedAt: null }, include: { files: true } });
    if (!job) throw new HttpError(404, "not_found");
    return job;
  };

  router.get("/pricing", requireAuth, async (_req, res) => {
    res.json(await getSettings(db));
  });

  router.post("/jobs", requireAuth, async (req, res) => {
    const input = parse(createBody, req.body);
    const job = await createJob(db, req.user!.id, input);
    onJobCreated();
    res.status(201).json(toJobDto(job));
  });

  router.get("/jobs", requireAuth, async (req, res) => {
    const before = typeof req.query.before === "string" ? new Date(req.query.before) : undefined;
    const jobs = await db.job.findMany({
      where: {
        userId: req.user!.id,
        deletedAt: null,
        ...(before && !Number.isNaN(before.getTime()) ? { createdAt: { lt: before } } : {}),
      },
      include: { files: true },
      orderBy: { createdAt: "desc" },
      take: PAGE + 1,
    });
    res.json({ jobs: jobs.slice(0, PAGE).map(toJobDto), more: jobs.length > PAGE });
  });

  router.get("/jobs/:id", requireAuth, async (req, res) => {
    res.json(toJobDetail(await own(String(req.params.id), req.user!.id)));
  });

  /** Server-Sent Events: holat, foiz va yozilayotgan matn. */
  router.get("/jobs/:id/events", requireAuth, async (req, res) => {
    const userId = req.user!.id;
    const job = await own(String(req.params.id), userId);

    res.set({
      "content-type": "text/event-stream; charset=utf-8",
      // no-transform: proksi siqib, oqimni ushlab qolmasin
      "cache-control": "no-cache, no-transform",
      "x-accel-buffering": "no",
      connection: "keep-alive",
    });
    res.flushHeaders();
    const send = (target: Response, event: string, data: unknown) => {
      target.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    let last = JSON.stringify(toJobDto(job));
    let closed = false;
    send(res, "snapshot", { job: JSON.parse(last), text: hub.text(job.id) });

    const finished = (status: string) => status === "done" || status === "failed";
    if (finished(job.status.toLowerCase())) return res.end();

    let checking = false;
    const check = async () => {
      if (checking || closed) return;
      checking = true;
      try {
        const fresh = await db.job.findFirst({ where: { id: job.id, userId }, include: { files: true } });
        if (closed) return;
        if (!fresh) return res.end();
        const dto = toJobDto(fresh);
        const serialized = JSON.stringify(dto);
        if (serialized !== last) {
          last = serialized;
          send(res, "status", dto);
        }
        if (finished(dto.status)) res.end();
      } catch (error) {
        console.error("sse:", (error as Error).message);
      } finally {
        checking = false;
      }
    };

    const unsubscribe = hub.subscribe(job.id, (event) => {
      if (event.type === "delta") send(res, "delta", { text: event.text });
      else void check();
    });
    const poll = setInterval(() => void check(), 1500);
    const ping = setInterval(() => res.write(": ping\n\n"), 15_000);
    res.on("close", () => {
      closed = true;
      unsubscribe();
      clearInterval(poll);
      clearInterval(ping);
    });
  });

  router.delete("/jobs/:id", requireAuth, async (req, res) => {
    const job = await own(String(req.params.id), req.user!.id);
    // Faol ishni oʻchirib boʻlmaydi: puli hali ushlab turilibdi.
    const { count } = await db.job.updateMany({
      where: { id: job.id, status: { in: ["DONE", "FAILED"] } },
      data: { deletedAt: new Date() },
    });
    if (count !== 1) throw new HttpError(409, "job_active");
    await db.generatedFile.deleteMany({ where: { jobId: job.id } });
    await storage.remove(jobFolder(job));
    res.json({ ok: true });
  });

  router.get("/files/:id", requireAuth, async (req, res) => {
    const file = await db.generatedFile.findFirst({ where: { id: String(req.params.id), userId: req.user!.id } });
    if (!file) throw new HttpError(404, "not_found");
    res.download(storage.resolve(file.storagePath), file.name, { dotfiles: "allow" }, (error) => {
      if (error && !res.headersSent) res.status(404).json({ error: "not_found" });
    });
  });

  return router;
}
