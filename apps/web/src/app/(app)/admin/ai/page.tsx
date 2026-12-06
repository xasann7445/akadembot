"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AI_MODELS, AI_MODEL_SLOTS, type SettingKey, type Settings } from "@akadembot/shared";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/use-load";
import { LoadError, PageTitle, SkeletonList, Spinner } from "@/components/ui";
import { ActionError, useAction } from "@/components/admin/common";

const PRICES = ["Haiku 5.5 — $0.10 / $0.50", "Sonnet 5.5 — $2 / $10", "Opus 5.5 — $4 / $20"];

export default function AiModels() {
  const { data, failed, reload, setData } = useLoad<Settings>("/admin/settings");
  const [values, setValues] = useState<Record<string, number>>({});
  const [saved, setSaved] = useState(false);
  const { busy, error, run } = useAction(() => setSaved(true));

  useEffect(() => {
    if (data) setValues(Object.fromEntries(AI_MODEL_SLOTS.map(([slot]) => [slot, data[`ai.model.${slot}` as SettingKey]])));
  }, [data]);

  if (failed) return <LoadError onRetry={() => void reload()} />;
  if (!data) return <SkeletonList rows={4} />;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSaved(false);
    void run(async () => {
      const body = { values: Object.fromEntries(AI_MODEL_SLOTS.map(([slot]) => [`ai.model.${slot}`, values[slot] ?? 0])) };
      setData(await api<Settings>("/admin/settings", { method: "PUT", body }));
    });
  };

  return (
    <div className="max-w-xl">
      <PageTitle>AI modellari</PageTitle>
      <p className="mb-3 text-sm text-muted">Har xizmat uchun model. Oʻzgarish deploy talab qilmaydi: keyingi AI chaqiruvidan kuchga kiradi. Narx: 1 mln token uchun (kirish / chiqish).</p>
      <form onSubmit={submit} className="card space-y-3 p-5">
        {AI_MODEL_SLOTS.map(([slot, label]) => (
          <label key={slot} className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium">
            {label}
            <select
              data-testid={`ai-model-${slot}`}
              className="field w-64!"
              value={values[slot] ?? 0}
              onChange={(e) => {
                setSaved(false);
                setValues({ ...values, [slot]: Number(e.target.value) });
              }}
            >
              {AI_MODELS.map((model, i) => (
                <option key={model} value={i}>
                  {model} ({PRICES[i]})
                </option>
              ))}
            </select>
          </label>
        ))}
        <ActionError code={error} />
        <div className="flex items-center justify-end gap-3">
          {saved && (
            <span role="status" className="text-sm font-medium text-brand-strong">
              Saqlandi
            </span>
          )}
          <button type="submit" disabled={busy} className="btn bg-brand text-on-brand">
            {busy && <Spinner />}
            Saqlash
          </button>
        </div>
      </form>
    </div>
  );
}
