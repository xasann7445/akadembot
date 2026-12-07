import type { PremiumDesign } from "./deck.js";
import { l, type L } from "./locale.js";
import { PREMIUM_THEME_DATA } from "./premium-themes.generated.js";

/** Taqdimot dizayni. Ranglar # belgisiz (pptx talabi). */
export interface DeckTheme {
  id: string;
  name: L;
  bg: string;
  surface: string;
  title: string;
  text: string;
  accent: string;
  accent2: string;
  onAccent: string;
  headFont: string;
  bodyFont: string;
  decor: "premium";
  /** Faqat Premium shablonlarda: .pptx dan import qilingan bezaklar */
  premium?: PremiumDesign;
  /** Premium: shablon tanlash ekranidagi 3 ta preview rasm (web/public/premium) */
  previews?: string[];
  /** Yangi (turli) slaydlar uchun: matn ranglari va xavfsiz hudud. Admin oʻzgartiradi, yoʻq boʻlsa avtomatik. */
  design?: TemplateDesign;
}

/** Slaydning foizdagi qismi (0-100): matn faqat shu toʻrtburchak ichida joylashadi. */
export interface SafeArea {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TemplateDesign {
  /** Kontent slaydlarining xavfsiz hududi */
  safe?: SafeArea;
  /** Titul (va rahmat) slaydining xavfsiz hududi */
  coverSafe?: SafeArea;
  /** Matn, sarlavha va urgʻu ranglari (# siz) */
  text?: string;
  title?: string;
  accent?: string;
}

export const DEFAULT_SAFE: SafeArea = { x: 5, y: 7, w: 90, h: 86 };
/** Admin bundan kichik hudud bera olmaydi: limitlar shu oʻlchamda ham sigʻadigan qilib tanlangan. */
export const MIN_SAFE = { w: 80, h: 76 };

/** Foizlarni chegaralaydi: hudud slayddan chiqmaydi va minimal oʻlchamdan kichik boʻlmaydi. */
export function clampSafe(input: Partial<SafeArea> | undefined, fallback: SafeArea = DEFAULT_SAFE): SafeArea {
  const n = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  const w = Math.min(100, Math.max(MIN_SAFE.w, n(input?.w, fallback.w)));
  const h = Math.min(100, Math.max(MIN_SAFE.h, n(input?.h, fallback.h)));
  const x = Math.min(100 - w, Math.max(0, n(input?.x, fallback.x)));
  const y = Math.min(100 - h, Math.max(0, n(input?.y, fallback.y)));
  const r = (v: number) => Math.round(v * 10) / 10;
  return { x: r(x), y: r(y), w: r(w), h: r(h) };
}

/**
 * Taqdimot shablonlari faqat `templates/premium/*.pptx` dan import qilinganlar va admin panel orqali yuklanganlar.
 * Bu shablon ishlatilmaydi: faqat dizayni topilmaydigan eski ishlar (oʻchirilgan shablon) koʻrsatilishi uchun.
 */
export const FALLBACK_THEME: DeckTheme = {
  id: "fallback",
  name: l("Standart", "Стандарт", "Standard"),
  bg: "FFFFFF",
  surface: "F4F4F5",
  title: "111111",
  text: "333333",
  accent: "0E6E5C",
  accent2: "F2B441",
  onAccent: "FFFFFF",
  headFont: "Calibri",
  bodyFont: "Calibri",
  decor: "premium",
};

export const RANDOM_TEMPLATE = "random";
/** `npm run templates:import` bilan templates/premium/*.pptx dan yasalgan Premium shablonlar. */
export const PREMIUM_THEMES: readonly DeckTheme[] = PREMIUM_THEME_DATA;

/** Eski yoki oʻchirilgan shablon nomi xato bermaydi: neytral dizayn qaytariladi. */
export const findDeckTheme = (id: string): DeckTheme => PREMIUM_THEMES.find((t) => t.id === id) ?? FALLBACK_THEME;

/** Referat va mustaqil ish uchun hujjat shabloni. */
export interface DocTheme {
  id: string;
  name: L;
  text: L;
  headingColor: string;
  frame: boolean;
  rule: boolean;
  centeredHeadings: boolean;
  upperHeadings: boolean;
}

export const DOC_THEMES: readonly DocTheme[] = [
  { id: "classic", name: l("Klassik", "Классический", "Classic"), text: l("Qora matn, markazlashgan sarlavhalar", "Чёрный текст, заголовки по центру", "Black text, centered headings"), headingColor: "000000", frame: false, rule: false, centeredHeadings: true, upperHeadings: true },
  { id: "frame", name: l("Ramka", "Рамка", "Framed"), text: l("Sahifa atrofida ramka", "Рамка вокруг страницы", "A border around each page"), headingColor: "000000", frame: true, rule: false, centeredHeadings: true, upperHeadings: true },
  { id: "blue", name: l("Akademik koʻk", "Академический синий", "Academic blue"), text: l("Toʻq koʻk sarlavhalar va chiziq", "Тёмно-синие заголовки с линией", "Navy headings with a rule"), headingColor: "14366F", frame: false, rule: true, centeredHeadings: true, upperHeadings: false },
  { id: "minimal", name: l("Minimal", "Минимализм", "Minimal"), text: l("Chapga tekislangan, bezaksiz", "По левому краю, без украшений", "Left aligned, no decoration"), headingColor: "222222", frame: false, rule: false, centeredHeadings: false, upperHeadings: false },
];

export const findDocTheme = (id: string): DocTheme => DOC_THEMES.find((t) => t.id === id) ?? DOC_THEMES[0]!;
