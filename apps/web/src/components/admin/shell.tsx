"use client";

import { createContext, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, Bell, CalendarDays, ChevronDown, CreditCard, LayoutDashboard, LayoutTemplate, Megaphone, Menu as MenuIcon, Moon, PanelLeft, Settings, ShieldAlert, ShieldCheck, Sun, Users, Wrench, X, type LucideIcon } from "lucide-react";
import type { AdminEventsDto, AdminRange, MeDto } from "@akadembot/shared";
import { useAuth } from "@/components/auth";
import { usePreferences } from "@/components/preferences";
import { useLoad } from "@/lib/use-load";
import pkg from "../../../package.json";

/** null: faqat asosiy admin */
type Need = "stats" | "payments" | "templates" | "announcements" | null;
type Page = { href: string; title: string; description: string; need: Need };
type Entry = { label: string; icon: LucideIcon; pages: Page[] };

const page = (path: string, title: string, description: string, need: Need = null): Page => ({ href: path ? `/admin/${path}` : "/admin", title, description, need });

const NAV: Entry[] = [
  { label: "Umumiy koʻrinish", icon: LayoutDashboard, pages: [page("", "Umumiy koʻrinish", "Foydalanuvchilar, tushum va bajarilgan ishlar bir joyda.", "stats")] },
  { label: "Foydalanuvchilar", icon: Users, pages: [page("users", "Foydalanuvchilar", "Ism, username yoki Telegram ID boʻyicha qidiring. Qator bosilsa toʻliq maʼlumot ochiladi.")] },
  { label: "Toʻlovlar", icon: CreditCard, pages: [page("topups", "Toʻlovlar", "Kutilayotgan soʻrovlar, moslanmagan kirimlar va toʻlovlar tarixi.", "payments")] },
  {
    label: "Shablonlar",
    icon: LayoutTemplate,
    pages: [page("templates", "Shablonlar", "Taqdimot shablonlarini yuklash va sozlash.", "templates"), page("slide-types", "Slayd turlari", "Taqdimotda ishlatiladigan slayd turlari.")],
  },
  { label: "Eʼlonlar", icon: Megaphone, pages: [page("announcements", "Eʼlonlar", "Foydalanuvchilarga umumiy xabarlar.", "announcements")] },
  { label: "Adminlar", icon: ShieldCheck, pages: [page("admins", "Adminlar", "Kichik admin qoʻshish va ruxsatlarini boshqarish.")] },
  {
    label: "Sozlamalar",
    icon: Settings,
    pages: [
      page("card", "Toʻlov kartasi", "Foydalanuvchilar pul oʻtkazadigan karta."),
      page("subscription", "Majburiy obuna", "Botdan foydalanish uchun talab qilinadigan kanallar."),
      page("telegram", "Telegram akkaunt", "Toʻlov xabarlarini oʻqiydigan Telegram akkaunt."),
      page("prices", "Narxlar", "Xizmat narxlari va bonuslar."),
      page("referral", "Referal sozlamalari", "Taklif uchun beriladigan bonuslar."),
      page("promos", "Promokodlar", "Bonus va foizli promokodlar."),
      page("log-channel", "Hisobot kanali", "Bajarilgan ishlar hisoboti yuboriladigan kanal."),
      page("ai", "AI modellari", "Har bir xizmat qaysi model bilan ishlashi."),
      page("ai-instructions", "AI koʻrsatmalari", "Modelga beriladigan qoʻshimcha koʻrsatmalar."),
    ],
  },
  {
    label: "Xizmat",
    icon: Wrench,
    pages: [page("jobs", "Ishlar", "Foydalanuvchilar buyurtma qilgan ishlar."), page("support", "Yordam xabarlari", "Foydalanuvchilardan kelgan savollar."), page("usage", "API sarfi", "AI xizmatlari xarajati.")],
  },
  { label: "Faoliyat jurnali", icon: Activity, pages: [page("audit", "Faoliyat jurnali", "Kim, qachon, nima qilgani.")] },
];

const allowed = (me: MeDto, p: Page) => Boolean(me.admin && (me.admin.role === "owner" || (p.need && me.admin.permissions.includes(p.need))));

const RANGES: [AdminRange, string][] = [["today", "Bugun"], ["7d", "Oxirgi 7 kun"], ["30d", "Oxirgi 30 kun"], ["90d", "Oxirgi 3 oy"]];
const RangeContext = createContext<{ range: AdminRange; setRange: (r: AdminRange) => void }>({ range: "30d", setRange: () => {} });
export const useRange = () => useContext(RangeContext);

export function RangePicker({ icon = true, testId }: { icon?: boolean; testId: string }) {
  const { range, setRange } = useRange();
  return (
    <label className="relative inline-flex min-h-11 items-center rounded-full border border-line bg-surface text-sm font-medium">
      {icon && <CalendarDays className="pointer-events-none absolute left-4 size-4 text-muted" aria-hidden="true" />}
      <select aria-label="Davr" data-testid={testId} value={range} onChange={(e) => setRange(e.target.value as AdminRange)} className={`min-h-11 cursor-pointer appearance-none rounded-full bg-transparent pr-10 ${icon ? "pl-11" : "pl-4"}`}>
        {RANGES.map(([value, label]) => (
          <option key={value} value={value} className="bg-surface text-text">
            {label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3.5 size-4 text-muted" aria-hidden="true" />
    </label>
  );
}

const THEME_KEY = "ab.admin.theme";
function useAdminTheme() {
  const { overrideTheme } = usePreferences();
  const [theme, setTheme] = useState<"light" | "dark">("light");
  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(THEME_KEY);
    } catch {
      // localStorage yopiq: yorugʻ mavzu
    }
    const initial = saved === "dark" ? "dark" : "light";
    setTheme(initial);
    overrideTheme(initial);
    return () => overrideTheme(null);
  }, [overrideTheme]);
  const choose = (next: "light" | "dark") => {
    setTheme(next);
    overrideTheme(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // saqlanmasa, tanlov shu seansda qoladi
    }
  };
  return [theme, choose] as const;
}

type ThemeState = ReturnType<typeof useAdminTheme>;

function Sidebar({ me, pathname, themeState, onNavigate }: { me: MeDto; pathname: string; themeState: ThemeState; onNavigate: () => void }) {
  const [theme, choose] = themeState;
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const isActive = (p: Page) => pathname === p.href || (p.href !== "/admin" && pathname.startsWith(`${p.href}/`));
  const item = "flex min-h-11 w-full items-center gap-3 rounded-2xl px-3.5 text-[17px] transition-colors";
  const tone = (active: boolean) => (active ? "bg-brand-soft font-medium text-brand-strong" : "hover:bg-surface-2");

  return (
    <div className="flex h-full flex-col p-4 pt-[calc(1rem+var(--tg-top,0px))]">
      <Link href="/admin" onClick={onNavigate} className="mb-6 flex items-center gap-3 px-1">
        <span className="grid size-10 place-items-center rounded-xl bg-brand text-lg font-bold text-on-brand" aria-hidden="true">
          A
        </span>
        <span className="text-lg font-semibold">AkademBot Admin</span>
      </Link>
      <nav aria-label="Admin" className="min-h-0 flex-1 space-y-1 overflow-y-auto">
        {NAV.map((entry) => {
          const pages = entry.pages.filter((p) => allowed(me, p));
          if (!pages.length) return null;
          const Icon = entry.icon;
          if (entry.pages.length === 1) {
            const p = pages[0]!;
            return (
              <Link key={entry.label} href={p.href} onClick={onNavigate} aria-current={isActive(p) ? "page" : undefined} className={`${item} ${tone(isActive(p))}`}>
                <Icon className="size-5 shrink-0" aria-hidden="true" />
                {entry.label}
              </Link>
            );
          }
          const open = toggled[entry.label] ?? pages.some(isActive);
          return (
            <div key={entry.label}>
              <button type="button" aria-expanded={open} onClick={() => setToggled({ ...toggled, [entry.label]: !open })} className={`${item} ${tone(false)}`}>
                <Icon className="size-5 shrink-0" aria-hidden="true" />
                <span className="flex-1 text-left">{entry.label}</span>
                <ChevronDown className={`size-4 text-muted transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
              </button>
              {open && (
                <ul className="admin-rise ml-6 mt-1 space-y-0.5 border-l border-line pl-3">
                  {pages.map((p) => (
                    <li key={p.href}>
                      <Link href={p.href} onClick={onNavigate} aria-current={isActive(p) ? "page" : undefined} className={`flex min-h-11 items-center rounded-xl px-3 text-[15px] transition-colors ${tone(isActive(p))}`}>
                        {p.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </nav>
      <div className="mt-4 flex items-center justify-between pb-[var(--tg-bottom,0px)]">
        <div className="flex rounded-full border border-line bg-surface p-1">
          {([["light", Sun, "Yorugʻ mavzu"], ["dark", Moon, "Tungi mavzu"]] as const).map(([value, Icon, label]) => (
            <button key={value} type="button" aria-label={label} aria-pressed={theme === value} data-testid={`admin-theme-${value}`} onClick={() => choose(value)} className={`grid size-11 place-items-center rounded-full transition-colors ${theme === value ? "bg-brand-soft text-brand-strong" : "text-muted"}`}>
              <Icon className="size-[18px]" aria-hidden="true" />
            </button>
          ))}
        </div>
        <span className="text-xs text-muted">v{pkg.version}</span>
      </div>
    </div>
  );
}

function Forbidden({ home }: { home: Page | undefined }) {
  return (
    <div className="grid place-items-center py-20 text-center" data-testid="admin-forbidden">
      <div>
        <span className="mx-auto grid size-16 place-items-center rounded-3xl bg-brand-soft text-brand-strong">
          <ShieldAlert className="size-8" aria-hidden="true" />
        </span>
        <p className="mt-6 text-5xl font-semibold tabular-nums">403</p>
        <h1 className="mt-2 text-xl font-semibold">Ruxsat yoʻq</h1>
        <p className="mx-auto mt-2 max-w-sm text-muted">Bu sahifani ochish uchun sizda admin ruxsati yoʻq.</p>
        <Link href={home?.href ?? "/"} className="btn mt-6 bg-brand text-on-brand">
          {home ? home.title : "Ilovaga qaytish"}
        </Link>
      </div>
    </div>
  );
}

/** Admin panel qobigʻi. Haqiqiy himoya serverda (adminGuard): bu yerda faqat interfeys yashiriladi. */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const { me } = useAuth();
  const pathname = usePathname();
  const themeState = useAdminTheme();
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [range, setRange] = useState<AdminRange>("30d");
  const events = useLoad<AdminEventsDto>(me.admin ? "/admin/events" : null);
  const { reload } = events;
  useEffect(() => {
    void reload();
    const timer = setInterval(() => void reload(), 30_000);
    return () => clearInterval(timer);
  }, [pathname, reload]);
  useEffect(() => setDrawer(false), [pathname]);

  const pages = NAV.flatMap((e) => e.pages);
  const current = [...pages].sort((a, b) => b.href.length - a.href.length).find((p) => pathname === p.href || (p.href !== "/admin" && pathname.startsWith(`${p.href}/`)));
  const home = pages.find((p) => allowed(me, p));
  const ok = current ? allowed(me, current) : me.admin?.role === "owner";
  const attention = (events.data?.pending ?? 0) + (events.data?.unmatched ?? 0);
  const iconButton = "relative grid size-11 shrink-0 place-items-center rounded-xl transition-colors hover:bg-surface-2";

  if (!me.admin)
    return (
      <div className="admin-ui min-h-dvh px-4">
        <Forbidden home={undefined} />
      </div>
    );

  const sidebar = <Sidebar me={me} pathname={pathname} themeState={themeState} onNavigate={() => setDrawer(false)} />;
  return (
    <RangeContext.Provider value={{ range, setRange }}>
      <div className="admin-ui min-h-dvh">
        {!collapsed && <aside className="fixed inset-y-0 left-0 hidden w-72 border-r border-line bg-[var(--sidebar)] lg:block">{sidebar}</aside>}
        {drawer && (
          <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menyu">
            <button type="button" aria-label="Yopish" className="absolute inset-0 bg-black/40" onClick={() => setDrawer(false)} />
            <aside className="admin-rise absolute inset-y-0 left-0 w-[min(20rem,85vw)] bg-[var(--sidebar)]" data-testid="admin-drawer">
              <button type="button" aria-label="Menyuni yopish" className={`${iconButton} !absolute right-2 top-[calc(1rem+var(--tg-top,0px))]`} onClick={() => setDrawer(false)}>
                <X className="size-5" aria-hidden="true" />
              </button>
              {sidebar}
            </aside>
          </div>
        )}
        <div className={collapsed ? "" : "lg:pl-72"}>
          <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-line bg-[var(--bg)] px-3 pb-2 pt-[calc(0.5rem+var(--tg-top,0px))] lg:px-6">
            <button type="button" className={`${iconButton} lg:!hidden`} aria-label="Menyu" data-testid="admin-menu" onClick={() => setDrawer(true)}>
              <MenuIcon className="size-5" aria-hidden="true" />
            </button>
            <button type="button" className={`${iconButton} !hidden lg:!grid`} aria-label="Yon panel" aria-pressed={!collapsed} onClick={() => setCollapsed(!collapsed)}>
              <PanelLeft className="size-5" aria-hidden="true" />
            </button>
            <p className="min-w-0 flex-1 truncate text-sm text-muted">
              <span className="max-sm:hidden">AkademBot Admin / </span>
              <span className="font-semibold text-text">{current?.title ?? "Admin"}</span>
            </p>
            {(me.admin.role === "owner" || me.admin.permissions.includes("payments")) && (
              <Link href="/admin/topups" className={iconButton} aria-label={attention ? `Yangi toʻlovlar: ${attention}` : "Bildirishnomalar"} data-testid="admin-bell">
                <Bell className="size-5" aria-hidden="true" />
                {attention > 0 && <span className="absolute right-2.5 top-2.5 size-2.5 rounded-full bg-red-500 ring-2 ring-[var(--bg)]" data-testid="admin-bell-dot" />}
              </Link>
            )}
            {me.admin.role === "owner" && (
              <Link href="/admin/card" className={iconButton} aria-label="Sozlamalar">
                <Settings className="size-5" aria-hidden="true" />
              </Link>
            )}
            <Link href="/" className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-soft font-semibold text-brand-strong" aria-label="Ilovaga qaytish" title={me.name}>
              {me.name.trim().charAt(0).toUpperCase() || "A"}
            </Link>
          </header>
          <main className="mx-auto max-w-6xl px-4 pb-[calc(3rem+var(--tg-bottom,0px))] pt-6 lg:px-8 lg:pt-10">
            {ok && current ? (
              <>
                <div className="mb-7 flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 max-w-2xl">
                    <h1 className="text-3xl font-semibold tracking-tight sm:text-[2.75rem] sm:leading-tight">{current.title}</h1>
                    <p className="mt-2 text-[15px] text-muted">
                      <span className="mr-3 inline-flex items-center gap-2 align-baseline">
                        <span className="size-2 rounded-full bg-[var(--up)]" aria-hidden="true" />
                        Live
                      </span>
                      {current.description}
                    </p>
                  </div>
                  {current.href === "/admin" && <RangePicker testId="admin-range" />}
                </div>
                <div key={pathname} className="admin-rise">
                  {children}
                </div>
              </>
            ) : (
              <Forbidden home={home} />
            )}
          </main>
        </div>
      </div>
    </RangeContext.Provider>
  );
}
