"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { useAuth } from "@/components/auth";
import { usePreferences } from "@/components/preferences";
import { EmptyState } from "@/components/ui";

const SECTIONS = [
  ["", "Dashboard"],
  ["users", "Foydalanuvchilar"],
  ["topups", "Toʻlov soʻrovlari"],
  ["jobs", "Ishlar"],
  ["prices", "Narxlar"],
  ["ai", "AI modellari"],
  ["ai-instructions", "AI koʻrsatmalari"],
  ["subscription", "Majburiy obuna"],
  ["log-channel", "Hisobot kanali"],
  ["telegram", "Telegram akkaunt"],
  ["templates", "Shablonlar"],
  ["slide-types", "Slayd turlari"],
  ["promos", "Promokodlar"],
  ["announcements", "Eʼlonlar"],
  ["support", "Yordam xabarlari"],
  ["referral", "Referal"],
  ["usage", "API sarfi"],
  ["audit", "Audit"],
] as const;

/** Haqiqiy himoya serverda: bu yerda faqat interfeys yashiriladi. */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { me } = useAuth();
  const { t } = usePreferences();
  const pathname = usePathname();
  if (!me.isAdmin) return <EmptyState icon={ShieldAlert} text={t.errors.not_found} />;

  return (
    <>
      <nav aria-label="Admin" className="-mx-4 mb-5 flex gap-1 overflow-x-auto px-4 pb-2 lg:mx-0 lg:flex-wrap lg:px-0">
        {SECTIONS.map(([path, label]) => {
          const href = path ? `/admin/${path}` : "/admin";
          const active = pathname === href || (path !== "" && pathname.startsWith(`${href}/`));
          return (
            <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`shrink-0 rounded-full px-3.5 py-2 text-sm font-medium ${active ? "bg-brand text-on-brand" : "bg-surface-2 hover:text-brand"}`}>
              {label}
            </Link>
          );
        })}
      </nav>
      {children}
    </>
  );
}
