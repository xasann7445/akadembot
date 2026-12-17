import type { JobStatusDto, LedgerDto, SupportMessageDto, TopUpDto } from "./dto.js";

/** Admin bir martada qoʻshishi/ayirishi mumkin boʻlgan summa (kichik admin uchun). */
export const ADMIN_BALANCE_LIMIT = 10_000_000;
/** Asosiy admin uchun bir martalik chegara. */
export const OWNER_BALANCE_LIMIT = 1_000_000_000;
/** Shundan katta summa tasdiqlashni talab qiladi (forma ham, server ham). */
export const BALANCE_CONFIRM_ABOVE = 10_000_000;
/** Balans ustuni 32-bitli Int: jami shundan oshmasligi kerak. */
export const BALANCE_MAX = 2_147_483_647;

export interface AdminTotals {
  users: number;
  jobs: number;
  /** Tasdiqlangan toʻlovlar, soʻm */
  revenue: number;
  /** Yakunlangan ishlar narxi (bonus bilan; bepul ishlar 0), soʻm */
  serviceSales: number;
  /** AI xarajati, soʻm */
  aiCost: number;
  /** revenue − aiCost */
  profit: number;
}

/** Xizmat boʻyicha oʻrtacha unit-iqtisod (oxirgi 30 kun, yakunlangan va haqi olingan ishlar). */
export interface AdminServiceStatDto {
  /** Masalan "essay", "presentation" */
  key: string;
  jobs: number;
  /** Oʻrtacha narx, soʻm */
  avgPrice: number;
  /** Oʻrtacha AI xarajati, soʻm */
  avgAiCost: number;
  /** (narx − xarajat) / narx, foizda; ish yoʻq boʻlsa null */
  marginPercent: number | null;
}

export interface AdminStatsDto {
  generationAvailable: boolean;
  today: AdminTotals;
  week: AdminTotals;
  month: AdminTotals;
  /** Oxirgi 30 kun, eskidan yangiga (Toshkent vaqti) */
  days: (AdminTotals & { date: string })[];
  pending: { topups: number; support: number; failedJobs: number };
  services: AdminServiceStatDto[];
}

export interface AdminUserDto {
  id: string;
  name: string;
  /** Telegram username (@ siz) */
  username: string | null;
  telegramId: string | null;
  accounts: string[];
  realBalance: number;
  bonusBalance: number;
  /** "Birinchi ish bepul" huquqi ishlatilgan */
  freeUsed: boolean;
  jobs: number;
  invited: number;
  blocked: boolean;
  createdAt: string;
}

/** Tarix qatori; qoʻlda oʻzgartirishda kim, qaysi balans, oldingi va keyingi balans ham boʻladi. */
export interface AdminLedgerDto extends LedgerDto {
  realDelta: number;
  bonusDelta: number;
  adminName: string | null;
  /** Qoʻlda oʻzgartirishdan keyingi balans (oldingisi = keyingi − delta) */
  after: { real: number; bonus: number } | null;
}

export interface AdminUserDetailDto extends AdminUserDto {
  ledger: AdminLedgerDto[];
  recentJobs: { id: string; service: string; title: string; status: JobStatusDto; price: number; createdAt: string }[];
  topUps: TopUpDto[];
}

export interface AdminTopUpDto extends TopUpDto {
  userId: string;
  userName: string;
  receipt: "image" | "pdf" | null;
  /** Shu chek fayli boshqa soʻrovda ham yuborilgan */
  duplicate: boolean;
}

export interface AdminJobDto {
  id: string;
  userId: string;
  userName: string;
  service: string;
  title: string;
  status: JobStatusDto;
  price: number;
  refunded: boolean;
  error: string | null;
  createdAt: string;
}

export interface AdminPromoDto {
  id: string;
  code: string;
  kind: "AMOUNT" | "PERCENT";
  amount: number;
  maxUses: number | null;
  usedCount: number;
  expiresAt: string | null;
  active: boolean;
}

export interface AdminSupportThreadDto {
  userId: string;
  userName: string;
  last: string;
  unread: number;
  updatedAt: string;
}

export interface AdminSupportDto {
  userName: string;
  messages: SupportMessageDto[];
}

export interface AdminUsageRowDto {
  provider: string;
  model: string;
  service: string;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}

export interface AdminAuditDto {
  id: string;
  admin: string;
  action: string;
  target: string | null;
  details: string;
  createdAt: string;
}

export type AnnouncementStatus = "DRAFT" | "SENDING" | "SENT" | "DELETING" | "DELETED";

export interface AnnouncementProgressDto {
  total: number;
  sent: number;
  failed: number;
  blocked: number;
  pending: number;
  deleted: number;
  gone: number;
  undeletable: number;
  etaSeconds: number | null;
}

export interface AdminAnnouncementDto {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  status: AnnouncementStatus;
  imageUrl: string | null;
  /** Fayl sifatida yuklangan rasm bor (koʻrish: /admin/announcements/:id/image) */
  imageUploaded: boolean;
  buttonText: string | null;
  buttonUrl: string | null;
  buttonKind: "url" | "webapp" | null;
  startedAt: string | null;
  finishedAt: string | null;
  deletedAt: string | null;
  progress: AnnouncementProgressDto;
}

export interface Paged<T> {
  items: T[];
  more: boolean;
}

export const ADMIN_RANGES = ["today", "7d", "30d", "90d"] as const;
export type AdminRange = (typeof ADMIN_RANGES)[number];

/** previous: oldingi teng davrdagi qiymat; null — solishtirilmaydi (hozirgi holat) */
export interface AdminKpi {
  value: number;
  previous: number | null;
}

export interface AdminOverviewDto {
  range: AdminRange;
  kpis: Record<"totalUsers" | "newUsers" | "revenue" | "autoPayments" | "jobs" | "pending", AdminKpi>;
  /** Bajarilgan ishlar xizmat boʻyicha */
  jobsByService: Record<string, number>;
  /** Davr ichidagi qatorlar (bugun: soatlik, qolganlari: kunlik) */
  points: AdminPoint[];
  /** Oldingi teng davr, xuddi shu qadam bilan (trend foizi uchun) */
  previousPoints: AdminPoint[];
}

export interface AdminPoint {
  at: string;
  users: number;
  revenue: number;
  jobs: number;
}

export interface AdminMemberDto {
  telegramId: string;
  role: "owner" | "admin";
  permissions: string[];
  /** null: bu Telegram egasi hali ilovaga kirmagan */
  userId: string | null;
  name: string | null;
  username: string | null;
  addedAt: string | null;
}

export interface AdminUnmatchedDto {
  id: string;
  amount: number | null;
  outcome: string;
  createdAt: string;
  /** Faqat asosiy adminga: bank xabarida karta qoldigʻi boʻladi */
  text: string | null;
  /** Shu summaga mos, qoʻlda tasdiqlasa boʻladigan toʻlov soʻrovlari */
  candidates: { id: string; userName: string; amount: number; uniqueAmount: number | null; status: string; createdAt: string }[];
}

export interface AdminEventsDto {
  pending: number;
  unmatched: number;
}

export interface AdminCardDto {
  number: string | null;
  holder: string | null;
  /** panel: shu sahifada saqlangan; env: serverdagi oʻzgaruvchidan */
  source: "panel" | "env" | "none";
}
