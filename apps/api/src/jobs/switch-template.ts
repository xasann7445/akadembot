import { deckWarnings, isTypedDeck, type TypedDeck } from "@akadembot/shared";
import type { Db } from "../db.js";
import { buildPptx } from "../documents/pptx.js";
import type { Storage } from "../files/storage.js";
import { HttpError } from "../lib/errors.js";
import { visibleTemplates } from "../templates/themes.js";
import { jobFolder } from "./worker.js";

/** Bir vaqtda bitta ish uchun bitta almashtirish (ikki marta bosish fayllarni chalkashtirmasin). */
const busy = new Set<string>();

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
  const job = await db.job.findFirst({ where: { id: jobId, userId, deletedAt: null }, include: { files: true } });
  if (!job) throw new HttpError(404, "not_found");
  if (job.service !== "presentation") throw new HttpError(409, "template_unsupported");
  if (job.status !== "DONE" || !job.result) throw new HttpError(409, "job_active");
  const deck = job.result as unknown as TypedDeck;
  // Eski (layout) taqdimotlarda matn turlarga ajratilmagan: qayta chizib boʻlmaydi.
  if (!isTypedDeck(deck)) throw new HttpError(409, "template_unsupported");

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
      await db.$transaction([
        db.generatedFile.update({ where: { id: pptxRow.id }, data: { storagePath, size: pptx.length } }),
        db.generatedFile.deleteMany({ where: { jobId: job.id, kind: "PDF" } }),
        db.job.update({ where: { id: job.id }, data: { result: next as never, input: { ...(job.input as object), template: slug } as never } }),
      ]);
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
