"use client";

import { Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, SendHorizontal, Trash2 } from "lucide-react";
import { findWizard, type ChatSummaryDto, type ChatThreadDto } from "@akadembot/shared";
import { CHAT_SERVICES, Confirm, StepControls } from "@/components/assistant/controls";
import { useAuth } from "@/components/auth";
import { usePreferences } from "@/components/preferences";
import { ErrorNote, SkeletonList, Spinner } from "@/components/ui";
import { api, errorCode } from "@/lib/api";
import { useLoad } from "@/lib/use-load";

function Assistant() {
  const { t } = usePreferences();
  const { refresh } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const id = params.get("t");
  const query = params.get("q");

  const history = useLoad<ChatSummaryDto[]>("/chat/threads");
  const reloadHistory = history.reload;
  const [thread, setThread] = useState<ChatThreadDto | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const sentQuery = useRef<string | null>(null);

  const open = useCallback(
    (next: ChatThreadDto) => {
      setThread(next);
      router.replace(`/assistant?t=${next.id}`, { scroll: false });
      void reloadHistory();
    },
    [router, reloadHistory],
  );

  const run = useCallback(async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(errorCode(e));
    } finally {
      setBusy(false);
    }
  }, []);

  // Bosh sahifadan kelgan soʻrov: yangi suhbat ochiladi (bir marta).
  useEffect(() => {
    if (!query || sentQuery.current === query) return;
    sentQuery.current = query;
    void run(async () => open(await api<ChatThreadDto>("/chat/threads", { method: "POST", body: { message: query.slice(0, 500) } })));
  }, [query, run, open]);

  useEffect(() => {
    if (!id) {
      if (!query) setThread(null);
      return;
    }
    if (thread?.id === id) return;
    void run(async () => setThread(await api<ChatThreadDto>(`/chat/threads/${id}`)));
  }, [id, query, thread?.id, run]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [thread?.messages.length]);

  const post = (path: string, body: object = {}) =>
    run(async () => {
      try {
        setThread(await api<ChatThreadDto>(`/chat/threads/${thread!.id}/${path}`, { method: "POST", body }));
      } catch (e) {
        // Boshqa oynada holat oʻzgargan boʻlsa, yangisini olamiz.
        if (errorCode(e) === "stale_step") setThread(await api<ChatThreadDto>(`/chat/threads/${thread!.id}`));
        throw e;
      }
      if (path === "confirm") void refresh();
      void reloadHistory();
    });

  const send = (event: FormEvent) => {
    event.preventDefault();
    const message = text.trim();
    if (!message || busy) return;
    setText("");
    if (thread) void post("messages", { text: message });
    else void run(async () => open(await api<ChatThreadDto>("/chat/threads", { method: "POST", body: { message: message.slice(0, 500) } })));
  };

  const pickService = (service: string) => {
    if (thread) return void post("service", { service });
    void run(async () => {
      const created = await api<ChatThreadDto>("/chat/threads", { method: "POST", body: {} });
      open(await api<ChatThreadDto>(`/chat/threads/${created.id}/service`, { method: "POST", body: { service } }));
    });
  };

  const remove = () =>
    run(async () => {
      await api(`/chat/threads/${thread!.id}`, { method: "DELETE" });
      setThread(null);
      router.replace("/assistant");
      void reloadHistory();
    });

  const state = thread?.state;
  const step = state?.service ? findWizard(state.service)!.steps.find((s) => s.id === state.stepId) : undefined;
  const idle = !state || state.phase === "idle" || state.phase === "created";

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-2xl font-bold tracking-tight">{t.nav.assistant}</h1>
        {history.data && history.data.length > 0 && (
          <select
            className="field w-44! py-2! text-sm"
            aria-label={t.assistant.history}
            value={thread?.id ?? ""}
            onChange={(e) => e.target.value && router.replace(`/assistant?t=${e.target.value}`)}
          >
            <option value="">{t.assistant.history}</option>
            {history.data.map((h) => (
              <option key={h.id} value={h.id}>
                {h.title}
              </option>
            ))}
          </select>
        )}
        {thread && (
          <>
            <button type="button" onClick={() => void remove()} disabled={busy} className="btn border border-line px-3" aria-label={t.assistant.delete}>
              <Trash2 className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setThread(null);
                setError(null);
                router.replace("/assistant");
              }}
              className="btn border border-line"
            >
              <Plus className="size-4" aria-hidden="true" />
              {t.assistant.newChat}
            </button>
          </>
        )}
      </div>

      {(id || query) && !thread && !error && <SkeletonList rows={3} />}

      <ol className="space-y-3" aria-live="polite" data-testid="chat">
        {!thread && !id && !query && (
          <li className="card max-w-[85%] p-3">{t.assistant.welcome}</li>
        )}
        {thread?.messages.map((m) => (
          <li
            key={m.id}
            data-role={m.role}
            className={`animate-fade-up w-fit max-w-[85%] whitespace-pre-line break-words rounded-2xl px-4 py-2.5 ${
              m.role === "user" ? "ml-auto bg-brand text-on-brand" : "border border-line bg-surface"
            }`}
          >
            {m.content}
          </li>
        ))}
      </ol>

      {idle && !(id && !thread) && (
        <div className="flex flex-wrap gap-2">
          {state?.phase === "created" && state.jobId && (
            <Link href={`/tasks/${state.jobId}`} className="btn bg-brand text-on-brand">
              {t.assistant.openJob}
            </Link>
          )}
          {CHAT_SERVICES.map((service) => (
            <button key={service} type="button" disabled={busy} onClick={() => pickService(service)} className="btn border border-line">
              {t.services[service].name}
            </button>
          ))}
          {!thread &&
            t.assistant.samples.map((sample) => (
              <button key={sample} type="button" disabled={busy} onClick={() => router.push(`/assistant?q=${encodeURIComponent(sample)}`)} className="rounded-full border border-dashed border-line px-3.5 py-2 text-sm text-muted hover:border-brand hover:text-brand">
                {sample}
              </button>
            ))}
        </div>
      )}

      {state?.phase === "asking" && step && (
        <StepControls key={`${thread!.id}:${step.id}:${thread!.messages.length}`} state={state} step={step} busy={busy} onAnswer={(value) => void post("answer", { stepId: step.id, value })} />
      )}
      {state?.phase === "confirm" && (
        <Confirm state={state} busy={busy} onConfirm={(expectedPrice) => void post("confirm", { expectedPrice })} onEdit={(stepId) => void post("edit", { stepId })} onCancel={() => void post("cancel")} />
      )}

      <ErrorNote code={error} />
      <div ref={end} />

      <form onSubmit={send} className="sticky bottom-20 flex gap-2 rounded-2xl border border-line bg-surface p-2 shadow-sm lg:bottom-4">
        <input
          className="field min-w-0 flex-1 border-0!"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t.assistant.placeholder}
          aria-label={t.assistant.placeholder}
          maxLength={state?.phase === "asking" ? (step?.maxLength ?? 3000) : 500}
        />
        <button type="submit" disabled={busy || !text.trim()} className="btn bg-brand text-on-brand" aria-label={t.assistant.send}>
          {busy ? <Spinner /> : <SendHorizontal className="size-4" aria-hidden="true" />}
        </button>
      </form>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense>
      <Assistant />
    </Suspense>
  );
}
