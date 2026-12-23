"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, FileText, Gift, LoaderCircle, Plus, Sparkles, Wallet } from "lucide-react";
import { formatSom, SERVICES, type DashboardDto } from "@akadembot/shared";
import { useAuth } from "@/components/auth";
import { usePreferences } from "@/components/preferences";
import { SERVICE_ICONS } from "@/components/services";
import { LoadError, Skeleton, SoonBadge } from "@/components/ui";
import { api } from "@/lib/api";
import { fill } from "@/lib/i18n";

export default function Dashboard() {
  const { me, refresh } = useAuth();
  const { t } = usePreferences();
  const [data, setData] = useState<DashboardDto | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    api<DashboardDto>("/dashboard").then(setData, () => setFailed(true));
  }, []);
  useEffect(load, [load]);
  useEffect(() => void refresh(), [refresh]);

  const firstName = me.name.trim().split(/\s+/)[0] ?? me.name;
  const others = SERVICES.filter((s) => s.id !== "presentation");
  const Featured = SERVICE_ICONS.presentation;

  return (
    <div className="space-y-7">
      <header className="space-y-1">
        <p className="text-base text-muted">{fill(t.ux.hello, { name: firstName })}</p>
        <h1 className="text-3xl font-bold tracking-tight">{t.ux.ask}</h1>
      </header>

      <Link href="/balance" className="card flex items-center gap-3 p-3 pr-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
          <Wallet className="size-5" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-muted">{t.ux.yourBalance}</span>
          <span className="block text-lg font-bold tabular-nums">
            {formatSom(me.realBalance + me.bonusBalance)} {t.common.som}
          </span>
        </span>
        <span className="btn min-h-12 gap-1.5 bg-brand-soft text-brand-strong">
          <Plus className="size-4" aria-hidden="true" />
          {t.ux.topUp}
        </span>
      </Link>

      {me.freeJobAvailable && (
        <aside className="flex items-center gap-4 rounded-2xl bg-accent-soft p-4" data-testid="free-job-banner">
          <Gift className="size-8 shrink-0 text-accent" aria-hidden="true" />
          <div>
            <p className="text-base font-semibold">{t.home.freeTitle}</p>
            <p className="text-base text-muted">{t.home.freeText}</p>
          </div>
        </aside>
      )}

      {data && data.stats.active > 0 && (
        <Link href="/tasks" className="card flex items-center gap-3 border-brand/40 p-4" data-testid="active-jobs">
          <LoaderCircle className="size-5 shrink-0 animate-spin text-brand motion-reduce:animate-none" aria-hidden="true" />
          <span className="flex-1 text-base font-medium">{fill(t.ux.activeNow, { n: String(data.stats.active) })}</span>
          <span className="text-base font-semibold text-brand">{t.ux.activeLook}</span>
        </Link>
      )}

      <section aria-label={t.ux.ask} className="space-y-3">
        <Link
          href="/create/presentation"
          className="group relative flex min-h-36 flex-col justify-between gap-4 overflow-hidden rounded-3xl bg-brand p-5 text-on-brand shadow-sm"
        >
          <span className="pointer-events-none absolute -right-6 -top-6 size-36 rounded-full bg-white/10" aria-hidden="true" />
          <span className="flex items-start gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/15">
              <Featured className="size-6" aria-hidden="true" />
            </span>
            <span>
              <span className="block text-xl font-bold">{t.services.presentation.name}</span>
              <span className="mt-0.5 block text-base opacity-90">{t.services.presentation.text}</span>
            </span>
          </span>
          <span className="inline-flex min-h-12 items-center gap-2 self-start rounded-xl bg-on-brand px-4 font-semibold text-brand">
            {t.ux.featuredCta}
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
          </span>
        </Link>

        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {others.map((service) => {
            const Icon = SERVICE_ICONS[service.id];
            const info = t.services[service.id];
            const body = (
              <>
                <span className={`grid size-12 shrink-0 place-items-center rounded-xl ${service.available ? "bg-brand-soft text-brand" : "bg-surface-2 text-muted"}`}>
                  <Icon className="size-6" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2 text-lg font-semibold">
                    {info.name}
                    {!service.available && <SoonBadge />}
                  </span>
                  <span className="block text-base text-muted">{info.text}</span>
                </span>
              </>
            );
            return (
              <li key={service.id}>
                {service.available ? (
                  <Link href={`/create/${service.id}`} className="card flex min-h-20 items-center gap-3 p-4 hover:border-brand">
                    {body}
                  </Link>
                ) : (
                  <div className="card flex min-h-20 items-center gap-3 p-4 opacity-80">{body}</div>
                )}
              </li>
            );
          })}
          <li>
            <Link href="/assistant" className="card flex min-h-20 items-center gap-3 p-4 hover:border-brand">
              <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
                <Sparkles className="size-6" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-lg font-semibold">{t.ux.aiName}</span>
                <span className="block text-base text-muted">{t.ux.aiText}</span>
              </span>
            </Link>
          </li>
        </ul>
      </section>

      {failed && <LoadError onRetry={load} />}
      {!data && !failed && <Skeleton className="h-24" />}

      {data && (data.drafts.length > 0 || data.files.length > 0) && (
        <section aria-labelledby="resume-title" className="space-y-3">
          <h2 id="resume-title" className="text-xl font-bold">{t.ux.resume}</h2>
          <ul className="space-y-2">
            {data.drafts.map((draft) => (
              <li key={draft.id}>
                <Link href={`/create/${draft.service}?resume=1`} className="card flex min-h-16 items-center gap-3 p-4 hover:border-brand">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-semibold">{draft.title ?? t.home.untitled}</span>
                    <span className="text-sm text-muted">{t.services[draft.service]?.name} · {t.home.drafts}</span>
                  </span>
                  <span className="btn min-h-12 border border-line">{t.home.continue}</span>
                </Link>
              </li>
            ))}
            {data.files.map((file) => (
              <li key={file.id}>
                <Link href={`/tasks/${file.jobId}`} className="card flex min-h-16 items-center gap-3 p-4 hover:border-brand">
                  <FileText className="size-6 shrink-0 text-brand" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate text-base">{file.name}</span>
                  <span className="text-sm font-semibold text-brand">{t.ux.open}</span>
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/tasks" className="inline-flex min-h-12 items-center gap-1 text-base font-semibold text-brand">
            {t.ux.allFiles} <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </section>
      )}
      {data && data.drafts.length === 0 && data.files.length === 0 && (
        <section className="card p-6 text-center">
          <p className="text-lg font-semibold">{t.ux.noFilesTitle}</p>
          <p className="mt-1 text-base text-muted">{t.ux.noFilesText}</p>
        </section>
      )}
    </div>
  );
}
