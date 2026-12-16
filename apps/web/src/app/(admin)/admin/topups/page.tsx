"use client";

import { useEffect, useState } from "react";
import { FileText, Search } from "lucide-react";
import type { AdminTopUpDto, AdminUnmatchedDto } from "@akadembot/shared";
import { ActionError, List, Pager, ReasonModal, som, Tabs, useAction, usePaged, when } from "@/components/admin/common";
import { useDebounced } from "@/components/admin/user-line";
import { Modal } from "@/components/modal";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/use-load";

type Tab = "PENDING" | "UNMATCHED" | "HISTORY" | "APPROVED" | "REJECTED" | "EXPIRED";
const STATUS: Record<string, string> = { PENDING: "Kutilmoqda", APPROVED: "Tasdiqlangan", REJECTED: "Rad etilgan", EXPIRED: "Muddati oʻtgan", CANCELLED: "Bekor qilingan" };
const HISTORY_FILTERS: [Tab, string][] = [["HISTORY", "Hammasi"], ["APPROVED", "Tasdiqlangan"], ["REJECTED", "Rad etilgan"], ["EXPIRED", "Muddati oʻtgan"]];

function Unmatched() {
  const { data, failed, reload } = useLoad<AdminUnmatchedDto[]>("/admin/payments/unmatched");
  const { busy, error, run } = useAction(reload);
  const [confirm, setConfirm] = useState<{ event: AdminUnmatchedDto; candidate: AdminUnmatchedDto["candidates"][number] } | null>(null);

  return (
    <>
      <ActionError code={error} />
      <List items={data ?? undefined} failed={failed} reload={reload} empty="Moslanmagan kirim yoʻq.">
        {(event) => (
          <li key={event.id} className="card p-4" data-testid="unmatched-row">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-xl font-bold tabular-nums">{event.amount === null ? "Summa aniqlanmadi" : som(event.amount)}</p>
              <p className="text-sm text-muted">
                {when(event.createdAt)} · {event.outcome === "ambiguous" ? "bir nechta mos soʻrov" : "mos soʻrov topilmadi"}
              </p>
            </div>
            {event.text && <p className="mt-2 whitespace-pre-wrap break-words rounded-2xl bg-surface-2 p-3 text-sm">{event.text}</p>}
            {event.candidates.length ? (
              <ul className="mt-3 space-y-2">
                {event.candidates.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line p-3">
                    <span className="min-w-0 text-sm">
                      <span className="block break-words font-semibold">{c.userName}</span>
                      <span className="text-muted">
                        {som(c.uniqueAmount ?? c.amount)} · {when(c.createdAt)} · {STATUS[c.status] ?? c.status}
                      </span>
                    </span>
                    <button type="button" disabled={busy} onClick={() => setConfirm({ event, candidate: c })} className="btn bg-brand text-on-brand" data-testid="unmatched-approve">
                      ✅ Tasdiqlash
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-muted">Shu summadagi ochiq soʻrov yoʻq.</p>
            )}
          </li>
        )}
      </List>
      <Modal open={confirm !== null} title="Qoʻlda tasdiqlash" onClose={() => setConfirm(null)}>
        {confirm && (
          <div className="space-y-4">
            <p className="text-sm">
              <strong>{confirm.candidate.userName}</strong> balansiga <strong>{som(confirm.event.amount!)}</strong> qoʻshiladi. Buni ortga qaytarib boʻlmaydi.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirm(null)} className="btn border border-line">
                Bekor qilish
              </button>
              <button
                type="button"
                className="btn bg-brand text-on-brand"
                data-testid="unmatched-confirm"
                onClick={() => {
                  const body = { eventId: confirm.event.id, topUpId: confirm.candidate.id };
                  setConfirm(null);
                  void run(() => api("/admin/payments/unmatched/approve", { method: "POST", body }));
                }}
              >
                Tasdiqlash
              </button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

function Requests({ status }: { status: Tab }) {
  const [q, setQ] = useState("");
  const query = useDebounced(q.trim(), 300);
  const list = usePaged<AdminTopUpDto>(`/admin/topups?status=${status}&q=${encodeURIComponent(query)}`);
  const { busy, error, run } = useAction(list.reload);
  const [rejecting, setRejecting] = useState<AdminTopUpDto | null>(null);
  const [receipt, setReceipt] = useState<AdminTopUpDto | null>(null);
  const { setPage } = list;
  useEffect(() => setPage(0), [status, query, setPage]);

  // Telegramda ko'rib chiqilgan to'lovlar shu ro'yxatdan ham tushib ketadi.
  const { reload } = list;
  useEffect(() => {
    const timer = setInterval(() => void reload(), 10_000);
    return () => clearInterval(timer);
  }, [reload]);

  return (
    <>
      <label className="relative mb-4 block">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input type="search" className="field !rounded-full !pl-12" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Foydalanuvchi ismi" aria-label="Toʻlovlardan qidirish" />
      </label>
      <ActionError code={error} />
      <List items={list.data?.items} failed={list.failed} reload={list.reload} empty="Soʻrov yoʻq.">
        {(t) => (
          <li key={t.id} className="card flex flex-wrap items-start gap-4 p-4" data-testid="topup-row">
            {t.receipt && (
              <button type="button" onClick={() => setReceipt(t)} className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-xl border border-line" aria-label="Chekni koʻrish">
                {t.receipt === "image" ? (
                  // eslint-disable-next-line @next/next/no-img-element -- himoyalangan fayl, optimizator cookie yubormaydi
                  <img src={`/api/admin/topups/${t.id}/receipt`} alt="Chek" className="size-full object-cover" />
                ) : (
                  <FileText className="size-8 text-brand" />
                )}
              </button>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xl font-bold tabular-nums">{som(t.amount)}</p>
              <p className="break-words text-sm">{t.userName}</p>
              <p className="text-sm text-muted">
                {when(t.createdAt)}
                {t.status !== "PENDING" && ` · ${STATUS[t.status] ?? t.status}`}
              </p>
              {t.duplicate && <p className="text-sm font-semibold text-accent">Diqqat: xuddi shu chek fayli boshqa soʻrovda ham bor.</p>}
              {t.note && <p className="text-sm text-muted">Sabab: {t.note}</p>}
            </div>
            {t.status === "PENDING" && (
              <div className="flex w-full gap-2 sm:w-auto">
                <button type="button" disabled={busy} onClick={() => void run(() => api(`/admin/topups/${t.id}/approve`, { method: "POST" }))} className="btn flex-1 bg-brand text-on-brand">
                  Tasdiqlash
                </button>
                <button type="button" disabled={busy} onClick={() => setRejecting(t)} className="btn flex-1 border border-line text-accent">
                  Rad etish
                </button>
              </div>
            )}
          </li>
        )}
      </List>
      <Pager page={list.page} more={list.data?.more ?? false} setPage={list.setPage} />

      <ReasonModal
        title={rejecting && `${som(rejecting.amount)} soʻrovini rad etish`}
        onClose={() => setRejecting(null)}
        onSubmit={(reason) => {
          const id = rejecting!.id;
          setRejecting(null);
          void run(() => api(`/admin/topups/${id}/reject`, { method: "POST", body: { reason } }));
        }}
      />
      <Modal open={receipt !== null} wide title="Chek" onClose={() => setReceipt(null)}>
        {receipt?.receipt === "image" && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/admin/topups/${receipt.id}/receipt`} alt="Chek" className="mx-auto max-h-[75vh] object-contain" />
        )}
        {receipt?.receipt === "pdf" && (
          <a href={`/api/admin/topups/${receipt.id}/receipt`} target="_blank" rel="noreferrer" className="btn border border-line">
            PDF chekni ochish
          </a>
        )}
      </Modal>
    </>
  );
}

export default function TopUps() {
  const [tab, setTab] = useState<Tab>("PENDING");
  const main = tab === "PENDING" || tab === "UNMATCHED" ? tab : "HISTORY";
  return (
    <>
      <Tabs value={main} onChange={setTab} options={[["PENDING", "Kutilmoqda"], ["UNMATCHED", "Moslanmagan kirimlar"], ["HISTORY", "Tarix"]]} />
      {main === "HISTORY" && <Tabs value={tab} onChange={setTab} options={HISTORY_FILTERS} />}
      {tab === "UNMATCHED" ? <Unmatched /> : <Requests status={tab} />}
    </>
  );
}
