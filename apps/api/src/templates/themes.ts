import type { Template } from "@prisma/client";
import { DECK_THEMES, PREMIUM_THEMES, findDeckTheme, type AdminTemplateDto, type DeckTheme, type TemplateDto } from "@akadembot/shared";
import type { Db } from "../db.js";

type Tier = "standard" | "premium";

const BUILTINS: { theme: DeckTheme; tier: Tier }[] = [
  ...DECK_THEMES.map((theme) => ({ theme, tier: "standard" as const })),
  ...PREMIUM_THEMES.map((theme) => ({ theme, tier: "premium" as const })),
];

/** Git dagi shablonlar bazada qator sifatida turadi: yoqish/oʻchirish va tartiblash uchun. */
export async function ensureBuiltins(db: Db): Promise<void> {
  const have = new Set((await db.template.findMany({ where: { builtin: true }, select: { slug: true } })).map((t) => t.slug));
  const missing = BUILTINS.filter((b) => !have.has(b.theme.id));
  if (!missing.length) return;
  const max = (await db.template.aggregate({ _max: { position: true } }))._max.position ?? -1;
  await db.template.createMany({
    data: missing.map((b, i) => ({
      slug: b.theme.id,
      name: b.theme.name.uz,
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

/** Qatordan dizayn: git dagi shablon koddan, yuklangan shablon bazadagi JSON dan. */
export function themeOf(row: Template): DeckTheme | null {
  if (row.builtin) {
    const theme = BUILTINS.find((b) => b.theme.id === row.slug)?.theme;
    return theme ?? null;
  }
  if (!row.theme) return null;
  const theme = row.theme as unknown as DeckTheme;
  return { ...theme, id: row.slug, name: L3(row.name) };
}

/** Saytda koʻrinadigan (tayyor va yoqilgan) shablonlar, tartib boʻyicha. */
export async function visibleTemplates(db: Db, tier: Tier): Promise<{ row: Template; theme: DeckTheme }[]> {
  await ensureBuiltins(db);
  const rows = await db.template.findMany({ where: { tier, status: "ready", enabled: true }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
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
    if (theme) return { theme, dynamic: !row.builtin };
  }
  return { theme: findDeckTheme(slug), dynamic: false };
}

export function toPublicDto(row: Template, theme: DeckTheme): TemplateDto {
  return { id: row.slug, name: theme.name, tier: row.tier as Tier, previews: theme.previews ?? null };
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
    tier: row.tier as Tier,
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
