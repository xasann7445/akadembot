"use client";

import { useState } from "react";
import Link from "next/link";
import { Send } from "lucide-react";
import type { PublicConfigDto } from "@akadembot/shared";
import { api, errorCode } from "@/lib/api";
import { useLoad } from "@/lib/use-load";
import { useAuth } from "../auth";
import { useMiniApp } from "../mini-app";
import { usePreferences } from "../preferences";
import { ErrorNote, Spinner } from "../ui";

/** Bot sozlangan boʻlsagina koʻrinadi. */
export function TelegramSend({ jobId }: { jobId: string }) {
  const { me } = useAuth();
  const { t } = usePreferences();
  const { active: miniApp, haptic } = useMiniApp();
  const { data: config } = useLoad<PublicConfigDto>("/auth/config");
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<"sent" | "start" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const bot = config?.telegramBotUsername;
  if (!bot) return null;

  const send = async () => {
    setBusy(true);
    setState(null);
    setError(null);
    try {
      await api(`/jobs/${jobId}/telegram`, { method: "POST" });
      setState("sent");
      haptic("success");
    } catch (e) {
      if (errorCode(e) === "telegram_not_started") setState("start");
      else {
        setError(errorCode(e));
        haptic("error");
      }
    } finally {
      setBusy(false);
    }
  };

  if (!me.linked.telegram) {
    return (
      <Link href="/profile" className="self-center text-sm text-muted underline">
        {t.tasks.telegramLink}
      </Link>
    );
  }
  return (
    <>
      <button
        type="button"
        onClick={() => void send()}
        disabled={busy}
        data-testid="telegram-send"
        className={miniApp ? "btn bg-brand text-on-brand hover:bg-brand-strong" : "btn border border-line"}
      >
        {busy ? <Spinner /> : <Send className="size-4" aria-hidden="true" />}
        {miniApp ? t.tasks.telegramApp : t.tasks.telegram}
      </button>
      <div className="w-full">
        <ErrorNote code={error} />
        {state === "sent" && <p role="status" className="text-sm font-medium text-brand-strong">{t.tasks.telegramSent}</p>}
        {state === "start" && (
          <p role="alert" className="rounded-xl bg-accent-soft p-3 text-sm">
            {t.tasks.telegramStart}{" "}
            <a href={`https://t.me/${bot}?start=site`} target="_blank" rel="noreferrer" className="font-semibold underline">
              {t.tasks.openBot}
            </a>
          </p>
        )}
      </div>
    </>
  );
}
