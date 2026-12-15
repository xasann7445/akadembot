"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, CircleCheck, FileText, Gift, LoaderCircle, Wallet } from "lucide-react";
import { formatSom, type DashboardDto, type ServiceCategory } from "@akadembot/shared";
import { useAuth } from "@/components/auth";
import { usePreferences } from "@/components/preferences";
import { ServiceGrid } from "@/components/services";
import { LoadError, Skeleton } from "@/components/ui";
import { api } from "@/lib/api";

const CATEGORIES: ServiceCategory[] = ["presentations", "documents", "tests"];

export default function HomePage() {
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

  const stats = [
    { label: t.home.statBalance, value: formatSom(me.realBalance + me.bonusBalance), icon: Wallet },
    { label: t.home.statDone, value: data?.stats.done, icon: CircleCheck },
    { label: t.home.statActive, value: data?.stats.active, icon: LoaderCircle },
    { label: t.home.statMonth, value: data?.stats.thisMonth, icon: CalendarDays },
  ];

  return (
    <div className="space-y-8">
      {me.freeJobAvailable && (
        <aside className="flex items-center gap-4 rounded-2xl bg-accent-soft p-4" data-testid="free-job-banner">
          <Gift className="size-8 shrink-0 text-accent" aria-hidden="true" />
          <div>
            <p className="font-semibold">{t.home.freeTitle}</p>
            <p className="text-sm text-muted">{t.home.freeText}</p>
          </div>
        </aside>
      )}

      {failed && <LoadError onRetry={load} />}
      {!data && !failed && <Skeleton className="h-24" />}

      {data && data.drafts.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-bold">{t.home.drafts}</h2>
          <ul className="space-y-2">
            {data.drafts.map((draft) => (
              <li key={draft.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
                <span>
                  <span className="block font-semibold">{draft.title ?? t.home.untitled}</span>
                  <span className="text-sm text-muted">{t.services[draft.service]?.name}</span>
                </span>
                <Link href={`/create/${draft.service}?resume=1`} className="btn border border-line">
                  {t.home.continue}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(({ label, value, icon: Icon }) => (
          <div key={label} className="card p-4">
            <p className="flex items-center gap-2 text-sm text-muted">
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </p>
            <p className="mt-2 text-2xl font-bold tabular-nums">{value ?? "—"}</p>
          </div>
        ))}
      </section>

      <section className="space-y-5">
        <h1 className="text-2xl font-bold tracking-tight">{t.home.services}</h1>
        {CATEGORIES.map((category) => (
          <div key={category}>
            <h3 className="mb-2 text-sm font-semibold text-muted">{t.categories[category]}</h3>
            <ServiceGrid category={category} />
          </div>
        ))}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold">{t.home.recent}</h2>
        {data && data.files.length > 0 ? (
          <ul className="card divide-y divide-line">
            {data.files.map((file) => (
              <li key={file.id}>
                <Link href={`/tasks/${file.jobId}`} className="flex items-center gap-3 p-4 hover:bg-surface-2">
                  <FileText className="size-5 text-brand" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{file.name}</span>
                  <span className="text-xs text-muted">{file.kind}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="card p-6 text-center text-muted">{t.home.noFiles}</p>
        )}
      </section>
    </div>
  );
}
