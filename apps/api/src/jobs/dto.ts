import type { GeneratedFile, Job } from "@prisma/client";
import type { Answers, JobDetailDto, JobDto, JobStatusDto, ServiceId } from "@akadembot/shared";

export function toJobDto(job: Job & { files?: GeneratedFile[] }): JobDto {
  return {
    id: job.id,
    service: job.service as ServiceId,
    title: job.title,
    status: job.status.toLowerCase() as JobStatusDto,
    progress: job.progress,
    words: job.words,
    price: job.price,
    refunded: job.chargeState === "REFUNDED",
    // Texnik xato matni foydalanuvchiga chiqmaydi (admin panelda koʻrinadi).
    error: job.status === "FAILED" ? "generation_failed" : null,
    createdAt: job.createdAt.toISOString(),
    finishedAt: job.finishedAt?.toISOString() ?? null,
    deliveredAt: job.deliveredAt?.toISOString() ?? null,
    files: (job.files ?? []).map((f) => ({ id: f.id, name: f.name, kind: f.kind, size: f.size })),
  };
}

export const toJobDetail = (job: Job & { files?: GeneratedFile[] }, pdf: boolean): JobDetailDto => ({
  ...toJobDto(job),
  pdfAvailable: pdf && job.service === "presentation",
  input: job.input as unknown as Answers,
  result: job.status === "DONE" ? job.result : null,
});
