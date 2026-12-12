import { cleanOverrides, deckWarnings, isTypedDeck, type JobTemplateOptionDto, type TypedDeck } from "@akadembot/shared";
import type { Job } from "@prisma/client";
import type { Db } from "../db.js";
import { buildPptx } from "../documents/pptx.js";
import { safeName, type Storage } from "../files/storage.js";
import { HttpError } from "../lib/errors.js";
import { visibleTemplates } from "../templates/themes.js";
import { jobFolder } from "./worker.js";

import { assertNotDelivered, busy } from "./lock.js";

/** Matn tayyor, shablon hali tasdiqlanmagan (yangi oqim): fayl yoʻq, `input.template` yoʻq. */
export const awaitingTemplate = (job: Pick<Job, "service" | "status" | "input">) =>
  job.service === "presentation" && job.status === "DONE" && !(job.input as Record<string, unknown> | null)?.template;

async function ownedDeck(db: Db, jobId: string, userId: string) {
  const job = await db.job.findFirst({ where: { id: jobId, userId, deletedAt: null }, include: { files: true } });
  if (!job) throw new HttpError(404, "not_found");
  if (job.service !== "presentation") throw new HttpError(409, "template_unsupported");
  if (job.status !== "DONE" || !job.result) throw new HttpError(409, "job_active");
  const deck = job.result as unknown as TypedDeck;
  // Eski (layout) taqdimotlarda matn turlarga ajratilmagan: qayta chizib boʻlmaydi.
  if (!isTypedDeck(deck)) throw new HttpError(409, "template_unsupported");
  return { job, deck };
}

/**
 * Almashtirish oynasi uchun: har faol shablonda shu taqdimotning qaysi slaydlariga matn sigʻmasligi.
 * Faqat hisob-kitob (chizish emas): AI chaqirilmaydi, hech narsa yozilmaydi.
 */
export async function templateOptions(db: Db, jobId: string, userId: string): Promise<{ current: string | null; confirmed: boolean; items: JobTemplateOptionDto[] }> {
  const { job, deck } = await ownedDeck(db, jobId, userId);
  const confirmed = !awaitingTemplate(job);
  const items = (await visibleTemplates(db)).map(({ row, theme }) => ({
    id: theme.id,
    name: theme.name,
    category: row.category,
    previews: theme.previews ?? null,
    overflow: deckWarnings({ ...deck, theme: theme.id, themeData: theme }).map((w) => w.index),
  }));
  const current = String((job.input as Record<string, unknown>).template ?? "") || null;
  return { current, confirmed, items };
}

/**
 * «Tasdiqlash»: matni tayyor, shabloni hali tanlanmagan taqdimot yakuniy boʻladi — tanlangan shablonda .pptx
 * yasaladi va yuklab olish ochiladi. AI chaqirilmaydi, pul yechilmaydi (u ish yaratilganda ushlangan).
 * Tasdiqlangandan keyin ham shablonni almashtirish mumkin (switchTemplate).
 */
export async function confirmTemplate(db: Db, storage: Storage, jobId: string, userId: string, slug: string) {
  const { job, deck } = await ownedDeck(db, jobId, userId);
  if (!awaitingTemplate(job)) throw new HttpError(409, "already_confirmed");
  const target = (await visibleTemplates(db)).find((t) => t.theme.id === slug);
  if (!target) throw new HttpError(409, "template_unavailable");
  if (busy.has(job.id)) throw new HttpError(409, "job_active");
  busy.add(job.id);
  try {
    const next: TypedDeck = { ...deck, theme: target.theme.id, themeData: target.theme };
    const pptx = await buildPptx(next);
    const storagePath = await storage.save(jobFolder(job), "pptx", pptx);
    try {
      await db.$transaction(async (tx) => {
        // Qayta tekshiruv: ikki qurilmadan bir vaqtda tasdiqlansa ikkinchisi rad etiladi.
        const fresh = await tx.job.findUniqueOrThrow({ where: { id: job.id } });
        if (!awaitingTemplate(fresh)) throw new HttpError(409, "already_confirmed");
        await tx.generatedFile.create({ data: { jobId: job.id, userId, kind: "PPTX", name: safeName(job.title, "pptx"), storagePath, size: pptx.length } });
        await tx.job.update({ where: { id: job.id }, data: { result: next as never, input: { ...(job.input as object), template: slug, templateName: target.row.name } as never } });
      });
    } catch (error) {
      await storage.remove(storagePath).catch(() => {});
      throw error;
    }
    return { job: (await db.job.findUnique({ where: { id: job.id }, include: { files: true } }))!, deck: next, warnings: deckWarnings(next) };
  } finally {
    busy.delete(job.id);
  }
}

/**
 * Tayyor taqdimotni boshqa shablonda qayta chizadi: matn (JSON) oʻzgarmaydi, AI chaqirilmaydi, pul yechilmaydi.
 *
 * Fayllar: yangi .pptx eskisining oʻrniga yoziladi (versiya saqlanmaydi). Sabab: matn bir xil, qayta chizish
 * deterministik, shuning uchun foydalanuvchi istalgan vaqt boshqa shablonga (yoki avvalgisiga) qaytishi mumkin;
 * eski versiyalarni saqlash esa har almashtirishda disk va «qaysi fayl hozirgi» chalkashligini koʻpaytiradi.
 * Eskirgan PDF oʻchiriladi: u keyingi soʻrovda yangi .pptx dan yasaladi.
 * Eski fayllar yangilari yozilib, baza yangilangandan keyin oʻchadi: yarim yoʻlda uzilsa foydalanuvchida fayl qoladi.
 */
export async function switchTemplate(db: Db, storage: Storage, jobId: string, userId: string, slug: string) {
  const { job, deck } = await ownedDeck(db, jobId, userId);
  // Fayl yetkazilgan: shablon qotgan
  if (job.deliveredAt) throw new HttpError(409, "template_locked");
  // Shablon hali tasdiqlanmagan: avval «Tasdiqlash» (confirmTemplate)
  if (awaitingTemplate(job)) throw new HttpError(409, "template_pending");

  // Yangi shablon: tayyor va yoqilgan boʻlishi shart (nofaol yoki oʻchirilgan tanlanmaydi)
  const target = (await visibleTemplates(db)).find((t) => t.theme.id === slug);
  if (!target) throw new HttpError(409, "template_unavailable");

  const current = String((job.input as Record<string, unknown>).template ?? deck.theme);
  const pptxRow = job.files.find((f) => f.kind === "PPTX");
  if (current === slug && deck.theme === slug) return { job, deck };
  if (!pptxRow) throw new HttpError(409, "job_active");

  if (busy.has(job.id)) throw new HttpError(409, "job_active");
  busy.add(job.id);
  try {
    const next: TypedDeck = { ...deck, theme: target.theme.id, themeData: target.theme };
    const pptx = await buildPptx(next);
    const folder = jobFolder(job);
    const storagePath = await storage.save(folder, "pptx", pptx);
    const oldFiles = job.files.filter((f) => f.kind === "PPTX" || f.kind === "PDF").map((f) => f.storagePath);
    try {
      await db.$transaction(async (tx) => {
        await assertNotDelivered(tx, job.id);
        await tx.generatedFile.update({ where: { id: pptxRow.id }, data: { storagePath, size: pptx.length } });
        await tx.generatedFile.deleteMany({ where: { jobId: job.id, kind: "PDF" } });
        await tx.job.update({ where: { id: job.id }, data: { result: next as never, input: { ...(job.input as object), template: slug } as never } });
      });
    } catch (error) {
      await storage.remove(storagePath).catch(() => {});
      throw error;
    }
    for (const old of oldFiles) await storage.remove(old).catch(() => {});
    const updated = (await db.job.findUnique({ where: { id: job.id }, include: { files: true } }))!;
    return { job: updated, deck: next, warnings: deckWarnings(next) };
  } finally {
    busy.delete(job.id);
  }
}

/**
 * Foydalanuvchi qoʻlda tahrirlagan elementlar (joyi, rangi, shrifti, matni) taqdimot natijasiga yoziladi.
 * Shablon tasdiqlangan boʻlsa .pptx shu override lar bilan qayta yasaladi (eskirgan PDF oʻchadi); tasdiqlanmagan
 * boʻlsa faqat saqlanadi. AI chaqirilmaydi, pul oʻzgarmaydi, shablon tanlovi/tasdiqlash ta'sirlanmaydi.
 */
export async function saveOverrides(db: Db, storage: Storage, jobId: string, userId: string, raw: unknown) {
  const { job, deck } = await ownedDeck(db, jobId, userId);
  if (job.deliveredAt) throw new HttpError(409, "template_locked");
  const overrides = cleanOverrides(raw);
  const next: TypedDeck = { ...deck, overrides };
  if (Object.keys(overrides).length === 0) delete next.overrides;
  const pptxRow = job.files.find((f) => f.kind === "PPTX");
  if (!pptxRow || awaitingTemplate(job)) {
    await db.job.update({ where: { id: job.id }, data: { result: next as never } });
    return { job: (await db.job.findUnique({ where: { id: job.id }, include: { files: true } }))! };
  }
  if (busy.has(job.id)) throw new HttpError(409, "job_active");
  busy.add(job.id);
  try {
    const pptx = await buildPptx(next);
    const storagePath = await storage.save(jobFolder(job), "pptx", pptx);
    const oldFiles = job.files.filter((f) => f.kind === "PPTX" || f.kind === "PDF").map((f) => f.storagePath);
    try {
      await db.$transaction(async (tx) => {
        await assertNotDelivered(tx, job.id);
        await tx.generatedFile.update({ where: { id: pptxRow.id }, data: { storagePath, size: pptx.length } });
        await tx.generatedFile.deleteMany({ where: { jobId: job.id, kind: "PDF" } });
        await tx.job.update({ where: { id: job.id }, data: { result: next as never } });
      });
    } catch (error) {
      await storage.remove(storagePath).catch(() => {});
      throw error;
    }
    for (const old of oldFiles) await storage.remove(old).catch(() => {});
    return { job: (await db.job.findUnique({ where: { id: job.id }, include: { files: true } }))! };
  } finally {
    busy.delete(job.id);
  }
}
