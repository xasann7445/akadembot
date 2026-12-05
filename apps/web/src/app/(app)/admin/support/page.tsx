"use client";

import { useCallback, useState, type FormEvent } from "react";
import type { AdminSupportDto, AdminSupportThreadDto } from "@akadembot/shared";
import { ActionError, List, useAction, when } from "@/components/admin/common";
import { Modal } from "@/components/modal";
import { PageTitle, SkeletonList } from "@/components/ui";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/use-load";

function Thread({ userId }: { userId: string }) {
  const thread = useLoad<AdminSupportDto>(`/admin/support/${userId}`);
  const { busy, error, run } = useAction(thread.reload);
  const [text, setText] = useState("");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await api(`/admin/support/${userId}`, { method: "POST", body: { text } });
      setText("");
    });
  };

  if (!thread.data) return <SkeletonList rows={2} />;
  return (
    <div className="space-y-3">
      <ol className="max-h-72 space-y-2 overflow-y-auto">
        {thread.data.messages.map((m) => (
          <li key={m.id} className={`w-fit max-w-[85%] whitespace-pre-line break-words rounded-2xl px-3 py-2 text-sm ${m.fromAdmin ? "ml-auto bg-brand-soft" : "bg-surface-2"}`}>
            {m.body}
            <span className="block text-xs text-muted">{when(m.createdAt)}</span>
          </li>
        ))}
      </ol>
      <form onSubmit={submit} className="space-y-2">
        <textarea className="field resize-y" rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} aria-label="Javob" placeholder="Javob yozing…" />
        <ActionError code={error} />
        <button type="submit" disabled={busy || text.trim().length < 2} className="btn bg-brand text-on-brand">
          Javob berish
        </button>
      </form>
    </div>
  );
}

export default function Support() {
  const list = useLoad<AdminSupportThreadDto[]>("/admin/support");
  const [open, setOpen] = useState<AdminSupportThreadDto | null>(null);
  const reload = list.reload;
  const close = useCallback(() => {
    setOpen(null);
    void reload();
  }, [reload]);

  return (
    <>
      <PageTitle>Yordam xabarlari</PageTitle>
      <List items={list.data ?? undefined} failed={list.failed} reload={list.reload} empty="Xabar yoʻq.">
        {(thread) => (
          <li key={thread.userId}>
            <button type="button" onClick={() => setOpen(thread)} className="card block w-full p-4 text-left hover:border-brand">
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{thread.userName}</span>
                {thread.unread > 0 && <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-surface">{thread.unread}</span>}
              </span>
              <span className="mt-1 block truncate text-sm">{thread.last}</span>
              <span className="text-xs text-muted">{when(thread.updatedAt)}</span>
            </button>
          </li>
        )}
      </List>
      <Modal open={open !== null} title={open?.userName ?? ""} onClose={close}>
        {open && <Thread userId={open.userId} />}
      </Modal>
    </>
  );
}
