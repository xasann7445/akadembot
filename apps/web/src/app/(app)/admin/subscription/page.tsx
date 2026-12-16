"use client";

import { useState, type FormEvent } from "react";
import { Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/use-load";
import { ActionError, useAction } from "@/components/admin/common";
import { LoadError, PageTitle, SkeletonList, Spinner } from "@/components/ui";

interface Channel {
  id: string;
  chatId: string;
  title: string;
  username: string | null;
  inviteLink: string;
  position: number;
  active: boolean;
  problem: boolean;
  joined: number;
}
interface Data {
  enabled: boolean;
  requireWeb: boolean;
  channels: Channel[];
}

export default function SubscriptionAdmin() {
  const { data, failed, reload } = useLoad<Data>("/admin/subscription");
  const [ref, setRef] = useState("");
  const [invite, setInvite] = useState("");
  const { busy, error, run } = useAction(reload);

  if (failed) return <LoadError onRetry={() => void reload()} />;
  if (!data) return <SkeletonList rows={4} />;

  const toggle = (body: { enabled?: boolean; requireWeb?: boolean }) => void run(() => api("/admin/subscription", { method: "PATCH", body }));
  const add = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await api("/admin/subscription/channels", { method: "POST", body: { ref, inviteLink: invite || undefined } });
      setRef("");
      setInvite("");
    });
  };
  const patch = (id: string, body: object) => void run(() => api(`/admin/subscription/channels/${id}`, { method: "PATCH", body }));
  const remove = (c: Channel) => {
    if (window.confirm(`«${c.title}» kanalini roʻyxatdan olib tashlaysizmi?`)) void run(() => api(`/admin/subscription/channels/${c.id}`, { method: "DELETE" }));
  };

  return (
    <div className="max-w-3xl space-y-5">
      <PageTitle>Majburiy obuna</PageTitle>

      {!data.enabled && data.channels.some((c) => c.active) && (
        <p role="alert" className="rounded-xl bg-accent-soft p-3 text-sm font-medium">
          ⚠️ Kanal qoʻshilgan, lekin majburiy obuna oʻchiq: hozir hech kim tekshirilmayapti. Pastdagi «Majburiy obunani yoqish» ni yoqing.
        </p>
      )}

      <section className="card space-y-3 p-5">
        <label className="flex items-center justify-between gap-3 font-medium">
          Majburiy obunani yoqish
          <input type="checkbox" role="switch" className="size-5 accent-[var(--brand)]" checked={data.enabled} disabled={busy} onChange={(e) => toggle({ enabled: e.target.checked })} />
        </label>
        <p className="text-sm text-muted">
          Oʻchiq boʻlsa yoki faol kanal boʻlmasa, hech qanday tekshiruv va Telegram soʻrovi yoʻq. Adminlar (ADMIN_TELEGRAM_IDS) tekshiruvdan ozod.
        </p>
        <label className="flex items-center justify-between gap-3 border-t border-line pt-3 font-medium">
          Saytda ham talab qilish
          <input type="checkbox" role="switch" className="size-5 accent-[var(--brand)]" checked={data.requireWeb} disabled={busy} onChange={(e) => toggle({ requireWeb: e.target.checked })} />
        </label>
        <p className="text-sm text-muted">
          Yoqilsa, Google orqali kirgan va Telegrami ulanmagan foydalanuvchiga «Telegram akkauntingizni ulang» chiqadi. Oʻchiq boʻlsa tekshiruv faqat Telegram foydalanuvchilariga.
        </p>
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="font-semibold">Kanal qoʻshish</h2>
        <form onSubmit={add} className="space-y-3">
          <input className="field" placeholder="@kanal, -100… ID yoki t.me/kanal" value={ref} maxLength={200} onChange={(e) => setRef(e.target.value)} aria-label="Kanal" />
          <input className="field" placeholder="Taklif havolasi (faqat yopiq kanal, ixtiyoriy: boʻsh boʻlsa bot yaratadi)" value={invite} maxLength={200} onChange={(e) => setInvite(e.target.value)} aria-label="Taklif havolasi" />
          <button type="submit" disabled={busy || ref.trim().length < 3} className="btn bg-brand text-on-brand">
            {busy && <Spinner />}
            Qoʻshish
          </button>
        </form>
        <ActionError code={error} />
        <p className="text-sm text-muted">Bot avval kanalga administrator qilib qoʻshilgan boʻlishi shart. Kanal nomi Telegramdan avtomatik olinadi.</p>
      </section>

      <section className="space-y-3">
        {data.channels.length === 0 && <p className="card p-5 text-muted">Hali kanal qoʻshilmagan. Funksiya kanal qoʻshilmaguncha ishlamaydi.</p>}
        {data.channels.map((c) => (
          <article key={c.id} className="card flex flex-wrap items-center gap-3 p-4">
            <div className="min-w-0 flex-1">
              <p className="break-words font-semibold">
                {c.title} {c.username && <span className="font-normal text-muted">@{c.username}</span>}
              </p>
              <a href={c.inviteLink} target="_blank" rel="noreferrer" className="break-all text-sm text-brand underline">
                {c.inviteLink}
              </a>
              <p className="text-sm text-muted">
                Obuna boʻlganlar: <b>{c.joined}</b> · ID: {c.chatId}
              </p>
              {c.problem && <p className="text-sm font-medium text-accent">⚠️ Tekshiruv ishlamayapti: foydalanuvchilar hozir bloklanmayapti. Botni kanalga admin qiling.</p>}
            </div>
            <label className="flex items-center gap-2 text-sm">
              Tartib
              <input
                type="number"
                min={0}
                className="field w-20"
                defaultValue={c.position}
                onBlur={(e) => Number(e.target.value) !== c.position && patch(c.id, { position: Number(e.target.value) })}
                aria-label="Tartib raqami"
              />
            </label>
            <label className="flex items-center gap-2 text-sm">
              Faol
              <input type="checkbox" role="switch" className="size-5 accent-[var(--brand)]" checked={c.active} disabled={busy} onChange={(e) => patch(c.id, { active: e.target.checked })} />
            </label>
            <button type="button" onClick={() => remove(c)} disabled={busy} aria-label="Oʻchirish" className="grid size-10 place-items-center rounded-xl border border-line text-accent">
              <Trash2 className="size-4" />
            </button>
          </article>
        ))}
      </section>
    </div>
  );
}
