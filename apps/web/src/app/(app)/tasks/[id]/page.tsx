"use client";

import { useCallback, useEffect, useRef } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, FileQuestion } from "lucide-react";
import { formatSom, isTypedDeck, type AnyDeck, type EssayResult, type SummaryResult, type JobDetailDto, type ReferatResult } from "@akadembot/shared";
import { useAuth } from "@/components/auth";
import { DownloadButtons, StatusBadge } from "@/components/job-bits";
import { usePreferences } from "@/components/preferences";
import { DeckView } from "@/components/results/deck-result";
import { EssayView } from "@/components/results/essay-result";
import { PdfButton } from "@/components/results/pdf-button";
import { JobStages } from "@/components/results/job-stages";
import { PendingCover } from "@/components/results/pending-cover";
import { SwitchTemplate } from "@/components/results/switch-template";
import { TemplateChooser } from "@/components/results/template-chooser";
import { ReferatView } from "@/components/results/referat-result";
import { SummaryView } from "@/components/results/summary-result";
import { TelegramSend } from "@/components/results/telegram-send";
import { EmptyState, LoadError, SkeletonList } from "@/components/ui";
import { fill } from "@/lib/i18n";
import { useJob } from "@/lib/use-job";

function Result({ job }: { job: JobDetailDto }) {
  if (!job.result) return null;
  switch (job.service) {
    case "presentation":
      return <DeckView jobId={job.id} deck={job.result as unknown as AnyDeck} locked={Boolean(job.deliveredAt)} />;
    case "essay":
      return <EssayView result={job.result as EssayResult} />;
    case "referat":
    case "independent":
      return <ReferatView result={job.result as ReferatResult} />;
    case "summary":
      return <SummaryView result={job.result as SummaryResult} />;
    default:
      return null;
  }
}

export default function JobPage() {
  const { id } = useParams<{ id: string }>();
  const { t } = usePreferences();
  const { refresh } = useAuth();
  const onFinished = useCallback(() => void refresh(), [refresh]);
  const { job, text, error, reload } = useJob(id, onFinished);
  const stream = useRef<HTMLDivElement>(null);

  useEffect(() => {
    stream.current?.scrollTo({ top: stream.current.scrollHeight });
  }, [text]);

  if (error === "not_found") return <EmptyState icon={FileQuestion} text={t.errors.not_found} />;
  if (error) return <LoadError onRetry={() => void reload()} />;
  if (!job) return <SkeletonList rows={2} className="h-32" />;

  const running = job.status === "queued" || job.status === "processing";
  // Yangi oqim: matn tayyor, shablon hali tasdiqlanmagan (fayllar yoʻq, input.template yoʻq)
  const awaiting = job.status === "done" && job.service === "presentation" && !job.input.template && isTypedDeck(job.result as unknown as AnyDeck);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href="/tasks" className="inline-flex min-h-12 items-center gap-1 text-base text-muted hover:text-text">
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t.tasks.back}
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="break-words text-2xl font-bold tracking-tight">{job.title}</h1>
          <p className="text-sm text-muted">
            {t.services[job.service].name} · {formatSom(job.price)} {t.common.som}
          </p>
        </div>
        <StatusBadge status={job.status} />
      </header>

      {running && (
        <section className="card p-5" aria-live="polite">
          {job.service === "presentation" && (
            <div className="mb-4">
              <PendingCover job={job} />
            </div>
          )}
          {job.service !== "presentation" && <p className="mb-3 text-sm text-muted">{job.status === "queued" ? t.tasks.queuedText : text ? t.tasks.writing : t.tasks.preparing}</p>}
          {job.service === "presentation" && job.status === "queued" && <p className="mb-3 text-sm text-muted">{t.tasks.queuedText}</p>}
          <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={job.progress} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${Math.max(4, job.progress)}%` }} />
          </div>
          <JobStages job={job} />
          {text && (
            <div ref={stream} data-testid="stream" className="mt-4 max-h-[55vh] overflow-y-auto whitespace-pre-wrap leading-relaxed">
              {text}
              <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-brand align-middle" />
            </div>
          )}
        </section>
      )}

      {job.status === "failed" && (
        <section className="card space-y-3 p-5" role="alert">
          <p className="font-semibold text-accent">{t.tasks.failedText}</p>
          {job.refunded && <p className="text-muted">{fill(t.tasks.refunded, { amount: formatSom(job.price) })}</p>}
          <Link href={`/create/${job.service}`} className="btn min-h-12 bg-brand text-on-brand hover:bg-brand-strong">
            {t.ux.retry}
          </Link>
        </section>
      )}

      {awaiting && <TemplateChooser job={job} onDone={() => void reload()} />}

      {job.status === "done" && !awaiting && (
        <>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <DownloadButtons files={job.files} />
            <PdfButton job={job} onDone={() => void reload()} />
            <TelegramSend jobId={job.id} />
            {job.service === "presentation" && isTypedDeck(job.result as unknown as AnyDeck) &&
              (job.deliveredAt ? (
                <p className="text-sm text-muted" data-testid="template-locked">
                  {t.tasks.lockedNote}
                </p>
              ) : (
                <SwitchTemplate job={job} onDone={() => void reload()} />
              ))}
          </div>
          <p className="text-base text-muted">{t.ux.pdfNote}</p>
          <Link href={`/create/${job.service}`} className="btn min-h-12 border border-line">
            {t.ux.makeAnother}
          </Link>
          <Result job={job} />
        </>
      )}
    </div>
  );
}
