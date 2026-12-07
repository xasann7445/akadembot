import type { Template } from "@prisma/client";
import {
  REQUIRED_SLIDE_TYPES,
  SLIDE_TYPES,
  defaultTypePlaceholders,
  findDeckTheme,
  isSlideType,
  readTypePlaceholders,
  type DeckTheme,
  type SlideType,
  type TypePlaceholders,
} from "@akadembot/shared";
import type { Db } from "../db.js";
import type { Analysis } from "./analyze.js";
import { ensureBuiltins, themeOf } from "./themes.js";

export interface LayoutEntry {
  slideType: SlideType;
  slideIndex: number;
  placeholders: TypePlaceholders;
}

/** Dizayn manbai boʻlgan namuna slaydlar: titul, kontent va yakun. */
export interface Picked {
  cover: number;
  content: number;
  closing: number;
}

/**
 * Hamma 7 tur uchun standart qatorlar. Namuna slayd: faylda {{...}} belgisi orqali aniqlangan boʻlsa shu,
 * aks holda import tanlagan titul/kontent/yakun slaydi.
 */
export function defaultEntries(theme: DeckTheme, picked: Picked, analysis?: Analysis): LayoutEntry[] {
  const base: Record<SlideType, number> = {
    title: picked.cover,
    thanks: picked.closing,
    content: picked.content,
    two_column: picked.content,
    table: picked.content,
    quote: picked.content,
    conclusion: picked.content,
  };
  return SLIDE_TYPES.map((slideType) => {
    const guess = analysis?.guesses[slideType];
    // Faqat aniq belgi bilan topilgan slayd ishlatiladi; taxmin dizayn manbasini oʻzgartirmasin.
    const marked = guess !== undefined && analysis?.slides[guess]?.markers.length ? guess : undefined;
    return { slideType, slideIndex: marked ?? base[slideType], placeholders: defaultTypePlaceholders(slideType, theme) };
  });
}

const JSON_OF = (placeholders: TypePlaceholders) => placeholders as unknown as object;

/** Barcha turlarni almashtiradi (tranzaksiyada). */
export async function replaceLayouts(db: Db, templateId: string, entries: LayoutEntry[]): Promise<void> {
  await db.$transaction([
    db.templateSlideLayout.deleteMany({ where: { templateId } }),
    db.templateSlideLayout.createMany({ data: entries.map((e) => ({ templateId, slideType: e.slideType, slideIndex: e.slideIndex, placeholders: JSON_OF(e.placeholders) })) }),
  ]);
}

function readEntries(rows: { slideType: string; slideIndex: number; placeholders: unknown }[], theme: DeckTheme): LayoutEntry[] {
  return rows
    .filter((r) => isSlideType(r.slideType))
    .map((r) => ({ slideType: r.slideType as SlideType, slideIndex: r.slideIndex, placeholders: readTypePlaceholders(r.slideType as SlideType, r.placeholders, theme) }))
    .sort((a, b) => SLIDE_TYPES.indexOf(a.slideType) - SLIDE_TYPES.indexOf(b.slideType));
}

/**
 * Shablonning turlari. Qator yoʻq boʻlsa (git dagi shablonlar yoki migratsiyadan oldingi yuklanganlar)
 * standart limitlar hisoblanib saqlanadi: mavjud Premium shablonlar yangi tizimga shunday koʻchadi.
 */
export async function ensureLayouts(db: Db, row: Template, theme?: DeckTheme | null): Promise<LayoutEntry[]> {
  const design = theme ?? themeOf(row);
  if (!design) return [];
  const existing = await db.templateSlideLayout.findMany({ where: { templateId: row.id } });
  if (existing.length > 0) return readEntries(existing, design);
  const analysis = (row.analysis ?? undefined) as Analysis | undefined;
  const picked = analysis?.picked ?? { cover: 0, content: 1, closing: 2 };
  const entries = defaultEntries(design, picked, analysis);
  // Parallel soʻrovlarda ikki marta yozilmasin.
  await db.templateSlideLayout.createMany({ data: entries.map((e) => ({ templateId: row.id, slideType: e.slideType, slideIndex: e.slideIndex, placeholders: JSON_OF(e.placeholders) })), skipDuplicates: true });
  return entries;
}

/** Faollashtirish uchun yetishmayotgan majburiy turlar. */
export const missingRequired = (entries: LayoutEntry[]): SlideType[] => REQUIRED_SLIDE_TYPES.filter((t) => !entries.some((e) => e.slideType === t));

export interface GenerationPlan {
  theme: DeckTheme;
  dynamic: boolean;
  /** Shablon qoʻllaydigan turlar */
  types: Set<SlideType>;
  placeholders: Record<SlideType, TypePlaceholders>;
}

/** Taqdimot yaratish uchun: dizayn, ruxsat etilgan turlar va limitlar (admin keyin yashirgan boʻlsa ham ish davom etadi). */
export async function generationPlan(db: Db, slug: string): Promise<GenerationPlan> {
  const row = await db.template.findUnique({ where: { slug } });
  const theme = row && row.status === "ready" ? themeOf(row) : null;
  const design = theme ?? findDeckTheme(slug);
  const entries = row && theme ? await ensureLayouts(db, row, theme) : SLIDE_TYPES.map((slideType) => ({ slideType, slideIndex: 0, placeholders: defaultTypePlaceholders(slideType, design) }));
  const byType = new Map(entries.map((e) => [e.slideType, e.placeholders]));
  // Titul va rahmat slaydlarini kod yasaydi: belgilanmagan boʻlsa ham standart limitlar bilan.
  const placeholders = Object.fromEntries(SLIDE_TYPES.map((t) => [t, byType.get(t) ?? defaultTypePlaceholders(t, design)])) as Record<SlideType, TypePlaceholders>;
  return { theme: design, dynamic: Boolean(row && theme && !row.builtin), types: new Set(entries.map((e) => e.slideType)), placeholders };
}

/**
 * Mavjud shablonlarni yangi tizimga koʻchiradi: git dagi va avval yuklangan tayyor shablonlarga
 * kategoriya, slayd turlari va hisoblangan limitlar yoziladi (qayta chaqirish zarar qilmaydi).
 */
export async function syncTemplates(db: Db): Promise<void> {
  await ensureBuiltins(db);
  const rows = await db.template.findMany({ where: { status: "ready" } });
  for (const row of rows) await ensureLayouts(db, row);
}
