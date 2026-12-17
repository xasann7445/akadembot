"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { usePreferences } from "../preferences";
import { TAB_NAV, isActive } from "./nav";

/** Mobil ostki menyu: 5 ta band, "Yaratish" markazda katta tugma. */
export function TabBar() {
  const pathname = usePathname();
  const { t } = usePreferences();
  const item = "flex min-h-16 flex-col items-center justify-center gap-0.5 text-center text-xs font-medium";

  return (
    <nav
      aria-label={t.ux.mainMenu}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[calc(env(safe-area-inset-bottom)+var(--tg-bottom,0px))] lg:hidden"
    >
      <ul className="grid grid-cols-5">
        {TAB_NAV.map(({ href, key, icon: Icon }) => {
          const active = isActive(pathname, href);
          if (key === "create") {
            return (
              <li key={href} className="relative">
                <Link href={href} aria-current={active ? "page" : undefined} className={`${item} text-brand-strong`}>
                  <span className="-mt-6 grid size-14 place-items-center rounded-full bg-brand text-on-brand shadow-lg ring-4 ring-surface">
                    <Plus className="size-7" aria-hidden="true" />
                  </span>
                  {t.nav[key]}
                </Link>
              </li>
            );
          }
          return (
            <li key={href}>
              <Link href={href} aria-current={active ? "page" : undefined} className={`${item} ${active ? "text-brand" : "text-muted"}`}>
                <Icon className="size-6" aria-hidden="true" />
                {t.nav[key]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
