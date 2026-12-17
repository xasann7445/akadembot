"use client";

import { Check, Circle, LoaderCircle } from "lucide-react";
import type { JobDetailDto } from "@akadembot/shared";
import { usePreferences } from "../preferences";

/** Tayyorlanayotgan ish: qaysi bosqichda ekani va taxminiy vaqt. */
export function JobStages({ job }: { job: JobDetailDto }) {
  const { t } = usePreferences();
  const slides = job.service === "presentation";
  const finishFrom = slides ? 45 : 85;
  const current = job.status === "queued" || job.progress < 10 ? 0 : job.progress < finishFrom ? 1 : 2;
  const names = [t.ux.stageNames[0], t.ux.stageNames[1], slides ? t.ux.stageSlides : t.ux.stageNames[2]];
  return (
    <div className="mt-4 space-y-3" data-testid="job-stages">
      <ol className="space-y-2">
        {names.map((name, i) => {
          const done = i < current;
          const active = i === current;
          return (
            <li key={name} className={`flex items-center gap-3 text-base ${active ? "font-semibold text-text" : done ? "text-muted" : "text-muted/70"}`} aria-current={active ? "step" : undefined}>
              <span className={`grid size-7 place-items-center rounded-full ${done ? "bg-brand text-on-brand" : active ? "bg-brand-soft text-brand" : "bg-surface-2 text-muted"}`}>
                {done ? <Check className="size-4" aria-hidden="true" /> : active ? <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Circle className="size-3" aria-hidden="true" />}
              </span>
              {name}
              {done && <span className="sr-only"> — {t.ux.stageDone}</span>}
            </li>
          );
        })}
      </ol>
      <p className="text-base text-muted">
        {t.ux.eta[job.service]} {t.ux.etaKeep}
      </p>
    </div>
  );
}
