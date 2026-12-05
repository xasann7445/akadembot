"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { SettingKey, Settings } from "@akadembot/shared";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/use-load";
import { LoadError, PageTitle, SkeletonList, Spinner } from "../ui";
import { ActionError, useAction } from "./common";

export function SettingsForm({ title, fields }: { title: string; fields: [SettingKey, string][] }) {
  const { data, failed, reload, setData } = useLoad<Settings>("/admin/settings");
  const [values, setValues] = useState<Partial<Record<SettingKey, string>>>({});
  const [saved, setSaved] = useState(false);
  const { busy, error, run } = useAction(() => setSaved(true));

  useEffect(() => {
    if (data) setValues(Object.fromEntries(fields.map(([key]) => [key, String(data[key])])));
  }, [data, fields]);

  if (failed) return <LoadError onRetry={() => void reload()} />;
  if (!data) return <SkeletonList rows={4} />;

  const valid = fields.every(([key]) => /^\d+$/.test(values[key] ?? ""));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSaved(false);
    void run(async () => {
      const body = { values: Object.fromEntries(fields.map(([key]) => [key, Number(values[key])])) };
      setData(await api<Settings>("/admin/settings", { method: "PUT", body }));
    });
  };

  return (
    <div className="max-w-xl">
      <PageTitle>{title}</PageTitle>
      <form onSubmit={submit} className="card space-y-3 p-5">
        {fields.map(([key, label]) => (
          <label key={key} className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium">
            {label}
            <input
              type="number"
              min={0}
              className="field w-36! text-right tabular-nums"
              value={values[key] ?? ""}
              onChange={(e) => {
                setSaved(false);
                setValues({ ...values, [key]: e.target.value });
              }}
            />
          </label>
        ))}
        <ActionError code={error} />
        <div className="flex items-center justify-end gap-3">
          {saved && (
            <span role="status" className="text-sm font-medium text-brand-strong">
              Saqlandi
            </span>
          )}
          <button type="submit" disabled={busy || !valid} className="btn bg-brand text-on-brand">
            {busy && <Spinner />}
            Saqlash
          </button>
        </div>
      </form>
    </div>
  );
}
