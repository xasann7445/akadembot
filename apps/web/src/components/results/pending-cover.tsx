"use client";

import { Loader2 } from "lucide-react";
import type { JobDetailDto } from "@akadembot/shared";
import { usePreferences } from "../preferences";

/** Matn tayyor boʻlgach (generator 45%) slaydlar tayyorlanadi */
const DRAWING_FROM = 45;

/** Tayyorlanayotgan taqdimot: shablon fonisiz neytral karta — mavzu nomi, holat va progress. */
export function PendingCover({ job }: { job: JobDetailDto }) {
  const { t } = usePreferences();
  const topic = String(job.input.topic ?? job.title);
  const status = job.status === "queued" ? t.tasks.status.queued : job.progress >= DRAWING_FROM ? t.tasks.drawing : t.tasks.writing;
  return (
    <div className="space-y-3 rounded-xl border border-line bg-surface-2 p-5" data-testid="pending-cover">
      <p className="break-words text-xl font-bold" data-testid="pending-topic">
        {topic}
      </p>
      <p className="flex items-center gap-2 text-sm text-muted" role="status" aria-live="polite" data-testid="pending-status">
        <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" />
        {status}
      </p>
      <div className="h-2 overflow-hidden rounded-full bg-surface" role="progressbar" aria-valuenow={job.progress} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${Math.max(4, job.progress)}%` }} />
      </div>
    </div>
  );
}
