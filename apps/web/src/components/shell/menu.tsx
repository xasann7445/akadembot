"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, ShieldCheck, Wallet } from "lucide-react";
import { formatSom } from "@akadembot/shared";
import { useAuth } from "../auth";
import { useMiniApp } from "../mini-app";
import { HelpPanel } from "../help";
import { Modal } from "../modal";
import { usePreferences } from "../preferences";
import { CATEGORY_NAV, SIDEBAR_NAV, PROFILE_NAV, UTILITY_NAV, isActive, type NavItem } from "./nav";

/** Yon panel va mobil "Yana" oynasi uchun umumiy menyu. */
export function Menu({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { me, logout } = useAuth();
  const { t } = usePreferences();
  const [help, setHelp] = useState(false);
  const miniApp = useMiniApp().active;

  const link = ({ href, key, icon: Icon }: NavItem) => {
    const active = isActive(pathname, href);
    // Yordam sahifaga oʻtmasdan oyna boʻlib ochiladi.
    if (key === "help") {
      return (
        <li key={href}>
          <button type="button" onClick={() => setHelp(true)} className="flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted hover:bg-surface-2 hover:text-text">
            <Icon className="size-[18px]" aria-hidden="true" />
            {t.nav[key]}
          </button>
        </li>
      );
    }
    return (
      <li key={href}>
        <Link
          href={href}
          onClick={onNavigate}
          aria-current={active ? "page" : undefined}
          className={`flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium ${
            active ? "bg-brand-soft text-brand-strong" : "text-muted hover:bg-surface-2 hover:text-text"
          }`}
        >
          <Icon className="size-[18px]" aria-hidden="true" />
          {t.nav[key]}
          {key === "notifications" && me.unreadNotifications > 0 && (
            <span className="ml-auto rounded-full bg-brand px-1.5 text-xs text-on-brand">
              {me.unreadNotifications}
            </span>
          )}
        </Link>
      </li>
    );
  };

  return (
    <nav className="flex flex-1 flex-col gap-3">
      <ul className="space-y-1">{SIDEBAR_NAV.map(link)}</ul>
      <ul className="space-y-1 border-t border-line pt-3">{CATEGORY_NAV.map(link)}</ul>
      <ul className="space-y-1 border-t border-line pt-3">
        {PROFILE_NAV.map(link)}
        {me.isAdmin && (
          <li>
            <Link href="/admin" onClick={onNavigate} className="flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted hover:bg-surface-2 hover:text-text">
              <ShieldCheck className="size-[18px]" aria-hidden="true" />
              Admin
            </Link>
          </li>
        )}
      </ul>
      <div className="mt-auto space-y-1 border-t border-line pt-3">
        <Link href="/balance" onClick={onNavigate} className="mb-2 flex items-center gap-3 rounded-xl bg-surface-2 p-3">
          <Wallet className="size-5 text-brand" aria-hidden="true" />
          <span>
            <span className="block text-xs text-muted">{t.nav.balance}</span>
            <span className="font-bold">
              {formatSom(me.realBalance + me.bonusBalance)} {t.common.som}
            </span>
          </span>
        </Link>
        <ul className="space-y-1">{UTILITY_NAV.map(link)}</ul>
        {!miniApp && (
          <button
            type="button"
            onClick={() => void logout()}
            className="flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted hover:bg-surface-2 hover:text-text"
          >
            <LogOut className="size-[18px]" aria-hidden="true" />
            {t.nav.logout}
          </button>
        )}
      </div>
      <Modal open={help} title={t.social.help} onClose={() => setHelp(false)}>
        {help && <HelpPanel />}
      </Modal>
    </nav>
  );
}
