import type { GeneratedFile, Job } from "@prisma/client";
import type { JobDto, JobStatusDto, ServiceId } from "@akadembot/shared";

export function toJobDto(job: Job & { files?: GeneratedFile[] }): JobDto {
  return {
    id: job.id,
    service: job.service as ServiceId,
    title: job.title,
    status: job.status.toLowerCase() as JobStatusDto,
    progress: job.progress,
    price: job.price,
    refunded: job.chargeState === "REFUNDED",
    error: job.error,
    createdAt: job.createdAt.toISOString(),
    finishedAt: job.finishedAt?.toISOString() ?? null,
    files: (job.files ?? []).map((f) => ({ id: f.id, name: f.name, kind: f.kind, size: f.size })),
  };
}
