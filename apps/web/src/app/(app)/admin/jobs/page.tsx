"use client";

import { useState } from "react";
import type { AdminJobDto } from "@akadembot/shared";
import { ActionError, List, Pager, ReasonModal, som, Tabs, useAction, usePaged, when } from "@/components/admin/common";
import { StatusBadge } from "@/components/job-bits";
import { PageTitle } from "@/components/ui";
import { api } from "@/lib/api";

export default function Jobs() {
  const [status, setStatus] = useState<"" | "QUEUED" | "PROCESSING" | "DONE" | "FAILED">("");
  const list = usePaged<AdminJobDto>(`/admin/jobs?status=${status}`);
  const { busy, error, run } = useAction(list.reload);
  const [refunding, setRefunding] = useState<AdminJobDto | null>(null);

  return (
    <>
      <PageTitle>Ishlar</PageTitle>
      <Tabs
        value={status}
        onChange={(v) => {
          list.setPage(0);
          setStatus(v);
        }}
        options={[["", "Hammasi"], ["QUEUED", "Navbatda"], ["PROCESSING", "Jarayonda"], ["DONE", "Tayyor"], ["FAILED", "Xato"]]}
      />
      <ActionError code={error} />
      <List items={list.data?.items} failed={list.failed} reload={list.reload} empty="Ish yoʻq.">
        {(job) => (
          <li key={job.id} className="card p-4" data-testid="job-row">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="break-words font-semibold">{job.title}</p>
                <p className="text-sm text-muted">
                  {job.userName} · {job.service} · {som(job.price)} · {when(job.createdAt)}
                  {job.refunded && " · pul qaytarilgan"}
                </p>
                {job.error && <p className="break-words text-sm text-accent">{job.error}</p>}
              </div>
              <StatusBadge status={job.status} />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {job.status === "failed" && job.refunded && (
                <button type="button" disabled={busy} onClick={() => void run(() => api(`/admin/jobs/${job.id}/retry`, { method: "POST" }))} className="btn border border-line">
                  Qayta ishga tushirish (bepul)
                </button>
              )}
              {(job.status === "done" || job.status === "failed") && !job.refunded && (
                <button type="button" disabled={busy} onClick={() => setRefunding(job)} className="btn border border-line text-accent">
                  Pulni qaytarish
                </button>
              )}
            </div>
          </li>
        )}
      </List>
      <Pager page={list.page} more={list.data?.more ?? false} setPage={list.setPage} />
      <ReasonModal
        title={refunding && `${som(refunding.price)} qaytarish`}
        onClose={() => setRefunding(null)}
        onSubmit={(reason) => {
          const id = refunding!.id;
          setRefunding(null);
          void run(() => api(`/admin/jobs/${id}/refund`, { method: "POST", body: { reason } }));
        }}
      />
    </>
  );
}
