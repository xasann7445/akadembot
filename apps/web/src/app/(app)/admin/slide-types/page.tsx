"use client";

import { useMemo, useState } from "react";
import { Lock, Search } from "lucide-react";
import { SAMPLE_DATA, findDeckTheme, layoutToSvg, renderTypedSlide, type SlideKind } from "@akadembot/shared";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/use-load";
import { ActionError, useAction } from "@/components/admin/common";
import { LoadError, PageTitle, SkeletonList, Spinner } from "@/components/ui";

interface Item {
  kind: SlideKind;
  label: string;
  group: string;
  description: string;
  locked: boolean;
  enabled: boolean;
}
interface Data {
  min: number;
  items: Item[];
}

const GROUPS: Record<string, string> = { frame: "Asosiy", text: "Matn", compare: "Taqqoslash", sequence: "Ketma-ketlik", data: "Maʼlumot", math: "Matematika", practice: "Mashq" };

function Sample({ kind }: { kind: SlideKind }) {
  const svg = useMemo(() => layoutToSvg(renderTypedSlide({ kind, data: SAMPLE_DATA[kind] }, findDeckTheme(""), 1), { fluid: true }), [kind]);
  return <div className="mt-2 max-w-sm overflow-hidden rounded-lg border border-line" dangerouslySetInnerHTML={{ __html: svg }} />;
}

export default function SlideTypesAdmin() {
  const { data, failed, reload } = useLoad<Data>("/admin/slide-types");
  const { busy, error, run } = useAction(reload);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<SlideKind | null>(null);
  const [saved, setSaved] = useState(false);
  if (failed) return <LoadError onRetry={() => void reload()} />;
  if (!data) return <SkeletonList />;

  const disabled = data.items.filter((i) => !i.enabled).map((i) => i.kind);
  const bodyOn = data.items.filter((i) => !i.locked && i.enabled).length;
  const save = async (next: SlideKind[]) => {
    setSaved(false);
    const ok = await run(() => api("/admin/slide-types", { method: "PUT", body: { disabled: next } }));
    if (ok) setSaved(true);
  };
  const toggle = (it: Item) => {
    if (it.locked) return;
    if (it.enabled && !window.confirm(`«${it.label}» oʻchiriladi. Bu tur yangi taqdimotlarda ishlatilmaydi. Davom etasizmi?`)) return;
    void save(it.enabled ? [...disabled, it.kind] : disabled.filter((k) => k !== it.kind));
  };
  const needle = q.trim().toLowerCase();
  const items = data.items.filter((i) => !needle || `${i.label} ${i.kind} ${i.description}`.toLowerCase().includes(needle));

  return (
    <div className="max-w-4xl space-y-4">
      <PageTitle>Slayd turlari</PageTitle>
      <p className="text-sm text-muted">
        Oʻchirilgan tur AI ga berilmaydi va yangi taqdimotlarda ishlatilmaydi. Avval yaratilgan taqdimotlar oʻzgarmaydi. Kamida {data.min} ta asosiy tur yoqiq qolishi shart (hozir {bodyOn} ta).
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted" aria-hidden="true" />
          <input className="input pl-8" placeholder="Qidirish" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Qidirish" data-testid="slide-search" />
        </label>
        <button type="button" className="btn border border-line" disabled={busy || disabled.length === 0} onClick={() => void save([])} data-testid="enable-all">
          Hammasini yoqish
        </button>
        {busy && <Spinner />}
        {saved && !busy && !error && (
          <span role="status" className="text-sm text-brand-strong" data-testid="types-saved">
            Saqlandi
          </span>
        )}
      </div>
      <ActionError code={error} />
      <ul className="divide-y divide-line rounded-xl border border-line">
        {items.map((it) => (
          <li key={it.kind} className="p-3" data-testid={`type-${it.kind}`}>
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="font-medium">
                  {it.label}{" "}
                  <span className="text-xs text-muted">
                    {it.kind} · {GROUPS[it.group] ?? it.group}
                  </span>
                </div>
                <div className="truncate text-sm text-muted" title={it.description}>
                  {it.description}
                </div>
              </div>
              <button type="button" className="text-sm text-brand-strong" onClick={() => setOpen(open === it.kind ? null : it.kind)}>
                Namuna
              </button>
              {it.locked ? (
                <span className="flex items-center gap-1 text-sm text-muted" title="Majburiy tur: oʻchirib boʻlmaydi">
                  <Lock className="size-4" aria-hidden="true" /> majburiy
                </span>
              ) : (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" role="switch" checked={it.enabled} disabled={busy} onChange={() => toggle(it)} aria-label={`${it.label} yoqilgan`} />
                  {it.enabled ? "Yoqiq" : "Oʻchiq"}
                </label>
              )}
            </div>
            {open === it.kind && <Sample kind={it.kind} />}
          </li>
        ))}
      </ul>
    </div>
  );
}
