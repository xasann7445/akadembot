"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ListTodo, Trash2 } from "lucide-react";
import { formatSom, type JobDto } from "@akadembot/shared";
import { DownloadButtons, StatusBadge } from "@/components/job-bits";
import { Modal } from "@/components/modal";
import { usePreferences } from "@/components/preferences";
import { SERVICE_ICONS } from "@/components/services";
import { EmptyState, ErrorNote, LoadError, PageTitle, SkeletonList } from "@/components/ui";
import { fill } from "@/lib/i18n";
import { api, errorCode } from "@/lib/api";

interface Page {
  jobs: JobDto[];
  more: boolean;
}

const active = (job: JobDto) => job.status === "queued" || job.status === "processing";

export default function TasksPage() {
  const { t, locale } = usePreferences();
  const [data, setData] = useState<Page | null>(null);
  const [failed, setFailed] = useState(false);
  const [removing, setRemoving] = useState<JobDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const first = await api<Page>("/jobs");
      // Qoʻshimcha yuklangan eski sahifalar saqlanib qoladi.
      setData((current) => {
        if (!current) return first;
        const ids = new Set(first.jobs.map((j) => j.id));
        const oldest = first.jobs.at(-1)?.createdAt ?? "";
        const older = current.jobs.filter((j) => !ids.has(j.id) && j.createdAt < oldest);
        return { jobs: [...first.jobs, ...older], more: older.length ? current.more : first.more };
      });
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const busy = data?.jobs.some(active) ?? false;
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => void load(), 3000);
    return () => clearInterval(timer);
  }, [busy, load]);

  const loadMore = async () => {
    const before = data!.jobs.at(-1)!.createdAt;
    const next = await api<Page>(`/jobs?before=${encodeURIComponent(before)}`).catch(() => null);
    if (next) setData((current) => ({ jobs: [...current!.jobs, ...next.jobs], more: next.more }));
  };

  const remove = async () => {
    const job = removing!;
    setRemoving(null);
    setError(null);
    try {
      await api(`/jobs/${job.id}`, { method: "DELETE" });
      setData((current) => current && { ...current, jobs: current.jobs.filter((j) => j.id !== job.id) });
    } catch (e) {
      setError(errorCode(e));
    }
  };

  return (
    <>
      <PageTitle>{t.nav.tasks}</PageTitle>
      <ErrorNote code={error} />
      {failed && !data && <LoadError onRetry={() => void load()} />}
      {!data && !failed && <SkeletonList rows={4} />}
      {data && data.jobs.length === 0 && (
        <EmptyState icon={ListTodo} text={t.tasks.empty}>
          <Link href="/" className="btn bg-brand text-on-brand">
            {t.tasks.create}
          </Link>
        </EmptyState>
      )}
      <ul className="space-y-3">
        {data?.jobs.map((job) => {
          const Icon = SERVICE_ICONS[job.service];
          return (
            <li key={job.id} className="card animate-fade-up p-4">
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <Link href={`/tasks/${job.id}`} className="block break-words font-semibold hover:text-brand">
                    {job.title}
                  </Link>
                  <p className="text-sm text-muted">
                    {t.services[job.service].name} · {formatSom(job.price)} {t.common.som} ·{" "}
                    {new Date(job.createdAt).toLocaleDateString(locale === "en" ? "en-GB" : "ru-RU")}
                    {job.words !== null && ` · ${fill(t.tasks.words, { n: String(job.words) })}`}
                  </p>
                </div>
                <StatusBadge status={job.status} />
              </div>
              {active(job) && (
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2">
                  <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${Math.max(4, job.progress)}%` }} />
                </div>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <DownloadButtons files={job.files} />
                <Link href={`/tasks/${job.id}`} className="btn border border-line">
                  {t.tasks.open}
                </Link>
                {!active(job) && (
                  <button type="button" onClick={() => setRemoving(job)} className="btn ml-auto text-muted hover:text-accent" aria-label={`${t.tasks.delete}: ${job.title}`}>
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {data?.more && (
        <button type="button" onClick={() => void loadMore()} className="btn mx-auto mt-4 flex border border-line">
          {t.tasks.more}
        </button>
      )}
      <Modal open={removing !== null} title={t.tasks.deleteTitle} onClose={() => setRemoving(null)}>
        <p className="text-muted">{t.tasks.deleteText}</p>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={() => setRemoving(null)} className="btn border border-line">
            {t.tasks.cancel}
          </button>
          <button type="button" onClick={() => void remove()} className="btn bg-accent text-surface">
            {t.tasks.delete}
          </button>
        </div>
      </Modal>
    </>
  );
}
