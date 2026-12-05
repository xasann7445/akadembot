"use client";

import type { AdminAuditDto } from "@akadembot/shared";
import { List, Pager, usePaged, when } from "@/components/admin/common";
import { PageTitle } from "@/components/ui";

export default function Audit() {
  const list = usePaged<AdminAuditDto>("/admin/audit");
  return (
    <>
      <PageTitle>Audit jurnali</PageTitle>
      <List items={list.data?.items} failed={list.failed} reload={list.reload} empty="Hali yozuv yoʻq.">
        {(a) => (
          <li key={a.id} className="card p-3 text-sm" data-testid="audit-row">
            <p>
              <strong className="font-mono">{a.action}</strong> · {a.admin} · <span className="text-muted">{when(a.createdAt)}</span>
            </p>
            <p className="break-all text-muted">
              {a.target} {a.details !== "{}" && a.details}
            </p>
          </li>
        )}
      </List>
      <Pager page={list.page} more={list.data?.more ?? false} setPage={list.setPage} />
    </>
  );
}
