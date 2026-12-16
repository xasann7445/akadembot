"use client";

import Link from "next/link";
import { AI_MODEL_SLOTS, formatSom, type AdminKpi, type AdminOverviewDto, type AdminStatsDto } from "@akadembot/shared";
import { som } from "@/components/admin/common";
import { useRange } from "@/components/admin/shell";
import { Trends } from "@/components/admin/trends";
import { LoadError, Skeleton } from "@/components/ui";
import { useLoad } from "@/lib/use-load";

const KPIS: { key: keyof AdminOverviewDto["kpis"]; label: string; testId: string; money?: boolean }[] = [
  { key: "totalUsers", label: "Jami foydalanuvchilar", testId: "stat-total-users" },
  { key: "newUsers", label: "Yangi foydalanuvchilar", testId: "stat-users" },
  { key: "revenue", label: "Tushum", testId: "stat-revenue", money: true },
  { key: "autoPayments", label: "Avto-toʻlovlar", testId: "stat-auto" },
  { key: "jobs", label: "Bajarilgan ishlar", testId: "stat-jobs" },
  { key: "pending", label: "Kutilayotgan toʻlovlar", testId: "stat-pending" },
];

function Change({ kpi }: { kpi: AdminKpi }) {
  if (kpi.previous === null) return <span className="text-sm text-muted">hozir</span>;
  if (kpi.previous === 0)
    return (
      <span className="text-sm text-muted" title="Oldingi davrda maʼlumot yoʻq">
        —
      </span>
    );
  const percent = Math.round((kpi.value / kpi.previous - 1) * 1000) / 10;
  if (percent === 0) return <span className="text-sm text-muted">0%</span>;
  const up = percent > 0;
  return (
    <span className={`text-sm font-medium tabular-nums ${up ? "text-[var(--up)]" : "text-[var(--down)]"}`}>
      {up ? "↑ +" : "↓ −"}
      {Math.abs(percent)}%
    </span>
  );
}

export default function AdminOverview() {
  const { range } = useRange();
  const { data, failed, reload } = useLoad<AdminOverviewDto>(`/admin/stats?range=${range}`);
  const extra = useLoad<AdminStatsDto>("/admin/stats");
  if (failed) return <LoadError onRetry={() => void reload()} />;
  if (!data)
    return (
      <div className="space-y-5" role="status" aria-label="Yuklanmoqda">
        <Skeleton className="h-72 !rounded-3xl" />
        <Skeleton className="h-96 !rounded-3xl" />
      </div>
    );

  return (
    <div className="space-y-5">
      {extra.data && !extra.data.generationAvailable && (
        <div role="alert" data-testid="ai-warning" className="rounded-3xl border-2 border-red-600 bg-red-50 p-4 text-red-800 dark:bg-red-950 dark:text-red-200">
          <p className="font-bold">AI sozlanmagan: yangi ishlar qabul qilinmayapti</p>
          <p className="mt-1 text-sm">
            Serverda <code>AI_PROVIDER</code> (anthropic yoki groq) va uning kalitini yozing, keyin API ni qayta ishga tushiring.
          </p>
        </div>
      )}

      {/* 3x2 koʻrsatkichlar bitta kartada, ingichka ajratgichlar bilan */}
      <dl className="card grid grid-cols-2 gap-px overflow-hidden !bg-[var(--line)] lg:grid-cols-3" data-testid="admin-kpis">
        {KPIS.map((k) => (
          <div key={k.key} className="bg-surface p-4 sm:p-6">
            <dt className="text-[13px] text-muted sm:text-[15px]">{k.label}</dt>
            <dd className="mt-2 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <span className={`break-words font-bold tabular-nums ${k.money ? "text-xl sm:text-[1.75rem]" : "text-2xl sm:text-[2.125rem]"}`} data-testid={k.testId}>
                {k.money ? som(data.kpis[k.key].value) : formatSom(data.kpis[k.key].value)}
              </span>
              <Change kpi={data.kpis[k.key]} />
            </dd>
          </div>
        ))}
      </dl>

      <Trends data={data} reload={reload} />

      {extra.data && (
        <section className="card p-5 sm:p-7" data-testid="service-stats">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-semibold">Xizmatlar boʻyicha (30 kun)</h2>
            <p className="text-sm text-muted">
              AI xarajati:{" "}
              <strong className="text-text" data-testid="stat-aiCost">
                {som(extra.data.month.aiCost)}
              </strong>{" "}
              · Sof foyda:{" "}
              <strong className="text-text" data-testid="stat-profit">
                {som(extra.data.month.profit)}
              </strong>
            </p>
          </div>
          {extra.data.services.length ? (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm tabular-nums">
                <thead>
                  <tr className="text-left text-muted">
                    <th className="py-2 pr-3 font-medium">Xizmat</th>
                    <th className="py-2 pr-3 text-right font-medium">Ishlar</th>
                    <th className="py-2 pr-3 text-right font-medium">Oʻrtacha narx</th>
                    <th className="py-2 pr-3 text-right font-medium">AI xarajati</th>
                    <th className="py-2 text-right font-medium">Foyda</th>
                  </tr>
                </thead>
                <tbody>
                  {extra.data.services.map((s) => (
                    <tr key={s.key} className="border-t border-line">
                      <td className="py-2 pr-3">{AI_MODEL_SLOTS.find(([k]) => k === s.key)?.[1] ?? s.key}</td>
                      <td className="py-2 pr-3 text-right">{s.jobs}</td>
                      <td className="py-2 pr-3 text-right">{s.jobs ? som(s.avgPrice) : "—"}</td>
                      <td className="py-2 pr-3 text-right">{s.jobs ? som(s.avgAiCost) : "—"}</td>
                      <td className="py-2 text-right font-semibold">{s.marginPercent === null ? "—" : `${s.marginPercent}%`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted">Hali bajarilgan ish yoʻq.</p>
          )}
          {extra.data.pending.support + extra.data.pending.failedJobs > 0 && (
            <div className="mt-4 flex flex-wrap gap-2 text-sm">
              {extra.data.pending.support > 0 && (
                <Link href="/admin/support" className="btn border border-line">
                  Oʻqilmagan xabarlar: {extra.data.pending.support}
                </Link>
              )}
              {extra.data.pending.failedJobs > 0 && (
                <Link href="/admin/jobs" className="btn border border-line">
                  Xato ishlar (7 kun): {extra.data.pending.failedJobs}
                </Link>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
