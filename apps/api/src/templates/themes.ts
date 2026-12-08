import type { Template } from "@prisma/client";
import { PREMIUM_THEMES, findDeckTheme, type AdminTemplateDto, type DeckTheme, type StoredTemplateDesign, type TemplateCategory, type TemplateDto } from "@akadembot/shared";
import type { Db } from "../db.js";

type Tier = "standard" | "premium";
/** Admin tanlaydigan daraja: "both" — Standart ham, Premium ham. */
export type TemplateTier = Tier | "both";

/** Git dagi (templates/premium/*.pptx dan import qilingan) shablonlar; boshlangʻich daraja "both". */
const BUILTINS: { theme: DeckTheme; tier: TemplateTier }[] = PREMIUM_THEMES.map((theme) => ({ theme, tier: "both" as const }));

/** Git dagi shablonlarning boshlangʻich kategoriyasi (admin keyin oʻzgartira oladi). */
const BUILTIN_CATEGORY: Record<string, TemplateCategory> = {
  algebra: "science",
  biology: "education",
  chemistry: "science",
  physics: "science",
  geography: "science",
  history: "science",
  "history-2": "education",
  "russian-language": "education",
  pre: "business",
  "black-and-orange-dark": "business",
  "gray-and-black": "business",
  white: "minimal",
  "blue-white": "minimal",
  "green-monochromatic": "minimal",
  mix: "creative",
  "peach-and-green": "creative",
  "beige-and-sage-green": "creative",
};
const categoryOf = (slug: string): TemplateCategory => BUILTIN_CATEGORY[slug] ?? "minimal";

/**
 * biology/history nomlari dizaynga mos emas edi (fayllar almashgan). Bazadagi qator hali eski
 * boshlangʻich qiymatda boʻlsa tuzatiladi; admin oʻzgartirgan nom va kategoriya tegilmaydi.
 */
const RENAMED: { slug: string; from: { name: string; category: TemplateCategory }; to: { name: string; category: TemplateCategory } }[] = [
  { slug: "biology", from: { name: "Biologiya", category: "science" }, to: { name: "Tarix", category: "education" } },
  { slug: "history", from: { name: "Tarix", category: "education" }, to: { name: "Biologiya", category: "science" } },
];

/** Git dagi shablonlar bazada qator sifatida turadi: yoqish/oʻchirish va tartiblash uchun. */
export async function ensureBuiltins(db: Db): Promise<void> {
  const rows = await db.template.findMany({ where: { builtin: true }, select: { slug: true, category: true, name: true } });
  for (const fix of RENAMED) {
    const row = rows.find((r) => r.slug === fix.slug);
    if (!row) continue;
    const data = { ...(row.name === fix.from.name ? { name: fix.to.name } : {}), ...(row.category === fix.from.category ? { category: fix.to.category } : {}) };
    if (Object.keys(data).length) await db.template.update({ where: { slug: fix.slug }, data });
  }
  // Migratsiyadan oldingi qatorlarda kategoriya yoʻq: bir marta toʻldiriladi.
  for (const row of rows.filter((r) => !r.category)) await db.template.update({ where: { slug: row.slug }, data: { category: categoryOf(row.slug) } });
  // Koddan olib tashlangan shablonlar qatori ham ketadi (eski ishlar fayllari va natijalari qoladi).
  const known = new Set(BUILTINS.map((b) => b.theme.id));
  const stale = rows.filter((t) => !known.has(t.slug)).map((t) => t.slug);
  if (stale.length) await db.template.deleteMany({ where: { builtin: true, slug: { in: stale } } });
  const have = new Set(rows.map((t) => t.slug));
  const missing = BUILTINS.filter((b) => !have.has(b.theme.id));
  if (!missing.length) return;
  const max = (await db.template.aggregate({ _max: { position: true } }))._max.position ?? -1;
  await db.template.createMany({
    data: missing.map((b, i) => ({
      slug: b.theme.id,
      name: b.theme.name.uz,
      category: categoryOf(b.theme.id),
      tier: b.tier,
      status: "ready",
      enabled: true,
      builtin: true,
      position: max + 1 + i,
    })),
    skipDuplicates: true,
  });
}

const L3 = (name: string) => ({ uz: name, ru: name, en: name });

/** Admin saqlagan sozlamalar (ranglar, xavfsiz hudud) dizaynga qoʻshiladi. */
export const storedDesign = (row: Template): StoredTemplateDesign => (row.design && typeof row.design === "object" ? (row.design as StoredTemplateDesign) : {});

function withDesign(theme: DeckTheme, row: Template): DeckTheme {
  const s = storedDesign(row);
  const design = Object.fromEntries(Object.entries({ safe: s.safe, coverSafe: s.coverSafe, text: s.text, title: s.title, accent: s.accent }).filter(([, v]) => v !== undefined));
  return Object.keys(design).length ? { ...theme, design: { ...theme.design, ...design } } : theme;
}

/** Qatordan dizayn: git dagi shablon koddan, yuklangan shablon bazadagi JSON dan; ustiga admin sozlamalari. */
export function themeOf(row: Template): DeckTheme | null {
  if (row.builtin) {
    const theme = BUILTINS.find((b) => b.theme.id === row.slug)?.theme;
    return theme ? withDesign(theme, row) : null;
  }
  if (!row.theme) return null;
  const theme = row.theme as unknown as DeckTheme;
  return withDesign({ ...theme, id: row.slug, name: L3(row.name) }, row);
}

/** Saytda koʻrinadigan (tayyor va yoqilgan) shablonlar, tartib boʻyicha. */
export async function visibleTemplates(db: Db, tier: Tier): Promise<{ row: Template; theme: DeckTheme }[]> {
  await ensureBuiltins(db);
  const rows = await db.template.findMany({ where: { tier: { in: [tier, "both"] }, status: "ready", enabled: true }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
  return rows.flatMap((row) => {
    const theme = themeOf(row);
    return theme ? [{ row, theme }] : [];
  });
}

/** Ish yaratilganda tanlangan shablon (yoqilgan va shu darajaga tegishli boʻlishi shart). */
export async function pickTemplate(db: Db, tier: Tier, slug: string | undefined): Promise<string | null> {
  const list = await visibleTemplates(db, tier);
  if (list.length === 0) return null;
  if (!slug) return list[Math.floor(Math.random() * list.length)]!.theme.id;
  return list.some((t) => t.theme.id === slug) ? slug : null;
}

/** Generator uchun: tayyor shablon (admin keyin yashirgan boʻlsa ham ish davom etadi). */
export async function findTheme(db: Db, slug: string): Promise<{ theme: DeckTheme; dynamic: boolean }> {
  const row = await db.template.findUnique({ where: { slug } });
  if (row && row.status === "ready") {
    const theme = themeOf(row);
    // Git dagi shablon ham admin sozlamasi bilan oʻzgargan boʻlsa dizayn ish natijasiga yoziladi.
    if (theme) return { theme, dynamic: !row.builtin || theme !== BUILTINS.find((b) => b.theme.id === row.slug)?.theme };
  }
  return { theme: findDeckTheme(slug), dynamic: false };
}

export function toPublicDto(row: Template, theme: DeckTheme, tier: Tier): TemplateDto {
  return { id: row.slug, name: theme.name, tier, category: row.category, description: row.description, previews: theme.previews ?? null };
}

/** Shablon bilan yaratilgan (oʻchirilmagan) taqdimot ishlari soni. */
export const templateUsage = (db: Db, slug: string): Promise<number> =>
  db.job.count({ where: { service: "presentation", deletedAt: null, input: { path: ["template"], equals: slug } } });

export function toAdminDto(row: Template, usedBy = 0): AdminTemplateDto {
  const theme = themeOf(row);
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    tier: row.tier as TemplateTier,
    category: row.category,
    description: row.description,
    status: row.status as AdminTemplateDto["status"],
    error: row.error,
    enabled: row.enabled,
    builtin: row.builtin,
    source: row.source,
    license: row.license,
    author: row.author,
    position: row.position,
    usedBy,
    previews: theme?.previews ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Qaysi darajada kamida bitta yoqilgan shablon bor (yoʻq boʻlsa wizardda "Tez orada"). */
export async function tierAvailability(db: Db): Promise<Record<Tier, boolean>> {
  const [standard, premium] = await Promise.all([visibleTemplates(db, "standard"), visibleTemplates(db, "premium")]);
  return { standard: standard.length > 0, premium: premium.length > 0 };
}
