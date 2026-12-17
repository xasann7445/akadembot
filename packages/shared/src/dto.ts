import type { Locale, Theme } from "./locale.js";
import type { ServiceId } from "./services.js";
import type { Answers } from "./wizard.js";

export interface MeDto {
  id: string;
  name: string;
  avatarUrl: string | null;
  locale: Locale;
  theme: Theme;
  realBalance: number;
  bonusBalance: number;
  /** "Birinchi ish bepul" huquqi bor: ish yaratishda narx 0 */
  freeJobAvailable: boolean;
  isAdmin: boolean;
  /** Admin boʻlsa roli va ruxsatlari */
  admin: { role: "owner" | "admin"; permissions: string[] } | null;
  linked: { telegram: boolean; google: boolean };
  unreadNotifications: number;
  /** false: AI sozlanmagan, yangi ish qabul qilinmaydi */
  generationAvailable: boolean;
}

export interface PublicConfigDto {
  telegramBotUsername: string | null;
  googleEnabled: boolean;
  devLogin: boolean;
  /** "Telegramda yozish" havolasi */
  supportUrl: string | null;
}

export type JobStatusDto = "queued" | "processing" | "done" | "failed";

export interface DraftDto {
  service: ServiceId;
  step: number;
  data: Answers;
  updatedAt: string;
}

export interface DashboardDto {
  stats: { done: number; active: number; thisMonth: number };
  drafts: { id: string; service: ServiceId; title: string | null; step: number; updatedAt: string }[];
  files: { id: string; jobId: string; name: string; kind: string; createdAt: string }[];
}

export interface FileDto {
  id: string;
  name: string;
  kind: "DOCX" | "PPTX" | "PDF";
  size: number;
}

export interface JobDto {
  id: string;
  service: ServiceId;
  title: string;
  status: JobStatusDto;
  progress: number;
  /** Tayyor matnli hujjatdagi soʻz soni */
  words: number | null;
  price: number;
  refunded: boolean;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
  /** Fayl yetkazilgan: shablon va tahrir qotgan */
  deliveredAt: string | null;
  files: FileDto[];
}

export interface JobDetailDto extends JobDto {
  input: Answers;
  /** Xizmatga qarab: insho matni, slaydlar yoki referat boʻlimlari */
  result: unknown;
  /** Serverda LibreOffice bor va PDF tayyorlash mumkin */
  pdfAvailable: boolean;
}

export interface EssayResult {
  title: string;
  paragraphs: string[];
  words: number;
}

export interface SummaryResult {
  title: string;
  sections: { heading: string; points: string[] }[];
  termsLabel: string;
  terms: { term: string; definition: string }[];
  conclusionLabel: string;
  conclusion: string[];
  words: number;
}

export interface ReferatResult {
  title: string;
  theme: string;
  contentsLabel: string;
  referencesLabel: string;
  sections: { title: string; paragraphs: string[] }[];
  references: string[];
  referencesNote?: string;
  words: number;
}

export const TOPUP_LIMITS = { min: 1_000, max: 5_000_000, maxPending: 3, presets: [10_000, 25_000, 50_000, 100_000] } as const;

export interface TopUpInfoDto {
  /** null boʻlsa toʻldirish hozircha yopiq */
  cardNumber: string | null;
  cardHolder: string | null;
  /** Dev rejimidagi namuna karta */
  demo: boolean;
  /** SMS orqali avtomatik tasdiqlash yoqilgan */
  auto: boolean;
}

/** Toʻldirish sahifasi sozlamalari: avtomatik toʻlov ishlayaptimi (karta, kalit va Telegram akkaunt) */
export interface TopUpConfigDto {
  auto: boolean;
  cardNumber: string | null;
  cardHolder: string | null;
  supportUrl: string | null;
  min: number;
  max: number;
}

export interface TopUpDto {
  id: string;
  amount: number;
  status: "PENDING" | "APPROVED" | "REJECTED" | "EXPIRED" | "CANCELLED";
  note: string | null;
  createdAt: string;
  /** SMS toʻlovi: aynan shu summani oʻtkazish kerak */
  uniqueAmount: number | null;
  /** SMS toʻlovi muddati (ISO); chek biriktirilgan yoki SMS emas boʻlsa null */
  expiresAt: string | null;
}

export interface LedgerDto {
  id: string;
  type: "SIGNUP_BONUS" | "TOPUP" | "CHARGE" | "REFUND" | "PROMO" | "REFERRAL" | "ADMIN";
  amount: number;
  title: string | null;
  createdAt: string;
}

export interface ChatState {
  service: ServiceId | null;
  phase: "idle" | "asking" | "confirm" | "created";
  stepId: string | null;
  answers: Answers;
  /** Javob berilgan yoki oʻtkazilgan qadamlar */
  answered: string[];
  jobId: string | null;
  /** Suhbatdagi buyurtma tartib raqami */
  round: number;
}

export interface ChatThreadDto {
  id: string;
  state: ChatState;
  messages: { id: string; role: "user" | "assistant"; content: string }[];
}

export interface ChatSummaryDto {
  id: string;
  title: string;
  updatedAt: string;
}

export interface ReferralFriendDto {
  name: string;
  avatarUrl: string | null;
  joinedAt: string;
  /** Shu doʻst tufayli ishlangan bonus (soʻm); 0 boʻlsa hali bonus yoʻq */
  earned: number;
}

export interface ReferralDto {
  siteLink: string;
  botLink: string | null;
  invited: number;
  earned: number;
  inviterBonus: number;
  percent: number;
  months: number;
  /** Bonus keltirgan doʻstlar soni */
  rewarded: number;
  /** Oxirgi taklif qilinganlar (yangisi birinchi) */
  friends: ReferralFriendDto[];
}

export interface NotificationDto {
  id: string;
  title: string;
  body: string;
  link: string | null;
  read: boolean;
  createdAt: string;
}

export interface SupportMessageDto {
  id: string;
  fromAdmin: boolean;
  body: string;
  createdAt: string;
}

/** Wizard shablon tanlash ekrani uchun: saytda koʻrinadigan shablonlar. */
export interface TemplateDto {
  /** Wizard javobi (slug) */
  id: string;
  name: { uz: string; ru: string; en: string };
  /** business | education | science | minimal | creative */
  category: string | null;
  description: string | null;
  /** Tayyor preview rasmlari; yoʻq boʻlsa brauzer kod bilan chizadi */
  previews: string[] | null;
}

/** Tayyor matn uchun shablon variantlari: `overflow` — shu shablonda matn sigʻmaydigan slayd raqamlari (0 dan). */
export interface JobTemplateOptionDto {
  id: string;
  name: { uz: string; ru: string; en: string };
  category: string | null;
  previews: string[] | null;
  overflow: number[];
}

export type TemplateStatus = "processing" | "ready" | "failed";

export interface AdminTemplateDto {
  id: string;
  slug: string;
  name: string;
  category: string | null;
  description: string | null;
  status: TemplateStatus;
  error: string | null;
  enabled: boolean;
  source: string | null;
  license: string | null;
  author: string | null;
  position: number;
  /** Shu shablon bilan yaratilgan ishlar soni */
  usedBy: number;
  previews: string[] | null;
  createdAt: string;
  updatedAt: string;
}
