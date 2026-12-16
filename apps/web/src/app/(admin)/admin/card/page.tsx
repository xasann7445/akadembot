"use client";

import { useEffect, useState } from "react";
import type { AdminCardDto } from "@akadembot/shared";
import { ActionError, useAction } from "@/components/admin/common";
import { Modal } from "@/components/modal";
import { LoadError, SkeletonList } from "@/components/ui";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/use-load";

export default function CardSettings() {
  const { data, failed, reload } = useLoad<AdminCardDto>("/admin/card");
  const { busy, error, run } = useAction(reload);
  const [number, setNumber] = useState("");
  const [holder, setHolder] = useState("");
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (!data) return;
    setNumber(data.number ?? "");
    setHolder(data.holder ?? "");
  }, [data]);

  if (failed) return <LoadError onRetry={() => void reload()} />;
  if (!data) return <SkeletonList rows={2} />;
  const digits = number.replace(/[\s-]/g, "");
  const valid = /^\d{16,19}$/.test(digits);

  return (
    <div className="max-w-xl">
      <form
        className="card space-y-4 p-5 sm:p-7"
        onSubmit={(e) => {
          e.preventDefault();
          setConfirm(true);
        }}
      >
        <label className="block text-sm font-medium">
          Karta raqami
          <input className="field mt-1 tabular-nums" inputMode="numeric" value={number} onChange={(e) => setNumber(e.target.value)} placeholder="8600 0000 0000 0000" data-testid="card-number" />
        </label>
        <label className="block text-sm font-medium">
          Karta egasi
          <input className="field mt-1" value={holder} maxLength={100} onChange={(e) => setHolder(e.target.value)} data-testid="card-holder" />
        </label>
        <p className="text-sm text-muted">{data.source === "panel" ? "Shu sahifada saqlangan karta ishlatilmoqda." : data.source === "env" ? "Hozir serverdagi CARD_NUMBER ishlatilmoqda. Bu yerda saqlasangiz, shu yerdagisi ustun boʻladi." : "Karta hali kiritilmagan."}</p>
        <ActionError code={error} />
        <button type="submit" disabled={busy || !valid} className="btn bg-brand text-on-brand">
          Saqlash
        </button>
      </form>
      <Modal open={confirm} title="Kartani oʻzgartirish" onClose={() => setConfirm(false)}>
        <div className="space-y-4">
          <p className="text-sm">
            Foydalanuvchilar pulni shu kartaga oʻtkazadi, toʻlov xabarlari ham shu kartaning oxirgi 4 raqami boʻyicha qabul qilinadi:
          </p>
          <p className="rounded-2xl bg-surface-2 p-3 text-center text-lg font-semibold tabular-nums">{digits.replace(/(\d{4})(?=\d)/g, "$1 ")}</p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setConfirm(false)} className="btn border border-line">
              Bekor qilish
            </button>
            <button
              type="button"
              className="btn bg-brand text-on-brand"
              data-testid="card-confirm"
              onClick={() => {
                setConfirm(false);
                void run(() => api("/admin/card", { method: "PUT", body: { number: digits, holder: holder.trim() || null } }));
              }}
            >
              Saqlash
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
