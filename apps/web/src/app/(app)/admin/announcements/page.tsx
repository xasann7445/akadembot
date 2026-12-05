"use client";

import { useState, type FormEvent } from "react";
import type { AdminAnnouncementDto } from "@akadembot/shared";
import { ActionError, List, useAction, when } from "@/components/admin/common";
import { PageTitle } from "@/components/ui";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/use-load";

export default function Announcements() {
  const list = useLoad<AdminAnnouncementDto[]>("/admin/announcements");
  const { busy, error, run } = useAction(list.reload);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await api("/admin/announcements", { method: "POST", body: { title, body } });
      setTitle("");
      setBody("");
    });
  };

  return (
    <>
      <PageTitle>Eʼlonlar</PageTitle>
      <form onSubmit={submit} className="card mb-4 space-y-3 p-4">
        <input className="field" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Sarlavha" aria-label="Sarlavha" />
        <textarea className="field resize-y" rows={3} value={body} maxLength={1000} onChange={(e) => setBody(e.target.value)} placeholder="Matn" aria-label="Matn" />
        <button type="submit" disabled={busy || title.trim().length < 3 || body.trim().length < 3} className="btn bg-brand text-on-brand">
          Hammaga yuborish
        </button>
      </form>
      <ActionError code={error} />
      <List items={list.data ?? undefined} failed={list.failed} reload={list.reload} empty="Hali eʼlon yoʻq.">
        {(a) => (
          <li key={a.id} className="card p-4">
            <p className="font-semibold">{a.title}</p>
            <p className="mt-1 whitespace-pre-line break-words text-sm">{a.body}</p>
            <p className="mt-1 text-xs text-muted">{when(a.createdAt)}</p>
          </li>
        )}
      </List>
    </>
  );
}
