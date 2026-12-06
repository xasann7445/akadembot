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
  decor: "bar" | "band" | "circles" | "frame" | "corner" | "split" | "stripes" | "dots" | "premium";
  /** Faqat Premium shablonlarda: .pptx dan import qilingan bezaklar */
  premium?: PremiumDesign;
  /** Premium: shablon tanlash ekranidagi 3 ta preview rasm (web/public/premium) */
  previews?: string[];
}

export const DECK_THEMES: readonly DeckTheme[] = [
  { id: "zumrad", name: l("Zumrad", "Изумруд", "Emerald"), bg: "F7F9F6", surface: "FFFFFF", title: "0B3B32", text: "2B3A35", accent: "0E6E5C", accent2: "F2B441", onAccent: "FFFFFF", headFont: "Georgia", bodyFont: "Calibri", decor: "bar" },
  { id: "tun", name: l("Tungi osmon", "Ночное небо", "Night sky"), bg: "0F1630", surface: "1A2447", title: "FFFFFF", text: "D6DCF5", accent: "6C8CFF", accent2: "FFC857", onAccent: "0F1630", headFont: "Trebuchet MS", bodyFont: "Calibri", decor: "circles" },
  { id: "qum", name: l("Samarqand qumi", "Пески Самарканда", "Samarkand sand"), bg: "FBF4E8", surface: "FFFDF8", title: "5A2E0E", text: "4A3A2C", accent: "B85C1E", accent2: "1F7A8C", onAccent: "FFFFFF", headFont: "Cambria", bodyFont: "Calibri", decor: "frame" },
  { id: "dengiz", name: l("Dengiz", "Море", "Ocean"), bg: "FFFFFF", surface: "EEF6FB", title: "08324F", text: "24445C", accent: "0B79B8", accent2: "18B6A4", onAccent: "FFFFFF", headFont: "Calibri", bodyFont: "Calibri", decor: "band" },
  { id: "grafit", name: l("Grafit", "Графит", "Graphite"), bg: "17181B", surface: "232529", title: "F5F5F5", text: "CFD1D6", accent: "C7F464", accent2: "4ECDC4", onAccent: "17181B", headFont: "Arial", bodyFont: "Arial", decor: "corner" },
  { id: "anor", name: l("Anor", "Гранат", "Pomegranate"), bg: "FFF8F7", surface: "FFFFFF", title: "5E0B1F", text: "46292F", accent: "A4133C", accent2: "FF8FA3", onAccent: "FFFFFF", headFont: "Georgia", bodyFont: "Calibri", decor: "split" },
  { id: "binafsha", name: l("Binafsha", "Фиалка", "Violet"), bg: "F8F6FF", surface: "FFFFFF", title: "2E1A6B", text: "3D3560", accent: "6D43D9", accent2: "F26CA7", onAccent: "FFFFFF", headFont: "Trebuchet MS", bodyFont: "Calibri", decor: "stripes" },
  { id: "oq", name: l("Sof oq", "Чистый белый", "Clean white"), bg: "FFFFFF", surface: "F4F4F5", title: "111111", text: "333333", accent: "111111", accent2: "E4572E", onAccent: "FFFFFF", headFont: "Arial", bodyFont: "Arial", decor: "dots" },
];

export const RANDOM_TEMPLATE = "random";
/** `npm run templates:import` bilan templates/premium/*.pptx dan yasalgan Premium shablonlar. */
export const PREMIUM_THEMES: readonly DeckTheme[] = PREMIUM_THEME_DATA;

export const findDeckTheme = (id: string): DeckTheme =>
  DECK_THEMES.find((t) => t.id === id) ?? PREMIUM_THEMES.find((t) => t.id === id) ?? DECK_THEMES[0]!;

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
