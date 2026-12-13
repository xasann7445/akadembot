import { Prisma, type Template } from "@prisma/client";
import { findDeckTheme, type AdminTemplateDto, type DeckTheme, type StoredTemplateDesign, type TemplateDto } from "@akadembot/shared";
import type { Db } from "../db.js";

const L3 = (name: string) => ({ uz: name, ru: name, en: name });

/** Admin saqlagan sozlamalar (ranglar, xavfsiz hudud) dizaynga qoʻshiladi. */
export const storedDesign = (row: Template): StoredTemplateDesign => (row.design && typeof row.design === "object" ? (row.design as StoredTemplateDesign) : {});

function withDesign(theme: DeckTheme, row: Template): DeckTheme {
  const s = storedDesign(row);
  const design = Object.fromEntries(Object.entries({ safe: s.safe, coverSafe: s.coverSafe, text: s.text, title: s.title, accent: s.accent, accent2: s.accent2, accent3: s.accent3, headFont: s.headFont, bodyFont: s.bodyFont, panel: s.panel, colors: s.colors, elements: s.elements, decor: s.decor, disabledTypes: s.disabledTypes }).filter(([, v]) => v !== undefined));
  return Object.keys(design).length ? { ...theme, design: { ...theme.design, ...design } } : theme;
}

/** Qatordan dizayn: import qilingan JSON (FILES_DIR dagi rasmlar bilan) ustiga admin sozlamalari. */
export function themeOf(row: Template): DeckTheme | null {
  if (!row.theme) return null;
  const theme = row.theme as unknown as DeckTheme;
  // Preview manzili shablon oʻzgarganda yangilanadi (brauzer keshi eskirmaydi, aks holda uzoq keshlanadi)
  const previews = theme.previews?.map((_, i) => `/api/templates/${row.id}/preview/preview-${i + 1}.jpg?v=${row.updatedAt.getTime()}`);
  return withDesign({ ...theme, id: row.slug, name: L3(row.name), ...(previews ? { previews } : {}) }, row);
}

/** Saytda koʻrinadigan (tayyor va yoqilgan) shablonlar, tartib boʻyicha. */
export async function visibleTemplates(db: Db): Promise<{ row: Template; theme: DeckTheme }[]> {
  const rows = await db.template.findMany({ where: { status: "ready", enabled: true }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
  return rows.flatMap((row) => {
    const theme = themeOf(row);
    return theme ? [{ row, theme }] : [];
  });
}

/** Ish yaratilganda tanlangan shablon (tayyor va yoqilgan boʻlishi shart); nomi natija va xulosa uchun. */
export async function pickTemplate(db: Db, slug: string | undefined): Promise<{ slug: string; name: string } | null> {
  const list = await visibleTemplates(db);
  if (list.length === 0) return null;
  const hit = slug ? list.find((t) => t.theme.id === slug) : list[Math.floor(Math.random() * list.length)];
  return hit ? { slug: hit.theme.id, name: hit.row.name } : null;
}

/** Generator uchun: tayyor shablon (admin keyin yashirgan boʻlsa ham ish davom etadi). */
export async function findTheme(db: Db, slug: string): Promise<{ theme: DeckTheme; dynamic: boolean }> {
  const row = await db.template.findUnique({ where: { slug } });
  if (row && row.status === "ready") {
    const theme = themeOf(row);
    if (theme) return { theme, dynamic: true };
  }
  return { theme: findDeckTheme(slug), dynamic: false };
}

export function toPublicDto(row: Template, theme: DeckTheme): TemplateDto {
  return { id: row.slug, name: theme.name, category: row.category, description: row.description, previews: theme.previews ?? null };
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
    category: row.category,
    description: row.description,
    status: row.status as AdminTemplateDto["status"],
    error: row.error,
    enabled: row.enabled,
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

/** Kamida bitta yoqilgan shablon bormi (yoʻq boʻlsa wizardda tushunarli xabar). */
export async function templatesAvailable(db: Db): Promise<boolean> {
  return (await db.template.count({ where: { status: "ready", enabled: true, theme: { not: Prisma.DbNull } } })) > 0;
}
