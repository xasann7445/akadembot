"use client";

import { useEffect, useState } from "react";
import { LOCALES, THEMES, type Locale, type PublicConfigDto } from "@akadembot/shared";
import { useAuth } from "@/components/auth";
import { usePreferences } from "@/components/preferences";
import Link from "next/link";
import { Bell, ChevronRight, CircleHelp, Sparkles, Users } from "lucide-react";
import { HelpPanel } from "@/components/help";
import { Modal } from "@/components/modal";
import { Avatar } from "@/components/shell/avatar";
import { useMiniApp } from "@/components/mini-app";
import { TelegramLogin } from "@/components/telegram-login";
import { PageTitle } from "@/components/ui";
import { api } from "@/lib/api";

const LANGUAGE_NAMES: Record<Locale, string> = { uz: "Oʻzbekcha", ru: "Русский", en: "English" };

export default function ProfilePage() {
  const { me, logout, saveLocale, saveTheme } = useAuth();
  const miniApp = useMiniApp().active;
  const { t, locale, theme } = usePreferences();
  const [config, setConfig] = useState<PublicConfigDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [help, setHelp] = useState(false);
  const [saved, setSaved] = useState(false);
  const flashSaved = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  useEffect(() => {
    api<PublicConfigDto>("/auth/config").then(setConfig, () => {});
    setError(new URLSearchParams(window.location.search).get("error"));
    // Eski "/profile#referral" havolalari yangi sahifaga yoʻnaltiriladi.
    if (window.location.hash === "#referral") window.location.replace("/referal");
  }, []);

  const choice = (active: boolean) =>
    `btn border ${active ? "border-brand bg-brand-soft text-brand-strong" : "border-line"}`;

  return (
    <div className="max-w-2xl space-y-4">
      <PageTitle>{t.nav.profile}</PageTitle>

      <p role="status" aria-live="polite" className={`text-base font-semibold text-brand-strong ${saved ? "" : "sr-only"}`}>
        {saved ? t.ux.saved : ""}
      </p>
      <div className="card flex items-center gap-4 p-5">
        <Avatar name={me.name} url={me.avatarUrl} className="size-14" />
        <p className="min-w-0 break-words text-lg font-bold">{me.name}</p>
      </div>

      <nav aria-label={t.ux.moreText} className="card divide-y divide-line">
        {[
          { href: "/referal", label: t.nav.referral, icon: Users },
          { href: "/assistant", label: t.ux.aiName, icon: Sparkles },
          { href: "/notifications", label: t.nav.notifications, icon: Bell, badge: me.unreadNotifications },
        ].map(({ href, label, icon: Icon, badge }) => (
          <Link key={href} href={href} className="flex min-h-14 items-center gap-3 px-4 text-base font-medium hover:bg-surface-2">
            <Icon className="size-5 text-brand" aria-hidden="true" />
            <span className="flex-1">{label}</span>
            {badge ? <span className="rounded-full bg-brand px-2 text-sm text-on-brand">{badge}</span> : null}
            <ChevronRight className="size-5 text-muted" aria-hidden="true" />
          </Link>
        ))}
        <button type="button" onClick={() => setHelp(true)} className="flex min-h-14 w-full items-center gap-3 px-4 text-left text-base font-medium hover:bg-surface-2">
          <CircleHelp className="size-5 text-brand" aria-hidden="true" />
          <span className="flex-1">{t.nav.help}</span>
          <ChevronRight className="size-5 text-muted" aria-hidden="true" />
        </button>
      </nav>
      <Modal open={help} title={t.social.help} onClose={() => setHelp(false)}>
        {help && <HelpPanel />}
      </Modal>

      <section className="card p-5">
        <h2 className="mb-3 font-semibold">{t.profile.language}</h2>
        <div className="flex flex-wrap gap-2">
          {LOCALES.map((l) => (
            <button key={l} type="button" aria-pressed={l === locale} onClick={() => { saveLocale(l); flashSaved(); }} className={choice(l === locale)}>
              {LANGUAGE_NAMES[l]}
            </button>
          ))}
        </div>
      </section>

      <section className="card p-5">
        <h2 className="mb-3 font-semibold">{t.profile.theme}</h2>
        <div className="flex flex-wrap gap-2">
          {THEMES.map((value) => (
            <button key={value} type="button" aria-pressed={value === theme} onClick={() => { saveTheme(value); flashSaved(); }} className={choice(value === theme)}>
              {t.profile[value]}
            </button>
          ))}
        </div>
      </section>

      <section className="card space-y-4 p-5">
        <h2 className="font-semibold">{t.profile.accounts}</h2>
        {error && (
          <p role="alert" className="rounded-xl bg-accent-soft p-3 text-sm">
            {t.errors[error as keyof typeof t.errors] ?? t.errors.server_error}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="font-medium">Telegram</span>
          {me.linked.telegram ? (
            <span className="text-sm text-brand">{t.profile.linked}</span>
          ) : config?.telegramBotUsername ? (
            <div className="w-full sm:w-72"><TelegramLogin mode="link" onDone={() => window.location.assign("/profile")} onError={setError} /></div>
          ) : (
            <span className="text-sm text-muted">{t.profile.notConfigured}</span>
          )}
        </div>
        {!miniApp && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="font-medium">Google</span>
          {me.linked.google ? (
            <span className="text-sm text-brand">{t.profile.linked}</span>
          ) : config?.googleEnabled ? (
            <a href="/api/auth/google" className="btn border border-line">{t.profile.link}</a>
          ) : (
            <span className="text-sm text-muted">{t.profile.notConfigured}</span>
          )}
        </div>
        )}
      </section>


      {!miniApp && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <button type="button" onClick={() => void logout()} className="btn border border-line">
            {t.profile.logout}
          </button>
          <button type="button" onClick={() => void logout(true)} className="btn border border-line text-accent">
            {t.profile.logoutAll}
          </button>
        </div>
      )}
    </div>
  );
}
