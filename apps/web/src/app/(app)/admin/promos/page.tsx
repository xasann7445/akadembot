"use client";

import { useState, type FormEvent } from "react";
import type { AdminPromoDto } from "@akadembot/shared";
import { ActionError, List, som, useAction, when } from "@/components/admin/common";
import { PageTitle } from "@/components/ui";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/use-load";

const EMPTY = { code: "", kind: "AMOUNT" as "AMOUNT" | "PERCENT", amount: "", maxUses: "", expiresAt: "" };

export default function Promos() {
  const list = useLoad<AdminPromoDto[]>("/admin/promos");
  const { busy, error, run } = useAction(list.reload);
  const [form, setForm] = useState(EMPTY);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await api("/admin/promos", {
        method: "POST",
        body: {
          code: form.code,
          kind: form.kind,
          amount: Number(form.amount),
          maxUses: form.maxUses ? Number(form.maxUses) : null,
          // Tanlangan kun oxirigacha amal qiladi.
          expiresAt: form.expiresAt ? new Date(`${form.expiresAt}T23:59:59`).toISOString() : null,
        },
      });
      setForm(EMPTY);
    });
  };

  const field = (key: keyof typeof EMPTY, label: string, type = "text") => (
    <label className="text-sm font-medium">
      {label}
      <input type={type} className="field mt-1" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </label>
  );

  return (
    <>
      <PageTitle>Promokodlar</PageTitle>
      <form onSubmit={submit} className="card mb-4 grid gap-3 p-4 sm:grid-cols-3">
        {field("code", "Kod")}
        <label className="text-sm font-medium">
          Turi
          <select className="field mt-1" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as "AMOUNT" | "PERCENT" })}>
            <option value="AMOUNT">Summa (soʻm)</option>
            <option value="PERCENT">Foiz (keyingi toʻlovga)</option>
          </select>
        </label>
        {field("amount", form.kind === "AMOUNT" ? "Bonus summasi" : "Foiz", "number")}
        {field("maxUses", "Limit (boʻsh = cheksiz)", "number")}
        {field("expiresAt", "Amal qilish muddati", "date")}
        <button type="submit" disabled={busy || form.code.trim().length < 3 || !Number(form.amount)} className="btn self-end bg-brand text-on-brand">
          Yaratish
        </button>
      </form>
      <ActionError code={error} />
      <List items={list.data ?? undefined} failed={list.failed} reload={list.reload} empty="Promokod yoʻq.">
        {(p) => (
          <li key={p.id} className="card flex flex-wrap items-center justify-between gap-2 p-4">
            <div>
              <p className="font-mono font-bold">{p.code}</p>
              <p className="text-sm text-muted">
                {p.kind === "AMOUNT" ? som(p.amount) : `${p.amount}%`} · {p.usedCount}/{p.maxUses ?? "∞"} ishlatilgan
                {p.expiresAt && ` · ${when(p.expiresAt)} gacha`}
              </p>
            </div>
            <button type="button" disabled={busy} onClick={() => void run(() => api(`/admin/promos/${p.id}`, { method: "PATCH", body: { active: !p.active } }))} className="btn border border-line">
              {p.active ? "Oʻchirish" : "Yoqish"}
            </button>
          </li>
        )}
      </List>
    </>
  );
}
