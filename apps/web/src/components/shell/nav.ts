import {
  Bell,
  CircleHelp,
  FileText,
  Home,
  ListChecks,
  ListTodo,
  PlusCircle,
  Presentation,
  Sparkles,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";
import type { Dictionary } from "@/lib/i18n";

export type NavKey = keyof Dictionary["nav"];

export interface NavItem {
  href: string;
  key: NavKey;
  icon: typeof Home;
}

export const MAIN_NAV: NavItem[] = [
  { href: "/", key: "home", icon: Home },
  { href: "/assistant", key: "assistant", icon: Sparkles },
  { href: "/tasks", key: "tasks", icon: ListTodo },
  { href: "/balance", key: "balance", icon: Wallet },
];
/** Mobil ostki menyuda 5 ta joy band; "Referal" yon panelda va mobil "Yana" oynasida, Balans tagida. */
export const REFERRAL_NAV: NavItem = { href: "/referal", key: "referral", icon: Users };
export const SIDEBAR_NAV: NavItem[] = [...MAIN_NAV, REFERRAL_NAV];
/** Mobil ostki menyu: Asosiy, Fayllarim, Yaratish (markazda), Balans, Profil. */
export const TAB_NAV: NavItem[] = [
  { href: "/", key: "home", icon: Home },
  { href: "/tasks", key: "tasks", icon: ListTodo },
  { href: "/create", key: "create", icon: PlusCircle },
  { href: "/balance", key: "balance", icon: Wallet },
  { href: "/profile", key: "profile", icon: UserRound },
];
export const CATEGORY_NAV: NavItem[] = [
  { href: "/presentations", key: "presentations", icon: Presentation },
  { href: "/documents", key: "documents", icon: FileText },
  { href: "/tests", key: "tests", icon: ListChecks },
];
export const PROFILE_NAV: NavItem[] = [{ href: "/profile", key: "profile", icon: UserRound }];
export const UTILITY_NAV: NavItem[] = [
  { href: "/notifications", key: "notifications", icon: Bell },
  { href: "/help", key: "help", icon: CircleHelp },
];

export const isActive = (pathname: string, href: string) =>
  href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
