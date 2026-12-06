"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePreferences } from "@/components/preferences";
import { api, errorCode } from "@/lib/api";

type Poll =
  | { status: "pending"; started: boolean }
  | { status: "done" | "cancelled" | "expired" | "used" }
  | { status: "failed"; error: string };

interface Started {
  token: string;
  url: string;
}

const POLL_MS = 2000;
const isPhone = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

function TelegramLogo() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6 shrink-0" fill="currentColor">
      <path d="M21.94 4.39a1.1 1.1 0 0 0-1.14-.18L2.9 11.1a1.1 1.1 0 0 0 .06 2.06l4.4 1.5 1.7 5.34c.1.33.38.57.72.62.34.05.68-.1.87-.39l2.4-2.9 4.5 3.3c.2.15.45.2.7.15.25-.06.46-.22.58-.45L22.2 5.4a1.1 1.1 0 0 0-.26-1.01ZM9.5 14.1l7.9-5.1-6.3 6.5-.3 2.6-1.3-4Z" />
    </svg>
  );
}

/**
 * Bot orqali kirish: bir martalik havola Telegramda ochiladi, sayt esa tasdiqni kutadi.
 * "link" rejimida kirgan foydalanuvchi Telegramni hisobiga bogʻlaydi.
 */
export function TelegramLogin({
  mode = "login",
  onDone,
  onError,
}: {
  mode?: "login" | "link";
  onDone: () => void;
  onError?: (code: string) => void;
}) {
  const { t } = usePreferences();
  const [started, setStarted] = useState<Started | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [ended, setEnded] = useState<"cancelled" | "expired" | null>(null);
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const done = useRef(onDone);
  done.current = onDone;
  const fail = useRef(onError);
  fail.current = onError;

  const begin = async () => {
    setBusy(true);
    setEnded(null);
    try {
      const next = await api<Started>("/auth/telegram/start", { method: "POST", body: {} });
      setStarted(next);
      setConfirming(false);
      // Telefonda Telegram ilovasi toʻgʻridan-toʻgʻri ochiladi.
      if (isPhone()) window.location.href = next.url;
    } catch (e) {
      fail.current?.(errorCode(e));
    } finally {
      setBusy(false);
    }
  };

  const stop = useCallback((reason: "cancelled" | "expired" | null) => {
    setStarted(null);
    setEnded(reason);
  }, []);

  const token = started?.token;
  useEffect(() => {
    if (!token) return;
    let alive = true;
    const check = async () => {
      try {
        const result = await api<Poll>("/auth/telegram/poll", { method: "POST", body: { token } });
        if (!alive) return;
        if (result.status === "pending") setConfirming(result.started);
        else if (result.status === "done") done.current();
        else if (result.status === "failed") {
          stop(null);
          fail.current?.(result.error);
        } else stop(result.status === "cancelled" ? "cancelled" : "expired");
      } catch {
        // Vaqtincha tarmoq xatosi yoki limit: keyingi tekshiruvda yana urinamiz.
      }
    };
    const timer = setInterval(() => void check(), POLL_MS);
    const onVisible = () => document.visibilityState === "visible" && void check();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [token, stop]);

  const url = started?.url;
  useEffect(() => {
    setQr(null);
    if (!url) return;
    let alive = true;
    void import("qrcode").then(({ default: QR }) =>
      QR.toString(url, { type: "svg", margin: 1, width: 176 }).then((svg) => alive && setQr(svg)),
    );
    return () => {
      alive = false;
    };
  }, [url]);

  const cancel = () => {
    if (started) void api("/auth/telegram/cancel", { method: "POST", body: { token: started.token } }).catch(() => {});
    stop(null);
  };

  if (started) {
    return (
      <div className="space-y-3 rounded-2xl border border-line p-4 text-center" aria-live="polite" data-testid="telegram-waiting">
        <p className="font-semibold">{t.social.tgWaiting}</p>
        {confirming && <p className="text-sm text-muted">{t.social.tgStarted}</p>}
        <a href={started.url} target="_blank" rel="noreferrer" className="btn w-full gap-2 bg-[#229ED9] text-white hover:bg-[#1c8bc0]">
          <TelegramLogo />
          {t.social.tgOpen}
        </a>
        {!isPhone() && (
          <div className="space-y-2">
            <p className="text-sm text-muted">{t.social.tgScan}</p>
            {qr && (
              <div
                role="img"
                aria-label="QR"
                className="mx-auto size-44 overflow-hidden rounded-xl bg-white p-1 [&>svg]:size-full"
                dangerouslySetInnerHTML={{ __html: qr }}
              />
            )}
          </div>
        )}
        <button type="button" onClick={cancel} className="btn w-full border border-line">
          {t.social.tgCancel}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {ended && (
        <p role="alert" className="rounded-xl bg-accent-soft p-3 text-sm">
          {ended === "cancelled" ? t.social.tgCancelled : t.social.tgExpired}
        </p>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={() => void begin()}
        className="btn min-h-14 w-full gap-3 bg-[#229ED9] text-base font-semibold text-white hover:bg-[#1c8bc0] disabled:opacity-60"
      >
        <TelegramLogo />
        {ended ? t.social.tgRetry : mode === "link" ? t.social.tgLink : t.social.tgLogin}
      </button>
    </div>
  );
}
