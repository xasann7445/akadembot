import path from "node:path";
import type { Job } from "@prisma/client";
import type { Answers } from "@akadembot/shared";
import { generationAvailable } from "../ai/availability.js";
import { trackedAi, type AiProvider } from "../ai/index.js";
import { captureCharge, refundCharge } from "../billing/ledger.js";
import type { Db } from "../db.js";
import type { Env } from "../env.js";
import { createStorage, type Storage } from "../files/storage.js";
import { notify } from "../notify/index.js";
import { rewardFirstJob } from "../referral/rewards.js";
import { GENERATORS } from "./generators/index.js";
import { hub } from "./hub.js";
import type { GeneratedOutput, Generator } from "./types.js";

const MAX_ATTEMPTS = 3;
/** Shuncha vaqt yangilanmagan qulf egasiz hisoblanadi (ishchi qulagan). */
const STALE_MINUTES = 3;
const HEARTBEAT_MS = 20_000;

export interface WorkerDeps {
  db: Db;
  env: Env;
  ai: AiProvider;
  generators?: Partial<Record<string, Generator>>;
  /** Ish muvaffaqiyatli tugagach (Telegramga yuborish) */
  onDone?: (job: Job) => Promise<void>;
}

/** Navbatdagi bitta ishni qulflab oladi. Parallel ishchilar bir ishni olmaydi. */
export async function claimJob(db: Db): Promise<Job | null> {
  const rows = await db.$queryRaw<{ id: string }[]>`
    UPDATE "Job" SET
      "status" = 'PROCESSING',
      "lockedAt" = (now() AT TIME ZONE 'UTC'),
      "startedAt" = COALESCE("startedAt", (now() AT TIME ZONE 'UTC')),
      "attempts" = "attempts" + 1,
      "progress" = 0
    WHERE "id" = (
      SELECT "id" FROM "Job"
      WHERE "status" = 'QUEUED'
         OR ("status" = 'PROCESSING' AND "lockedAt" < (now() AT TIME ZONE 'UTC') - make_interval(mins => ${STALE_MINUTES}::int))
      ORDER BY "createdAt"
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    RETURNING "id"`;
  return rows[0] ? db.job.findUniqueOrThrow({ where: { id: rows[0].id } }) : null;
}

/** Faqat shu urinish egasi yozsin: boshqa ishchi qayta olgan boʻlsa, yozilmaydi. */
const owned = (job: Job) => ({ id: job.id, status: "PROCESSING" as const, attempts: job.attempts });

export async function failJob(db: Db, job: Job, reason: string) {
  await db.$transaction(async (tx) => {
    const { count } = await tx.job.updateMany({
      where: owned(job),
      data: { status: "FAILED", error: reason.slice(0, 1000), finishedAt: new Date(), lockedAt: null },
    });
    if (count !== 1) return;
    const refunded = await refundCharge(tx, job.id, { note: "generation_failed" });
    await notify(tx, job.userId, "jobFailed", { title: job.title, amount: refunded ? job.price : 0 }, `/tasks/${job.id}`);
  });
  hub.finish(job.id);
}

async function completeJob(db: Db, storage: Storage, job: Job, folder: string, output: GeneratedOutput) {
  const saved: (GeneratedOutput["files"][number] & { storagePath: string })[] = [];
  for (const file of output.files) {
    const extension = file.kind.toLowerCase();
    saved.push({ ...file, storagePath: await storage.save(folder, extension, file.data) });
  }
  return db.$transaction(async (tx) => {
    const { count } = await tx.job.updateMany({
      where: owned(job),
      data: { status: "DONE", progress: 100, result: output.result, words: output.words ?? null, finishedAt: new Date(), lockedAt: null, error: null },
    });
    if (count !== 1) return false;
    await tx.generatedFile.deleteMany({ where: { jobId: job.id } });
    await tx.generatedFile.createMany({
      data: saved.map((f) => ({
        jobId: job.id,
        userId: job.userId,
        kind: f.kind,
        name: f.name,
        storagePath: f.storagePath,
        size: f.data.length,
      })),
    });
    await captureCharge(tx, job.id);
    await rewardFirstJob(tx, job.userId);
    await notify(tx, job.userId, "jobDone", { title: job.title }, `/tasks/${job.id}`);
    return true;
  });
}

export const jobFolder = (job: { userId: string; id: string }) => path.posix.join("jobs", job.userId, job.id);

export async function runJob(deps: WorkerDeps, job: Job) {
  const { db, env } = deps;
  const storage = createStorage(env.FILES_DIR);
  // Sozlama oʻzgarishidan oldin navbatda qolgan ish: pul qaytariladi.
  if (!generationAvailable(env, deps.ai)) return failJob(db, job, "AI xizmati sozlanmagan");
  if (job.attempts > MAX_ATTEMPTS) return failJob(db, job, "Urinishlar tugadi");

  const generator = (deps.generators ?? GENERATORS)[job.service];
  const heartbeat = setInterval(() => {
    db.job.updateMany({ where: owned(job), data: { lockedAt: new Date() } }).catch(() => {});
  }, HEARTBEAT_MS);
  hub.reset(job.id);
  hub.update(job.id);
  try {
    if (!generator) throw new Error(`Generator yoʻq: ${job.service}`);
    const user = await db.user.findUniqueOrThrow({ where: { id: job.userId }, select: { name: true } });
    const folder = jobFolder(job);
    const output = await generator({
      db,
      env,
      storage,
      job,
      folder,
      userName: user.name,
      answers: job.input as unknown as Answers,
      ai: trackedAi(db, deps.ai, { userId: job.userId, jobId: job.id, service: job.service }),
      async progress(percent) {
        await db.job.updateMany({ where: owned(job), data: { progress: Math.round(percent), lockedAt: new Date() } });
        hub.update(job.id);
      },
      stream: (delta) => hub.append(job.id, delta),
    });
    if (await completeJob(db, storage, job, folder, output)) {
      await deps.onDone?.(job).catch((error) => console.error("onDone:", error));
    }
  } catch (error) {
    console.error(`Ish ${job.id} (${job.service}) xatosi:`, error);
    await failJob(db, job, (error as Error).message);
  } finally {
    clearInterval(heartbeat);
    hub.finish(job.id);
  }
}

export async function processNextJob(deps: WorkerDeps): Promise<boolean> {
  const job = await claimJob(deps.db);
  if (!job) return false;
  await runJob(deps, job);
  return true;
}

export function startWorker(deps: WorkerDeps, { concurrency = 2, pollMs = 2000 } = {}) {
  let running = 0;
  let stopped = false;
  let claiming = false;

  const tick = async () => {
    if (stopped || claiming) return;
    claiming = true;
    try {
      while (!stopped && running < concurrency) {
        const job = await claimJob(deps.db);
        if (!job) break;
        running++;
        void runJob(deps, job)
          .catch((error) => console.error("worker:", error))
          .finally(() => {
            running--;
            void tick();
          });
      }
    } catch (error) {
      console.error("navbat:", (error as Error).message);
    } finally {
      claiming = false;
    }
  };

  const timer = setInterval(() => void tick(), pollMs);
  void tick();
  return {
    wake: () => void tick(),
    stop() {
      stopped = true;
      clearInterval(timer);
    },
  };
}
