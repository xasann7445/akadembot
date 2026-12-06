"use client";

import { CircleAlert, CircleCheck, Clock, Download, LoaderCircle } from "lucide-react";
import type { FileDto, JobStatusDto } from "@akadembot/shared";
import { useMiniApp } from "./mini-app";
import { usePreferences } from "./preferences";

const STYLE: Record<JobStatusDto, { icon: typeof Clock; className: string }> = {
  queued: { icon: Clock, className: "bg-surface-2 text-muted" },
  processing: { icon: LoaderCircle, className: "bg-brand-soft text-brand-strong" },
  done: { icon: CircleCheck, className: "bg-brand-soft text-brand-strong" },
  failed: { icon: CircleAlert, className: "bg-accent-soft text-accent" },
};

export function StatusBadge({ status }: { status: JobStatusDto }) {
  const { t } = usePreferences();
  const { icon: Icon, className } = STYLE[status];
  return (
    <span data-status={status} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${className}`}>
      <Icon className={`size-3.5 ${status === "processing" ? "animate-spin" : ""}`} aria-hidden="true" />
      {t.tasks.status[status]}
    </span>
  );
}

export function DownloadButtons({ files }: { files: FileDto[] }) {
  const { t } = usePreferences();
  // Mini App da yuklab olish yaxshi ishlamaydi: oʻrniga "Telegramga yuborish".
  const { active } = useMiniApp();
  if (active) return null;
  return (
    <>
      {files.map((file) => (
        <a key={file.id} href={`/api/files/${file.id}`} download={file.name} className="btn bg-brand text-on-brand hover:bg-brand-strong">
          <Download className="size-4" aria-hidden="true" />
          {t.tasks.download} .{file.kind.toLowerCase()}
        </a>
      ))}
    </>
  );
}
