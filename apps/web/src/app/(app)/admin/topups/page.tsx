"use client";

import { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import type { AdminTopUpDto } from "@akadembot/shared";
import { ActionError, List, Pager, ReasonModal, som, Tabs, useAction, usePaged, when } from "@/components/admin/common";
import { Modal } from "@/components/modal";
import { PageTitle } from "@/components/ui";
import { api } from "@/lib/api";

export default function TopUps() {
  const [status, setStatus] = useState<AdminTopUpDto["status"]>("PENDING");
  const list = usePaged<AdminTopUpDto>(`/admin/topups?status=${status}`);
  const { busy, error, run } = useAction(list.reload);
  const [rejecting, setRejecting] = useState<AdminTopUpDto | null>(null);
  const [receipt, setReceipt] = useState<AdminTopUpDto | null>(null);

  // Telegramda ko'rib chiqilgan to'lovlar shu ro'yxatdan ham tushib ketadi.
  const { reload } = list;
  useEffect(() => {
    const timer = setInterval(() => void reload(), 10_000);
    return () => clearInterval(timer);
  }, [reload]);

  return (
    <>
      <PageTitle>Toʻlov soʻrovlari</PageTitle>
      <Tabs
        value={status}
        onChange={(v) => {
          list.setPage(0);
          setStatus(v);
        }}
        options={[["PENDING", "Kutilmoqda"], ["APPROVED", "Tasdiqlangan"], ["REJECTED", "Rad etilgan"]]}
      />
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
              <p className="text-sm text-muted">{when(t.createdAt)}</p>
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
