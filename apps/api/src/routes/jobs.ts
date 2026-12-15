import { Router, type Response } from "express";
import { z } from "zod";
import { requireAuth } from "../auth/session.js";
import type { Db } from "../db.js";
import type { Env } from "../env.js";
import { findSoffice, toPdf } from "../documents/pdf.js";
import { createStorage, safeName } from "../files/storage.js";
import type { Bot } from "../telegram/bot.js";
import { createJob } from "../jobs/create.js";
import { toJobDetail, toJobDto } from "../jobs/dto.js";
import { hub } from "../jobs/hub.js";
import { busy } from "../jobs/lock.js";
import { awaitingTemplate, confirmTemplate, saveOverrides, switchTemplate, templateOptions } from "../jobs/switch-template.js";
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

export function jobRoutes(db: Db, env: Env, onJobCreated: () => void, bot: Bot | null, available: boolean) {
  const router = Router();
  const storage = createStorage(env.FILES_DIR);
  const soffice = findSoffice(env.SOFFICE_PATH);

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
    const job = await createJob(db, req.user!.id, input, available);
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
    res.json(toJobDetail(await own(String(req.params.id), req.user!.id), soffice !== null));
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

  /** Tayyor taqdimotni boshqa shablonda qayta chizadi (AI chaqirilmaydi, pul yechilmaydi). */
  router.post("/jobs/:id/template", requireAuth, async (req, res) => {
    const { template } = parse(z.object({ template: z.string().min(1).max(80) }), req.body);
    const { job } = await switchTemplate(db, storage, String(req.params.id), req.user!.id, template);
    res.json(toJobDetail(job, Boolean(soffice)));
  });

  /** Qoʻlda tahrirlangan elementlar (faqat egasi): AI va pulsiz, .pptx qayta yasaladi. */
  router.patch("/jobs/:id/overrides", requireAuth, async (req, res) => {
    const { overrides } = parse(z.object({ overrides: z.record(z.string(), z.unknown()) }), req.body);
    const { job } = await saveOverrides(db, storage, String(req.params.id), req.user!.id, overrides);
    res.json(toJobDetail(job, Boolean(soffice)));
  });

  /** Almashtirish oynasi: faol shablonlar va qaysi slaydlarga matn sigʻmasligi (hisob-kitob, AI yoʻq). */
  router.get("/jobs/:id/templates", requireAuth, async (req, res) => {
    res.json(await templateOptions(db, String(req.params.id), req.user!.id));
  });

  /** «Tasdiqlash»: tanlangan shablonda yakuniy .pptx yasaladi (AI va pulsiz). */
  router.post("/jobs/:id/confirm", requireAuth, async (req, res) => {
    const { template } = parse(z.object({ template: z.string().min(1).max(80) }), req.body);
    const { job } = await confirmTemplate(db, storage, String(req.params.id), req.user!.id, template);
    // Taqdimot fayli endi tayyor: hisobot kanaliga ham tashlanadi
    void bot?.logChannel.logFiles(job).catch((e: Error) => console.error("log kanali:", e.message));
    res.json(toJobDetail(job, Boolean(soffice)));
  });

  router.post("/jobs/:id/pdf", requireAuth, async (req, res) => {
    const job = await own(String(req.params.id), req.user!.id);
    // Shablon tasdiqlanmaguncha fayl ham, PDF ham yoʻq
    if (awaitingTemplate(job)) throw new HttpError(409, "template_pending");
    const source = job.files.find((f) => f.kind === "PPTX");
    if (!soffice) throw new HttpError(503, "pdf_unavailable");
    if (job.status !== "DONE" || !source) throw new HttpError(409, "job_active");
    if (!job.files.some((f) => f.kind === "PDF")) {
      const data = await toPdf(soffice, storage.resolve(source.storagePath)).catch((error: Error) => {
        console.error("pdf:", error.message);
        throw new HttpError(502, "pdf_failed");
      });
      const storagePath = await storage.save(jobFolder(job), "pdf", data);
      await db.generatedFile.create({
        data: { jobId: job.id, userId: job.userId, kind: "PDF", name: safeName(job.title, "pdf"), storagePath, size: data.length },
      });
    }
    res.json(toJobDetail(await own(job.id, job.userId), true));
  });

  router.post("/jobs/:id/telegram", requireAuth, async (req, res) => {
    const job = await own(String(req.params.id), req.user!.id);
    if (awaitingTemplate(job)) throw new HttpError(409, "template_pending");
    if (!bot) throw new HttpError(503, "telegram_not_configured");
    if (job.status !== "DONE") throw new HttpError(409, "job_active");
    const result = await bot.sendJob(job);
    if (result === "not_linked") throw new HttpError(409, "telegram_not_linked");
    if (result === "not_started") throw new HttpError(409, "telegram_not_started");
    if (result === "failed") throw new HttpError(502, "telegram_failed");
    res.json({ ok: true });
  });

  router.get("/jobs/:id/images/:name", requireAuth, async (req, res) => {
    const job = await own(String(req.params.id), req.user!.id);
    const name = String(req.params.name);
    // Nomni oʻzimiz yaratganmiz: boshqa shakldagi hamma narsa rad etiladi.
    if (!/^[a-f0-9]{24}\.(png|jpg)$/.test(name)) throw new HttpError(404, "not_found");
    const data = await storage.read(`${jobFolder(job)}/images/${name}`).catch(() => null);
    if (!data) throw new HttpError(404, "not_found");
    res.set("cache-control", "private, max-age=86400");
    res.type(name.endsWith(".png") ? "png" : "jpeg").send(data);
  });

  router.get("/files/:id", requireAuth, async (req, res) => {
    const file = await db.generatedFile.findFirst({ where: { id: String(req.params.id), userId: req.user!.id } });
    if (!file) throw new HttpError(404, "not_found");
    // Taqdimotni yuklab olish yetkazish hisoblanadi: shundan keyin shablon va tahrir qotadi (bir marta yoziladi)
    if (file.kind === "PPTX" || file.kind === "PDF") {
      if (busy.has(file.jobId)) throw new HttpError(409, "job_active");
      await db.job.updateMany({ where: { id: file.jobId, service: "presentation", deliveredAt: null }, data: { deliveredAt: new Date() } });
    }
    res.download(storage.resolve(file.storagePath), file.name, { dotfiles: "allow" }, (error) => {
      if (error && !res.headersSent) res.status(404).json({ error: "not_found" });
    });
  });

  return router;
}
