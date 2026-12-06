"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Megaphone } from "lucide-react";
import { api } from "@/lib/api";
import { Modal } from "./modal";
import { useMiniApp } from "./mini-app";
import { usePreferences } from "./preferences";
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

/**
 * Majburiy obuna oynasi. API 403 SUBSCRIPTION_REQUIRED qaytarganda, shuningdek Mini App ga
 * kirgan zahoti (hech narsa bosilmasdan) ochiladi.
 */
export function SubscriptionGate() {
  const { t } = usePreferences();
  const { active: miniApp, haptic } = useMiniApp();
  const [state, setState] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const [still, setStill] = useState(false);

  const show = useCallback((next: State) => setState(next.required ? next : null), []);

  useEffect(() => {
    const onRequired = (event: Event) => {
      const detail = (event as CustomEvent<{ needsTelegram: boolean; channels: Channel[] }>).detail;
      setStill(false);
      setState({ required: true, needsTelegram: detail.needsTelegram, channels: detail.channels });
    };
    window.addEventListener("ab:subscription", onRequired);
    return () => window.removeEventListener("ab:subscription", onRequired);
  }, []);

  // Mini App: foydalanuvchi hech narsa bosmasdan oldin tekshiramiz.
  useEffect(() => {
    if (miniApp) api<State>("/subscription").then(show, () => {});
  }, [miniApp, show]);

  const check = async () => {
    setBusy(true);
    setStill(false);
    try {
      const next = await api<State>("/subscription/check", { method: "POST" });
      if (next.required) {
        setStill(true);
        haptic("error");
        setState(next);
      } else {
        haptic("success");
        setState(null);
      }
    } catch {
      setStill(true);
    } finally {
      setBusy(false);
    }
  };

  if (!state) return null;
  return (
    <Modal open title={t.social.subTitle} onClose={() => setState(null)}>
      <div className="space-y-4" data-testid="subscription-modal">
        <span className="grid size-12 place-items-center rounded-2xl bg-brand-soft text-brand">
          <Megaphone className="size-6" aria-hidden="true" />
        </span>
        <p className="font-medium">{state.needsTelegram ? t.social.subTelegram : t.social.subText}</p>
        {!state.needsTelegram && (
          <ul className="space-y-2">
            {state.channels.map((channel) => (
              <li key={channel.id} className="flex items-center justify-between gap-3 rounded-xl border border-line p-3">
                <span className="min-w-0 break-words font-medium">{channel.title}</span>
                {/* Mini App da t.me havolalar openTelegramLink orqali ochiladi (MiniAppProvider) */}
                <a href={channel.url} target="_blank" rel="noreferrer" className="btn shrink-0 bg-brand text-on-brand hover:bg-brand-strong">
                  {t.social.subJoin}
                </a>
              </li>
            ))}
          </ul>
        )}
        {still && <p role="alert" className="rounded-xl bg-accent-soft p-3 text-sm">{t.social.subStill}</p>}
        {state.needsTelegram ? (
          <Link href="/profile" onClick={() => setState(null)} className="btn w-full bg-brand text-on-brand hover:bg-brand-strong">
            {t.social.subLink}
          </Link>
        ) : (
          <button type="button" onClick={() => void check()} disabled={busy} className="btn w-full border border-line">
            {busy && <Spinner />}
            {t.social.subCheck}
          </button>
        )}
      </div>
    </Modal>
  );
}
