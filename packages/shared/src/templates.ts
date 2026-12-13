import type { PremiumDesign } from "./deck.js";
import { l, type L } from "./locale.js";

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
  /** Fon bezaklarining yorqin ranglari (import): urgʻu ranglari admin bermasa shulardan olinadi */
  palette?: string[];
  /** Import paytida fondan hisoblangan 3 tagacha urgʻu rangi (kontrast ≥4.5, bir-biridan farqli). Yoʻq boʻlsa eski hisob. */
  autoAccents?: string[];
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

/** Admin rangini alohida oʻzgartira oladigan elementlar (PowerPoint dagidek) */
export const COLOR_ROLES = [
  { role: "title", label: "Sarlavha" },
  { role: "titleRule", label: "Sarlavha osti chizigʻi" },
  { role: "subhead", label: "Kichik sarlavha" },
  { role: "text", label: "Oddiy matn" },
  { role: "badge", label: "Raqamli doira" },
  { role: "badgeText", label: "Doira ichidagi raqam" },
  { role: "cardLine", label: "Karta chizigʻi" },
  { role: "divider", label: "Ajratuvchi chiziq" },
  { role: "bullet", label: "Bullet nuqtalari" },
  { role: "table", label: "Jadval sarlavhasi" },
  { role: "chart", label: "Diagramma" },
] as const;
export type ColorRole = (typeof COLOR_ROLES)[number]["role"];
export const COLOR_ROLE_NAMES: readonly string[] = COLOR_ROLES.map((r) => r.role);
/** Rang kaliti: "title" (hamma) yoki "cardLine.2" (faqat 2-karta/ustun/boʻlak) */
export const COLOR_KEY = /^(title|titleRule|subhead|text|badge|badgeText|cardLine|divider|bullet|table|chart)(\.([1-9]|1[0-9]|20))?$/;
export type ColorMap = Record<string, string>;
/** Titul (va «Rahmat») hamda kontent slaydlari ranglari alohida */
export interface TemplateColors {
  cover?: ColorMap;
  content?: ColorMap;
}

export interface TemplateDesign {
  /** Elementlarning alohida ranglari (admin) */
  colors?: TemplateColors;
  /** Kontent slaydlarining xavfsiz hududi */
  safe?: SafeArea;
  /** Titul (va rahmat) slaydining xavfsiz hududi */
  coverSafe?: SafeArea;
  /** Matn, sarlavha va urgʻu ranglari (# siz) */
  text?: string;
  title?: string;
  accent?: string;
  /** 2- va 3-urgʻu rangi: ustun va kartalar navbat bilan shu ranglarda. Berilmasa fondan avtomatik. */
  accent2?: string;
  accent3?: string;
  /** Sarlavha va matn shrifti (FONT_OPTIONS dan) */
  headFont?: string;
  bodyFont?: string;
  /** Kontent ortida panel (fon juda rang-barang boʻlsa). Standart: oʻchiq */
  panel?: boolean;
  /**
   * Element sozlamalari (admin, har slayd turi uchun alohida): { [slayd turi]: { [element id]: override } }.
   * Tur layout i -> shu override lar -> foydalanuvchi override lari (oxirgisi ustun).
   */
  elements?: Record<string, Record<string, import("./slides/overrides.js").ElementOverride>>;
  /**
   * Shablon bezaklari (fondagi alohida rasm/shakllar): { cover | content: { "decor-N": { hidden, dx, dy, w, h, rot } } }.
   * N — maketdagi bezaklar tartibi. Override yoʻq boʻlsa chiqish avvalgidek.
   */
  /** Shu shablonda ishlatilmaydigan slayd turlari (slayd oddiy roʻyxatga oʻtadi). Yoʻq boʻlsa — hammasi yoqiq. */
  disabledTypes?: string[];
  decor?: { cover?: Record<string, import("./slides/overrides.js").ElementOverride>; content?: Record<string, import("./slides/overrides.js").ElementOverride> };
}

/**
 * Taqdimot shriftlari: Windows va Office da bor, oʻzbek lotin (oʻ, gʻ — U+02BB) va kirill (ў, қ, ғ, ҳ) harflari toʻliq.
 * Tekshirilgan (fontTools, cmap). Century Gothic, Georgia, Trebuchet, Segoe Print, Comic Sans kabi shriftlarda ʻ yoki
 * қ/ғ/ҳ yoʻq — PowerPoint ularni boshqa shriftdan oladi, shuning uchun roʻyxatda yoʻq.
 * PDF (server, LibreOffice): Calibri, Arial, Times New Roman, Cambria — oʻlchami bir xil oʻrinbosarlar bilan aynan chiqadi.
 */
export const FONT_OPTIONS = [
  { name: "Calibri", label: "Calibri", kind: "sans" },
  { name: "Arial", label: "Arial", kind: "sans" },
  { name: "Segoe UI", label: "Segoe UI", kind: "sans" },
  { name: "Tahoma", label: "Tahoma", kind: "sans" },
  { name: "Candara", label: "Candara", kind: "sans" },
  { name: "Corbel", label: "Corbel", kind: "sans" },
  { name: "Bahnschrift", label: "Bahnschrift", kind: "sans" },
  { name: "Cambria", label: "Cambria (serif)", kind: "serif" },
  { name: "Times New Roman", label: "Times New Roman (serif)", kind: "serif" },
  { name: "Ink Free", label: "Ink Free (qoʻlyozma)", kind: "hand" },
] as const;
export type FontName = (typeof FONT_OPTIONS)[number]["name"];
export const FONT_NAMES: readonly string[] = FONT_OPTIONS.map((f) => f.name);

const SERIF = /georgia|times|cambria|constantia|garamond|palatino|book|serif|playfair|lora|merriweather|prata/i;
const HAND = /print|script|ink|comic|hand|brush|marker|gabriola/i;

/** Slaydga yoziladigan shrift: roʻyxatda boʻlsa oʻzi, aks holda harflari toʻliq oʻxshash shrift. */
export function deckFont(font: string | undefined, fallback = "Calibri"): string {
  if (!font) return fallback;
  if (FONT_NAMES.includes(font) || font === "Consolas") return font;
  if (HAND.test(font)) return "Ink Free";
  if (SERIF.test(font)) return "Cambria";
  return fallback;
}

export const DEFAULT_SAFE: SafeArea = { x: 5, y: 7, w: 90, h: 86 };
/** Admin bundan kichik hudud bera olmaydi (server rad etadi): limitlar shu oʻlchamda ham sigʻadigan qilib tanlangan. */
export const MIN_SAFE = { w: 45, h: 45 };

/** Admin bergan hudud yaroqlimi: minimal oʻlchamdan kichik emas va slayddan chiqmaydi. Yaroqsizi rad etiladi (oʻzgartirilmaydi). */
export function safeProblem(a: SafeArea): "safe_too_small" | "invalid_input" | null {
  if (a.w < MIN_SAFE.w || a.h < MIN_SAFE.h) return "safe_too_small";
  if (a.x + a.w > 100.05 || a.y + a.h > 100.05) return "invalid_input";
  return null;
}

/** Ramka tutqichi: ichidan surish yoki burchak/tomondan oʻlchamini oʻzgartirish */
export type SafeHandle = "move" | "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

/**
 * Xavfsiz hudud ramkasini sichqoncha/barmoq bilan oʻzgartirish: `start` dan (dx, dy) foizga.
 * Ramka slayddan chiqmaydi va MIN_SAFE dan kichrayamaydi; qarama-qarshi tomon joyida qoladi. Butun foizlarga yaxlitlanadi.
 */
export function dragSafe(start: SafeArea, handle: SafeHandle, dx: number, dy: number, min: { w: number; h: number } = MIN_SAFE): SafeArea {
  const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));
  let { x, y, w, h } = start;
  if (handle === "move") {
    x = clamp(start.x + dx, 0, 100 - start.w);
    y = clamp(start.y + dy, 0, 100 - start.h);
  } else {
    if (handle.includes("w")) {
      const right = start.x + start.w;
      x = clamp(start.x + dx, 0, right - min.w);
      w = right - x;
    }
    if (handle.includes("e")) w = clamp(start.w + dx, min.w, 100 - start.x);
    if (handle.includes("n")) {
      const bottom = start.y + start.h;
      y = clamp(start.y + dy, 0, bottom - min.h);
      h = bottom - y;
    }
    if (handle.includes("s")) h = clamp(start.h + dy, min.h, 100 - start.y);
  }
  const r = (v: number) => Math.round(v);
  // Yaxlitlashdan keyin ham slayd ichida
  const rw = Math.min(r(w), 100), rh = Math.min(r(h), 100);
  return { x: Math.min(r(x), 100 - rw), y: Math.min(r(y), 100 - rh), w: rw, h: rh };
}

/**
 * Foizlarni chegaralaydi: hudud slayddan chiqmaydi va `min` dan kichik boʻlmaydi.
 * Avtomatik hudud (bezaklardan hisoblangan) uchun min = MIN_SAFE; admin bergan hudud uchun
 * min yoʻq — u saqlashda tekshirilgan va kattalashtirilmaydi.
 */
export function clampSafe(input: Partial<SafeArea> | undefined, fallback: SafeArea = DEFAULT_SAFE, min: { w: number; h: number } = MIN_SAFE): SafeArea {
  const n = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  const w = Math.min(100, Math.max(min.w, n(input?.w, fallback.w)));
  const h = Math.min(100, Math.max(min.h, n(input?.h, fallback.h)));
  const x = Math.min(100 - w, Math.max(0, n(input?.x, fallback.x)));
  const y = Math.min(100 - h, Math.max(0, n(input?.y, fallback.y)));
  const r = (v: number) => Math.round(v * 10) / 10;
  return { x: r(x), y: r(y), w: r(w), h: r(h) };
}

/**
 * Taqdimot shablonlari faqat admin panel orqali yuklanadi (dizayn ish natijasiga `themeData` boʻlib yoziladi).
 * Bu shablon ishlatilmaydi: faqat dizayni topilmaydigan eski ishlar (oʻchirilgan yoki avvalgi ichki shablon) koʻrsatilishi uchun.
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
/**
 * Dizayni natijada saqlanmagan eski taqdimot (avvalgi ichki shablonlar) xato bermaydi: neytral dizayn qaytariladi.
 * Yuklab olinadigan .pptx fayl bunga bogʻliq emas: u yaratilganda saqlangan.
 */
export const findDeckTheme = (id: string): DeckTheme => ({ ...FALLBACK_THEME, id });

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
