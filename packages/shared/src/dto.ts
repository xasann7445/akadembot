import type { Locale, Theme } from "./locale.js";
import type { ServiceId } from "./services.js";

export interface MeDto {
  id: string;
  name: string;
  avatarUrl: string | null;
  locale: Locale;
  theme: Theme;
  realBalance: number;
  bonusBalance: number;
  isAdmin: boolean;
  isNew: boolean;
  linked: { telegram: boolean; google: boolean };
  unreadNotifications: number;
}

export interface PublicConfigDto {
  telegramBotUsername: string | null;
  googleEnabled: boolean;
  devLogin: boolean;
  signupBonus: number;
}

export type JobStatusDto = "queued" | "processing" | "done" | "failed";

export interface DashboardDto {
  stats: { done: number; active: number; thisMonth: number };
  signupBonus: number;
  drafts: { id: string; service: ServiceId; title: string | null; updatedAt: string }[];
  files: { id: string; name: string; kind: string; createdAt: string }[];
}
