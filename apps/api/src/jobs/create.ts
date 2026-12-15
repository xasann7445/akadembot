import { Prisma, type Job } from "@prisma/client";
import { calcPrice, findService, findWizard, validateAnswers, type ServiceId } from "@akadembot/shared";
import { freeJobAvailable, holdFunds } from "../billing/ledger.js";
import type { Db } from "../db.js";
import { HttpError } from "../lib/errors.js";
import { getSettings } from "../lib/settings.js";
import { jobTitle, resolveAnswers } from "./resolve.js";

export interface CreateJobInput {
  service: string;
  answers: Record<string, unknown>;
  /** Takroriy soʻrovni aniqlash uchun brauzer yaratgan kalit */
  requestKey: string;
  /** Foydalanuvchiga koʻrsatilgan narx; oʻzgargan boʻlsa rad etamiz */
  expectedPrice?: number;
}

export async function createJob(db: Db, userId: string, input: CreateJobInput, available: boolean): Promise<Job> {
  const service = findService(input.service);
  const wizard = findWizard(input.service);
  if (!service?.available || !wizard) throw new HttpError(400, "service_unavailable");

  const existing = await db.job.findUnique({ where: { userId_requestKey: { userId, requestKey: input.requestKey } } });
  if (existing) return existing;
  // Ish yaratilmaydi, pul ushlanmaydi, qoralama saqlanib qoladi.
  if (!available) throw new HttpError(503, "generation_unavailable");

  const checked = validateAnswers(wizard, input.answers);
  if (!checked.ok) throw new HttpError(400, "invalid_input");
  const answers = await resolveAnswers(db, userId, wizard, checked.answers);

  const fullPrice = calcPrice(service.id as ServiceId, answers, await getSettings(db));
  // Birinchi ish bepul: toʻlov bosqichi oʻtkazib yuboriladi (narx 0). Huquq tranzaksiyada qulf ostida qayta tekshiriladi.
  const owner = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { freeUsed: true } });
  const free = await freeJobAvailable(db, userId, owner.freeUsed);
  const price = free ? 0 : fullPrice;
  if (input.expectedPrice !== undefined && input.expectedPrice !== price) throw new HttpError(409, "price_changed");

  try {
    return await db.$transaction(async (tx) => {
      const job = await tx.job.create({
        data: {
          userId,
          service: service.id,
          title: jobTitle(answers).slice(0, 200),
          input: answers as unknown as Prisma.InputJsonValue,
          price,
          requestKey: input.requestKey,
        },
      });
      await holdFunds(tx, { userId, jobId: job.id, price, free });
      await tx.draft.deleteMany({ where: { userId, service: service.id } });
      return tx.job.findUniqueOrThrow({ where: { id: job.id } });
    });
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
    const raced = await db.job.findUnique({ where: { userId_requestKey: { userId, requestKey: input.requestKey } } });
    if (raced) return raced;
    // Yagona boshqa cheklov: foydalanuvchida faol ish bor.
    throw new HttpError(409, "active_job_exists");
  }
}
