"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, Megaphone, Send } from "lucide-react";
import { api } from "@/lib/api";
import { Logo } from "./logo";
import { useMiniApp } from "./mini-app";
import { usePreferences } from "./preferences";
import { TelegramLogin } from "./telegram-login";
import { Spinner } from "./ui";

interface Channel {
  id: string;
  title: string;
  url: string;
}
interface State {
  required: boolean;
  needsTelegram: boolean;
  channels: Channel[];
}

/** Kanaldan chiqib ketganini ilova ochiq turganda ham sezish uchun. */
const POLL_MS = 45_000;

/**
 * Majburiy obuna. API 403 NOT_SUBSCRIBED qaytarsa (yoki davriy/fokusdagi tekshiruv shuni aytsa),
 * ilova oʻrniga butun ekranli, yopilmaydigan "Obuna boʻling" ekrani chiqadi.
 * Obuna tasdiqlangach ilova qayta yuklanadi.
 */
export function SubscriptionGate({ children }: { children: React.ReactNode }) {
  const [blocked, setBlocked] = useState<State | null>(null);
  const reloading = useRef(false);
  const isBlocked = blocked !== null;

  const reload = useCallback(() => {
    if (reloading.current) return;
    reloading.current = true;
    window.location.reload();
  }, []);

  useEffect(() => {
    const onRequired = (event: Event) => {
      const detail = (event as CustomEvent<{ needsTelegram: boolean; channels: Channel[] }>).detail;
      setBlocked({ required: true, needsTelegram: detail.needsTelegram, channels: detail.channels });
    };
    window.addEventListener("ab:subscription", onRequired);
    return () => window.removeEventListener("ab:subscription", onRequired);
  }, []);

  useEffect(() => {
    const look = () => {
      if (document.visibilityState !== "visible") return;
      api<State>("/subscription").then(
        (next) => {
          if (next.required) setBlocked(next);
          else if (isBlocked) reload();
        },
        // Tarmoq xatosi yoki sessiya yoʻq: holat oʻzgarmaydi.
        () => {},
      );
    };
    const timer = setInterval(look, POLL_MS);
    window.addEventListener("focus", look);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", look);
      document.removeEventListener("visibilitychange", look);
    };
  }, [isBlocked, reload]);

  if (!blocked) return children;
  return <BlockScreen state={blocked} onChange={setBlocked} onPassed={reload} />;
}

function BlockScreen({ state, onChange, onPassed }: { state: State; onChange: (s: State) => void; onPassed: () => void }) {
  const { t } = usePreferences();
  const { active: miniApp, haptic } = useMiniApp();
  const [busy, setBusy] = useState(false);
  const [still, setStill] = useState(false);

  const check = async () => {
    setBusy(true);
    setStill(false);
    try {
      const next = await api<State>("/subscription/check", { method: "POST" });
      if (next.required) {
        setStill(true);
        haptic("error");
        onChange(next);
        setBusy(false);
      } else {
        haptic("success");
        onPassed();
      }
    } catch {
      setStill(true);
      setBusy(false);
    }
  };

  const logout = () => void api("/auth/logout", { method: "POST" }).finally(() => window.location.assign("/login"));

  return (
    <main
      data-testid="subscription-screen"
      className="fixed inset-0 z-50 overflow-y-auto bg-[radial-gradient(120%_60%_at_50%_0%,var(--brand-soft),transparent)] px-4 pb-[calc(2rem+var(--tg-bottom,0px))] pt-[calc(2rem+var(--tg-top,0px))]"
    >
      <div className="flex min-h-full flex-col items-center justify-center gap-6">
        <Logo />
        <section aria-labelledby="subscription-title" className="card animate-pop w-full max-w-md space-y-5 p-6 text-center sm:p-8">
          <span className="mx-auto grid size-16 place-items-center rounded-3xl bg-brand-soft text-brand">
            <Megaphone className="size-8" aria-hidden="true" />
          </span>
          <div className="space-y-2">
            <h1 id="subscription-title" className="text-2xl font-bold tracking-tight">{t.social.subTitle}</h1>
            <p className="text-muted">{state.needsTelegram ? t.social.subTelegram : t.social.subText}</p>
          </div>
          {state.needsTelegram ? (
            <TelegramLogin mode="link" onDone={onPassed} />
          ) : (
            <>
              <ul className="space-y-2 text-left">
                {state.channels.map((channel) => (
                  <li key={channel.id} className="space-y-3 rounded-2xl border border-line p-3">
                    <p className="flex items-center gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#229ED9] text-white">
                        <Send className="size-5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 break-words font-semibold">{channel.title}</span>
                    </p>
                    {/* Mini App da t.me havolalar openTelegramLink orqali ochiladi (MiniAppProvider) */}
                    <a href={channel.url} target="_blank" rel="noreferrer" className="btn w-full gap-2 bg-brand text-on-brand hover:bg-brand-strong">
                      {t.social.subJoin}
                      <ExternalLink className="size-4" aria-hidden="true" />
                    </a>
                  </li>
                ))}
              </ul>
              {still && <p role="alert" className="rounded-xl bg-accent-soft p-3 text-sm">{t.social.subStill}</p>}
              <button type="button" onClick={() => void check()} disabled={busy} className="btn min-h-12 w-full border border-line hover:border-brand">
                {busy && <Spinner />}
                {t.social.subCheck}
              </button>
            </>
          )}
        </section>
        {!miniApp && (
          <button type="button" onClick={logout} className="btn text-sm text-muted">
            {t.social.subLogout}
          </button>
        )}
      </div>
    </main>
  );
}
