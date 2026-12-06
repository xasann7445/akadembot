"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CalendarDays, CircleCheck, FileText, Gift, LoaderCircle, Wallet, X } from "lucide-react";
import { formatSom, SERVICES, type DashboardDto, type ServiceCategory } from "@akadembot/shared";
import { useAuth } from "@/components/auth";
import { usePreferences } from "@/components/preferences";
import { ServiceGrid } from "@/components/services";
import { LoadError, Skeleton } from "@/components/ui";
import { api } from "@/lib/api";
import { fill } from "@/lib/i18n";

const CATEGORIES: ServiceCategory[] = ["presentations", "documents", "tests"];

export default function HomePage() {
  const router = useRouter();
  const { me, refresh } = useAuth();
  const { t } = usePreferences();
  const [data, setData] = useState<DashboardDto | null>(null);
  const [failed, setFailed] = useState(false);
  // Server banner faqat bir marta beradi; keyingi (takroriy) soʻrov uni oʻchirib yubormasligi kerak.
  const [bonus, setBonus] = useState<number | null>(null);

  const load = useCallback(() => {
    setFailed(false);
    api<DashboardDto>("/dashboard").then((d) => {
      setData(d);
      if (d.bonusBanner) setBonus(d.bonusBanner.amount);
    }, () => setFailed(true));
  }, []);
  useEffect(load, [load]);
  useEffect(() => void refresh(), [refresh]);

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const q = String(new FormData(event.currentTarget).get("q") ?? "").trim();
    router.push(q ? `/assistant?q=${encodeURIComponent(q)}` : "/assistant");
  };

  const stats = [
    { label: t.home.statBalance, value: formatSom(me.realBalance + me.bonusBalance), icon: Wallet },
    { label: t.home.statDone, value: data?.stats.done, icon: CircleCheck },
    { label: t.home.statActive, value: data?.stats.active, icon: LoaderCircle },
    { label: t.home.statMonth, value: data?.stats.thisMonth, icon: CalendarDays },
  ];

  return (
    <div className="space-y-8">
      <section className="card p-5 sm:p-8">
        <p className="text-muted">{fill(t.home.greeting, { name: me.name })}</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">{t.home.question}</h1>
        <form onSubmit={submit} className="mt-5 flex flex-col gap-2 sm:flex-row">
          <input
            name="q"
            maxLength={300}
            placeholder={t.home.placeholder}
            aria-label={t.home.question}
            className="h-12 min-w-0 rounded-xl border border-line bg-bg px-4 sm:flex-1"
          />
          <button type="submit" className="btn min-h-12 bg-brand text-on-brand hover:bg-brand-strong">
            {t.home.go}
            <ArrowRight className="size-4" aria-hidden="true" />
          </button>
        </form>
        <ul className="mt-3 flex flex-wrap gap-2">
          {SERVICES.filter((s) => s.available).map((s) => (
            <li key={s.id}>
              <Link
                href={`/create/${s.id}`}
                className="inline-flex min-h-9 items-center rounded-full border border-line px-3.5 text-sm font-medium hover:border-brand hover:text-brand"
              >
                {t.services[s.id].name}
              </Link>
            </li>
          ))}
        </ul>
        <ul className="mt-2 flex flex-wrap gap-2">
          {t.assistant.samples.map((sample) => (
            <li key={sample}>
              <Link
                href={`/assistant?q=${encodeURIComponent(sample)}`}
                className="inline-flex min-h-9 items-center rounded-full border border-dashed border-line px-3.5 text-sm text-muted hover:border-brand hover:text-brand"
              >
                {sample}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {bonus !== null && (
        <aside className="relative flex items-center gap-4 rounded-2xl bg-accent-soft p-4 pr-12" data-testid="bonus-banner">
          <Gift className="size-8 shrink-0 text-accent" aria-hidden="true" />
          <div>
            <p className="font-semibold">{fill(t.home.bonusTitle, { amount: formatSom(bonus) })}</p>
            <p className="text-sm text-muted">{t.home.bonusText}</p>
          </div>
          <button
            type="button"
            onClick={() => setBonus(null)}
            aria-label={t.nav.close}
            className="absolute right-2 top-2 grid size-9 place-items-center rounded-full text-muted hover:bg-bg"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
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
        <h2 className="text-lg font-bold">{t.home.services}</h2>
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
