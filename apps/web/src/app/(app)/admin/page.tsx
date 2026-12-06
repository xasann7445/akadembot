"use client";

import { useState } from "react";
import Link from "next/link";
import { AI_MODEL_SLOTS, formatSom, type AdminStatsDto, type AdminTotals } from "@akadembot/shared";
import { BarChart } from "@/components/admin/bar-chart";
import { som, Tabs } from "@/components/admin/common";
import { LoadError, PageTitle, SkeletonList } from "@/components/ui";
import { useLoad } from "@/lib/use-load";

const METRICS: { key: keyof AdminTotals; label: string; money: boolean }[] = [
  { key: "users", label: "Yangi foydalanuvchilar", money: false },
  { key: "jobs", label: "Ishlar", money: false },
  { key: "revenue", label: "Daromad (toʻlovlar)", money: true },
  { key: "aiCost", label: "AI xarajati", money: true },
  { key: "profit", label: "Sof foyda", money: true },
  { key: "serviceSales", label: "Xizmat savdosi", money: true },
];

export default function AdminDashboard() {
  const { data, failed, reload } = useLoad<AdminStatsDto>("/admin/stats");
  const [period, setPeriod] = useState<"today" | "week" | "month">("today");
  if (failed) return <LoadError onRetry={() => void reload()} />;
  if (!data) return <SkeletonList rows={4} />;

  const format = (money: boolean) => (n: number) => (money ? som(n) : formatSom(n));
  const pending = [
    { href: "/admin/topups", label: "Kutilayotgan toʻlovlar", value: data.pending.topups },
    { href: "/admin/support", label: "Oʻqilmagan xabarlar", value: data.pending.support },
    { href: "/admin/jobs", label: "Xato ishlar (7 kun)", value: data.pending.failedJobs },
  ];

  return (
    <div className="space-y-5">
      <PageTitle>Dashboard</PageTitle>
      {!data.generationAvailable && (
        <div role="alert" data-testid="ai-warning" className="rounded-2xl border-2 border-red-600 bg-red-50 p-4 text-red-800 dark:bg-red-950 dark:text-red-200">
          <p className="font-bold">AI sozlanmagan: yangi ishlar qabul qilinmayapti</p>
          <p className="mt-1 text-sm">
            Serverda <code>AI_PROVIDER</code> (anthropic yoki groq) va uning kalitini yozing, keyin API ni qayta ishga tushiring.
          </p>
        </div>
      )}
      <ul className="grid gap-3 sm:grid-cols-3">
        {pending.map((p) => (
          <li key={p.href}>
            <Link href={p.href} className="card flex items-center justify-between p-4 hover:border-brand">
              <span className="text-sm">{p.label}</span>
              <span className={`text-xl font-bold tabular-nums ${p.value ? "text-accent" : "text-muted"}`}>{p.value}</span>
            </Link>
          </li>
        ))}
      </ul>

      <section>
        <Tabs value={period} onChange={setPeriod} options={[["today", "Bugun"], ["week", "7 kun"], ["month", "30 kun"]]} />
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {METRICS.map((m) => (
            <div key={m.key} className="card p-4">
              <dt className="text-sm text-muted">{m.label}</dt>
              <dd className="mt-1 break-words text-2xl font-bold tabular-nums" data-testid={`stat-${m.key}`}>
                {format(m.money)(data[period][m.key])}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid gap-3 lg:grid-cols-2">
        {METRICS.slice(0, 5).map((m) => (
          <BarChart key={m.key} title={m.label} total={format(m.money)(data.month[m.key])} format={format(m.money)} data={data.days.map((d) => ({ date: d.date, value: d[m.key] }))} />
        ))}
      </div>

      <section className="card p-4" data-testid="service-stats">
        <h2 className="font-semibold">Xizmatlar boʻyicha oʻrtacha (30 kun)</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="text-left text-muted">
                <th className="py-1 pr-3 font-medium">Xizmat</th>
                <th className="py-1 pr-3 text-right font-medium">Ishlar</th>
                <th className="py-1 pr-3 text-right font-medium">Oʻrtacha narx</th>
                <th className="py-1 pr-3 text-right font-medium">AI xarajati</th>
                <th className="py-1 text-right font-medium">Foyda</th>
              </tr>
            </thead>
            <tbody>
              {data.services.map((s) => (
                <tr key={s.key} className="border-t border-line">
                  <td className="py-1 pr-3">{AI_MODEL_SLOTS.find(([k]) => k === s.key)?.[1] ?? s.key}</td>
                  <td className="py-1 pr-3 text-right">{s.jobs}</td>
                  <td className="py-1 pr-3 text-right">{s.jobs ? som(s.avgPrice) : "—"}</td>
                  <td className="py-1 pr-3 text-right">{s.jobs ? som(s.avgAiCost) : "—"}</td>
                  <td className="py-1 text-right font-semibold">{s.marginPercent === null ? "—" : `${s.marginPercent}%`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <details className="card p-4">
        <summary className="cursor-pointer font-semibold">Jadval koʻrinishida (30 kun)</summary>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="text-left text-muted">
                <th className="py-1 pr-3 font-medium">Sana</th>
                {METRICS.map((m) => (
                  <th key={m.key} className="py-1 pr-3 text-right font-medium">
                    {m.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...data.days].reverse().map((d) => (
                <tr key={d.date} className="border-t border-line">
                  <td className="py-1 pr-3">{d.date}</td>
                  {METRICS.map((m) => (
                    <td key={m.key} className="py-1 pr-3 text-right">
                      {formatSom(d[m.key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
