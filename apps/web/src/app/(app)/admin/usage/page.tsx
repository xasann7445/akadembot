"use client";

import { useState } from "react";
import { formatSom, type AdminUsageRowDto, type Settings } from "@akadembot/shared";
import { som, Tabs } from "@/components/admin/common";
import { LoadError, PageTitle, SkeletonList } from "@/components/ui";
import { useLoad } from "@/lib/use-load";

export default function Usage() {
  const [days, setDays] = useState<"1" | "7" | "30" | "365">("30");
  const { data, failed, reload } = useLoad<AdminUsageRowDto[]>(`/admin/usage?days=${days}`);
  const { data: settings } = useLoad<Settings>("/admin/settings");
  const total = data?.reduce((sum, r) => sum + r.costUsd, 0) ?? 0;

  return (
    <>
      <PageTitle>API sarfi</PageTitle>
      <Tabs value={days} onChange={setDays} options={[["1", "1 kun"], ["7", "7 kun"], ["30", "30 kun"], ["365", "1 yil"]]} />
      {failed && <LoadError onRetry={() => void reload()} />}
      {!data && !failed && <SkeletonList rows={3} />}
      {data && (
        <>
          <p className="mb-3">
            Jami xarajat: <strong className="tabular-nums">${total.toFixed(4)}</strong>
            {settings && <span className="text-muted"> ≈ {som(Math.round(total * settings["fx.usdUzs"]))}</span>}
          </p>
          <div className="card overflow-x-auto p-4">
            <table className="w-full text-sm tabular-nums">
              <thead>
                <tr className="text-left text-muted">
                  {["Provayder", "Model", "Xizmat"].map((h) => (
                    <th key={h} className="py-1 pr-4 font-medium">
                      {h}
                    </th>
                  ))}
                  {["Soʻrov", "Kirish token", "Chiqish token", "Xarajat ($)"].map((h) => (
                    <th key={h} className="py-1 pr-4 text-right font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.map((r) => (
                  <tr key={`${r.provider}:${r.model}:${r.service}`} className="border-t border-line">
                    <td className="py-1.5 pr-4">{r.provider}</td>
                    <td className="py-1.5 pr-4">{r.model}</td>
                    <td className="py-1.5 pr-4">{r.service}</td>
                    <td className="py-1.5 pr-4 text-right">{formatSom(r.calls)}</td>
                    <td className="py-1.5 pr-4 text-right">{formatSom(r.inputTokens)}</td>
                    <td className="py-1.5 pr-4 text-right">{formatSom(r.outputTokens)}</td>
                    <td className="py-1.5 pr-4 text-right">{r.costUsd.toFixed(4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.length === 0 && <p className="py-4 text-center text-muted">Bu davrda soʻrov boʻlmagan.</p>}
          </div>
        </>
      )}
    </>
  );
}
