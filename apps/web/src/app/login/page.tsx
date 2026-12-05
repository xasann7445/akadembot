"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DEFAULT_SETTINGS, formatSom, LOCALES, type PublicConfigDto } from "@akadembot/shared";
import { Logo } from "@/components/logo";
import { usePreferences } from "@/components/preferences";
import { TelegramButton } from "@/components/telegram-button";
import { LoadError, Loading } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { fill } from "@/lib/i18n";

export default function LoginPage() {
  const router = useRouter();
  const { t, locale, setLocale } = usePreferences();
  const [config, setConfig] = useState<PublicConfigDto | null>(null);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setFailed(false);
    api<PublicConfigDto>("/auth/config").then(setConfig, () => setFailed(true));
  }, []);

  useEffect(() => {
    load();
    setError(new URLSearchParams(window.location.search).get("error"));
  }, [load]);

  const signIn = async (path: string, body?: unknown) => {
    setError(null);
    try {
      await api(path, { method: "POST", body });
      router.replace("/");
    } catch (e) {
      setError(e instanceof ApiError ? e.code : "server_error");
    }
  };

  const none = config && !config.telegramBotUsername && !config.googleEnabled && !config.devLogin;

  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="card w-full max-w-md p-6 text-center sm:p-8">
        <Logo />
        <h1 className="mt-6 text-2xl font-bold tracking-tight">{t.login.title}</h1>
        <p className="mt-2 text-muted">{t.login.subtitle}</p>
        <p className="mx-auto mt-4 inline-block rounded-full bg-accent-soft px-3 py-1 text-sm font-semibold text-accent">
          {fill(t.login.bonus, { amount: formatSom(config?.signupBonus ?? DEFAULT_SETTINGS["signup.bonus"]) })}
        </p>

        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-accent-soft p-3 text-sm">
            {t.errors[error as keyof typeof t.errors] ?? t.errors.server_error}
          </p>
        )}

        <div className="mt-6 space-y-3">
          {failed && <LoadError onRetry={load} />}
          {!config && !failed && <Loading />}
          {config?.telegramBotUsername && (
            <TelegramButton botUsername={config.telegramBotUsername} onAuth={(u) => void signIn("/auth/telegram", u)} />
          )}
          {config?.telegramBotUsername && config.googleEnabled && <p className="text-sm text-muted">{t.login.or}</p>}
          {config?.googleEnabled && (
            <a href="/api/auth/google" className="btn w-full border border-line hover:border-brand">
              {t.login.google}
            </a>
          )}
          {config?.devLogin && (
            <button
              type="button"
              onClick={() => void signIn("/auth/dev")}
              className="btn w-full border border-dashed border-accent text-accent"
            >
              {t.login.dev}
            </button>
          )}
          {none && <p className="text-sm text-muted">{t.login.notConfigured}</p>}
        </div>

        <div className="mt-6 flex justify-center gap-1">
          {LOCALES.map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={l === locale}
              onClick={() => setLocale(l)}
              className={`min-h-9 min-w-11 rounded-lg text-sm font-semibold uppercase ${l === locale ? "bg-surface-2" : "text-muted"}`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
    </main>
  );
}
