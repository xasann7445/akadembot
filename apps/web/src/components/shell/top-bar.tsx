"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, Moon, Search, Sun, Wallet } from "lucide-react";
import { formatSom } from "@akadembot/shared";
import { useAuth } from "../auth";
import { Logo } from "../logo";
import { useMiniApp } from "../mini-app";
import { usePreferences } from "../preferences";
import { Avatar } from "./avatar";

export function TopBar() {
  const router = useRouter();
  const { me, saveTheme } = useAuth();
  const { t, isDark } = usePreferences();
  const miniApp = useMiniApp().active;
  const iconButton = "grid size-10 shrink-0 place-items-center rounded-xl hover:bg-surface-2";

  const search = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const q = String(new FormData(event.currentTarget).get("q") ?? "").trim();
    if (q) router.push(`/assistant?q=${encodeURIComponent(q)}`);
  };

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-bg/90 pt-[var(--tg-top,0px)] backdrop-blur">
      <div className="flex flex-wrap items-center gap-1.5 px-4 py-2.5 sm:gap-2 lg:flex-nowrap lg:px-8">
        {/* Mini App da Telegramning oʻz sarlavhasi bor: belgi kerak emas */}
        {miniApp ? <span className="mr-auto" /> : (
          <Link href="/" className="mr-auto lg:hidden" aria-label="AkademBot">
            <Logo compact />
          </Link>
        )}
        <form onSubmit={search} role="search" className="order-last w-full lg:order-none lg:mr-auto lg:max-w-md">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted" aria-hidden="true" />
            <input
              name="q"
              type="search"
              maxLength={300}
              placeholder={t.top.search}
              aria-label={t.top.search}
              className="h-10 w-full rounded-xl border border-line bg-surface pl-9 pr-3 text-sm"
            />
          </div>
        </form>
        <Link
          href="/balance"
          className="flex h-10 items-center gap-2 whitespace-nowrap rounded-xl bg-brand-soft px-3 text-sm font-semibold text-brand-strong"
        >
          <Wallet className="size-4" aria-hidden="true" />
          {formatSom(me.realBalance + me.bonusBalance)}
          <span className="hidden sm:inline">{t.common.som}</span>
        </Link>
        <button
          type="button"
          onClick={() => saveTheme(isDark ? "light" : "dark")}
          className={iconButton}
          aria-label={t.top.theme}
          aria-pressed={isDark}
        >
          {isDark ? <Sun className="size-5" /> : <Moon className="size-5" />}
        </button>
        <Link href="/notifications" className={`${iconButton} relative`} aria-label={t.nav.notifications}>
          <Bell className="size-5" />
          {me.unreadNotifications > 0 && <span className="absolute right-2 top-2 size-2 rounded-full bg-accent" />}
        </Link>
        <Link href="/profile" aria-label={t.nav.profile}>
          <Avatar name={me.name} url={me.avatarUrl} />
        </Link>
      </div>
    </header>
  );
}
