"use client";

import { useState, type FormEvent } from "react";
import { Send } from "lucide-react";
import type { PublicConfigDto, SupportMessageDto } from "@akadembot/shared";
import { api, errorCode } from "@/lib/api";
import { useLoad } from "@/lib/use-load";
import { usePreferences } from "./preferences";
import { ErrorNote, SkeletonList, Spinner } from "./ui";

/** Yordam xizmati bilan yozishma. Modal va /help sahifasi uchun umumiy. */
export function HelpPanel() {
  const { t } = usePreferences();
  const messages = useLoad<SupportMessageDto[]>("/support");
  const { data: config } = useLoad<PublicConfigDto>("/auth/config");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/support", { method: "POST", body: { text } });
      setText("");
      await messages.reload();
    } catch (e) {
      setError(errorCode(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">{t.social.helpText}</p>
      {!messages.data && !messages.failed && <SkeletonList rows={1} />}
      {messages.data && messages.data.length > 0 && (
        <ol className="max-h-72 space-y-2 overflow-y-auto">
          {messages.data.map((m) => (
            <li key={m.id} className={`w-fit max-w-[85%] whitespace-pre-line break-words rounded-2xl px-3 py-2 text-sm ${m.fromAdmin ? "bg-surface-2" : "ml-auto bg-brand-soft"}`}>
              <span className="block text-xs font-semibold text-muted">{m.fromAdmin ? t.social.support : t.social.you}</span>
              {m.body}
            </li>
          ))}
        </ol>
      )}
      <form onSubmit={(e) => void submit(e)} className="space-y-2">
        <textarea className="field resize-y" rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder={t.social.helpPlaceholder} aria-label={t.social.helpPlaceholder} />
        <ErrorNote code={error} />
        <div className="flex flex-wrap justify-between gap-2">
          {config?.supportUrl ? (
            <a href={config.supportUrl} target="_blank" rel="noreferrer" className="btn border border-line">
              <Send className="size-4" aria-hidden="true" />
              {t.social.telegramWrite}
            </a>
          ) : (
            <span />
          )}
          <button type="submit" disabled={busy || text.trim().length < 2} className="btn bg-brand text-on-brand">
            {busy && <Spinner />}
            {t.social.send}
          </button>
        </div>
      </form>
    </div>
  );
}
