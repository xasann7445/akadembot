"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu as MenuIcon, X } from "lucide-react";
import { Logo } from "../logo";
import { usePreferences } from "../preferences";
import { Menu } from "./menu";
import { MAIN_NAV, isActive } from "./nav";

export function TabBar() {
  const pathname = usePathname();
  const { t } = usePreferences();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);
  useEffect(() => setOpen(false), [pathname]);

  const item = "flex min-h-14 flex-col items-center justify-center gap-0.5 text-center text-[11px] font-medium";

  return (
    <>
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[calc(env(safe-area-inset-bottom)+var(--tg-bottom,0px))] lg:hidden">
        <ul className="grid grid-cols-5">
          {MAIN_NAV.map(({ href, key, icon: Icon }) => {
            const active = isActive(pathname, href);
            return (
              <li key={href}>
                <Link href={href} aria-current={active ? "page" : undefined} className={`${item} ${active ? "text-brand" : "text-muted"}`}>
                  <Icon className="size-5" aria-hidden="true" />
                  {t.nav[key]}
                </Link>
              </li>
            );
          })}
          <li>
            <button type="button" onClick={() => setOpen(true)} className={`${item} w-full text-muted`}>
              <MenuIcon className="size-5" aria-hidden="true" />
              {t.nav.more}
            </button>
          </li>
        </ul>
      </nav>
      <dialog
        ref={dialog}
        onClose={() => setOpen(false)}
        onClick={(e) => e.target === e.currentTarget && setOpen(false)}
        className="m-0 ml-auto h-dvh max-h-none w-72 max-w-[85vw] border-l border-line bg-surface text-text backdrop:bg-black/50"
      >
        <div className="flex min-h-full flex-col gap-4 p-4">
          <div className="flex items-center justify-between">
            <Logo />
            <button type="button" onClick={() => setOpen(false)} aria-label={t.nav.close} className="grid size-10 place-items-center">
              <X className="size-5" />
            </button>
          </div>
          <Menu onNavigate={() => setOpen(false)} />
        </div>
      </dialog>
    </>
  );
}
