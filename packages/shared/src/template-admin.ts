import type { DeckTheme, SafeArea, TemplateDesign } from "./templates.js";

// ---------- shablon kategoriyalari va admin DTO ----------

export const TEMPLATE_CATEGORIES = ["business", "education", "science", "minimal", "creative"] as const;
export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];

export const TEMPLATE_CATEGORY_LABELS: Record<TemplateCategory, { uz: string; ru: string; en: string }> = {
  business: { uz: "Biznes", ru: "Бизнес", en: "Business" },
  education: { uz: "Taʼlim", ru: "Образование", en: "Education" },
  science: { uz: "Ilm-fan", ru: "Наука", en: "Science" },
  minimal: { uz: "Minimal", ru: "Минимализм", en: "Minimal" },
  creative: { uz: "Ijodiy", ru: "Креатив", en: "Creative" },
};

export const isTemplateCategory = (value: unknown): value is TemplateCategory => typeof value === "string" && (TEMPLATE_CATEGORIES as readonly string[]).includes(value);

/** Admin shablon tahlilidagi bitta namuna slayd (qisqartirilgan). */
export interface AdminSlideAnalysis {
  index: number;
  summary: string;
  markers: string[];
  hasTable: boolean;
  shapes: { text: string; w: number | null; h: number | null; size: number }[];
}

/**
 * Admin saqlagan sozlamalar: matn ranglari, xavfsiz hudud (foizda) va fon olinadigan slaydlar.
 * Berilmagan qiymat avtomatik (import natijasi) boʻladi.
 */
export interface StoredTemplateDesign extends TemplateDesign {
  /** Titul (va rahmat) foni olinadigan slayd (0 dan) */
  coverSlide?: number;
  /** Kontent foni olinadigan slayd (0 dan) */
  contentSlide?: number;
  /** Urgʻu ranglarini admin qoʻlda bergan (keyingi avtomatik qayta hisoblashlar tegmaydi) */
  accentsManual?: boolean;
}

/** Admin: bitta shablonning toʻliq maʼlumoti (koʻrish, tahrirlash). */
export interface AdminTemplateDetailDto {
  slides: AdminSlideAnalysis[];
  /** Admin saqlagan qiymatlar */
  design: StoredTemplateDesign;
  /** Urgʻu ranglari qoʻlda berilganmi (belgi yoki eski shablonda palitradan farqidan) */
  accentsManual: boolean;
  /** Amaldagi qiymatlar (saqlangan yoki avtomatik): formani toʻldirish uchun */
  /** Amaldagi qiymatlar: admin bermaganlari avtomatik (urgʻu ranglari fondan, shriftlar shablondan). */
  effective: { safe: SafeArea; coverSafe: SafeArea; text: string; title: string; accent: string; accents: string[]; head: string; body: string };
  /** Hozir fon olingan slaydlar */
  /** Fon qayerdan olingan: "layouts" — .pptx dagi "title"/"content" maketlari (nomlari bilan), "slides" — namuna slaydlar */
  roles: { cover: number; content: number; source: "layouts" | "slides"; layouts?: [string, string] } | null;
  /** Koʻrish uchun: shablon dizayni (admin sozlamalari bilan) */
  theme: DeckTheme | null;
}
