"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/use-load";
import { LoadError, PageTitle, SkeletonList, Spinner } from "@/components/ui";
import { ActionError, useAction } from "@/components/admin/common";

interface Data {
  max: number;
  items: { slot: string; label: string; text: string; model: string; inputUzsPerMillion: number }[];
}

/** Oʻzbekcha lotin matn: taxminan 3 belgi = 1 token. */
const tokensOf = (chars: number) => Math.ceil(chars / 3);
const som = (n: number) => (n < 10 ? n.toFixed(2) : Math.round(n).toLocaleString("ru-RU")).replace(".", ",");

function Counter({ text, model, perMillion }: { text: string; model: string; perMillion: number }) {
  const chars = text.length;
  const tokens = tokensOf(chars);
  const full = (tokens * perMillion) / 1_000_000;
  return (
    <div className="mt-1 text-right text-xs text-muted tabular-nums" data-testid="ins-counter">
      {chars.toLocaleString("ru-RU")} belgi · ≈{tokens.toLocaleString("ru-RU")} token · har AI chaqiruviga ≈{som(full)} soʻm ({model}); keshdan keyin ≈{som(full * 0.1)} soʻm
    </div>
  );
}

function BasePrompt({ slot }: { slot: string }) {
  const [prompt, setPrompt] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const toggle = async () => {
    setOpen(!open);
    if (!open && prompt === null) setPrompt((await api<{ prompt: string }>(`/admin/ai-instructions/${slot}/prompt`)).prompt);
  };
  return (
    <div className="mt-1">
      <button type="button" onClick={() => void toggle()} className="text-sm font-medium text-brand-strong underline" data-testid={`prompt-toggle-${slot}`}>
        {open ? "Asosiy promptni yashirish" : "Hozirgi asosiy promptni koʻrish"}
      </button>
      {open && (
        <pre data-testid={`prompt-${slot}`} className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-xl bg-black/5 p-3 text-xs dark:bg-white/10">
          {prompt ?? "Yuklanmoqda…"}
        </pre>
      )}
    </div>
  );
}

export default function AiInstructions() {
  const { data, failed, reload } = useLoad<Data>("/admin/ai-instructions");
  const [values, setValues] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const { busy, error, run } = useAction(() => setSaved(true));

  useEffect(() => {
    if (data) setValues(Object.fromEntries(data.items.map((i) => [i.slot, i.text])));
  }, [data]);

  if (failed) return <LoadError onRetry={() => void reload()} />;
  if (!data) return <SkeletonList rows={4} />;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSaved(false);
    void run(() => api("/admin/ai-instructions", { method: "PUT", body: { values } }));
  };

  return (
    <div className="max-w-2xl">
      <PageTitle>AI koʻrsatmalari</PageTitle>
      <p className="mb-3 text-sm text-muted">
        Yozgan matningiz xizmatning asosiy system promptiga «Qo&apos;shimcha qoidalar:» sarlavhasi bilan qoʻshiladi. Boʻsh qoldirilsa hech narsa qoʻshilmaydi. Saqlangach keyingi ishlarga darhol taʼsir qiladi.
      </p>
      <form onSubmit={submit} className="space-y-4">
        {data.items.map((item) => (
          <div key={item.slot} className="card p-4">
            <label className="block text-sm font-semibold" htmlFor={`ins-${item.slot}`}>
              {item.label}
            </label>
            <textarea
              id={`ins-${item.slot}`}
              data-testid={`ins-${item.slot}`}
              rows={5}
              maxLength={data.max}
              className="field mt-1 w-full"
              value={values[item.slot] ?? ""}
              onChange={(e) => {
                setSaved(false);
                setValues({ ...values, [item.slot]: e.target.value });
              }}
            />
            <Counter text={values[item.slot] ?? ""} model={item.model} perMillion={item.inputUzsPerMillion} />
            <BasePrompt slot={item.slot} />
          </div>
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
