import type { JobStatusDto, LedgerDto, SupportMessageDto, TopUpDto } from "./dto.js";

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

export interface AdminAnnouncementDto {
  id: string;
  title: string;
  body: string;
  createdAt: string;
}

export interface Paged<T> {
  items: T[];
  more: boolean;
}
