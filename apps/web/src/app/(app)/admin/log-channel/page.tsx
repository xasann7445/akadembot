"use client";

import { useState, type FormEvent } from "react";
import { Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/use-load";
import { ActionError, useAction } from "@/components/admin/common";
import { LoadError, PageTitle, SkeletonList, Spinner } from "@/components/ui";

interface Data {
  channel: { chatId: string; title: string; enabled: boolean } | null;
}

export default function LogChannelAdmin() {
  const { data, failed, reload } = useLoad<Data>("/admin/log-channel");
  const [ref, setRef] = useState("");
  const { busy, error, run } = useAction(reload);

  if (failed) return <LoadError onRetry={() => void reload()} />;
  if (!data) return <SkeletonList rows={2} />;

  const save = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await api("/admin/log-channel", { method: "PUT", body: { ref } });
      setRef("");
    });
  };
  const toggle = (enabled: boolean) => void run(() => api("/admin/log-channel", { method: "PATCH", body: { enabled } }));
  const remove = () => {
    if (window.confirm("Hisobot kanalini uzasizmi?")) void run(() => api("/admin/log-channel", { method: "DELETE" }));
  };

  return (
    <div className="max-w-3xl space-y-5">
      <PageTitle>Hisobot kanali</PageTitle>

      <section className="card space-y-3 p-5">
        <h2 className="font-semibold">{data.channel ? "Kanalni almashtirish" : "Kanal ulash"}</h2>
        <form onSubmit={save} className="space-y-3">
          <input className="field" placeholder="-100… kanal ID, @kanal yoki t.me/kanal" value={ref} maxLength={200} onChange={(e) => setRef(e.target.value)} aria-label="Kanal ID" />
          <button type="submit" disabled={busy || ref.trim().length < 3} className="btn bg-brand text-on-brand">
            {busy && <Spinner />}
            Ulash
          </button>
        </form>
        <ActionError code={error} />
        <p className="text-sm text-muted">
          Avval botni kanalga administrator qilib qoʻshing (xabar yuborish huquqi bilan). Ulanganda kanalga sinov xabari boradi. Keyin har bir tayyor boʻlgan ish
          (taqdimot, referat, insho va boshqalar) haqida kim, nima, necha pulga va qachon yaratgani yuboriladi.
        </p>
      </section>

      {data.channel && (
        <article className="card flex flex-wrap items-center gap-3 p-4">
          <div className="min-w-0 flex-1">
            <p className="break-words font-semibold">{data.channel.title}</p>
            <p className="text-sm text-muted">ID: {data.channel.chatId}</p>
          </div>
          <label className="flex items-center gap-2 text-sm">
            Yoqilgan
            <input type="checkbox" role="switch" className="size-5 accent-[var(--brand)]" checked={data.channel.enabled} disabled={busy} onChange={(e) => toggle(e.target.checked)} />
          </label>
          <button type="button" onClick={remove} disabled={busy} aria-label="Uzish" className="grid size-10 place-items-center rounded-xl border border-line text-accent">
            <Trash2 className="size-4" />
          </button>
        </article>
      )}
    </div>
  );
}
