import { Prisma, type Template } from "@prisma/client";
import { autoAccentsFor, contrast, paletteFor, type DeckTheme } from "@akadembot/shared";
import type { Db } from "../db.js";
import { storedDesign } from "./themes.js";

const up = (c: string) => c.toUpperCase();

/**
 * Urgʻu ranglari qoʻlda berilganmi? Belgi (`accentsManual`) bor boʻlsa shu; yoʻq eski shablonlarda: admin bergan
 * urgʻu ranglari avtomatik hisoblangan palitraga (yangi yoki eski hisob) teng boʻlsa avtomatik, aks holda qoʻlda.
 */
export function isManualAccents(row: Template, base: DeckTheme): boolean {
  const d = storedDesign(row);
  const given = [d.accent, d.accent2, d.accent3].filter((c): c is string => Boolean(c)).map(up);
  if (!given.length) return false;
  if (d.accentsManual !== undefined) return d.accentsManual;
  const plain = { ...base, design: undefined, autoAccents: undefined };
  const auto = new Set([...autoAccentsFor(plain), ...(base.autoAccents ?? []), ...paletteFor(plain, false).accents].map(up));
  return given.some((c) => !auto.has(c));
}

/** Qoʻlda berilgan, lekin fonga kontrasti 4.5:1 dan past urgʻu ranglari (oʻzgartirilmaydi, faqat hisobotda). */
export function weakManualAccents(row: Template, base: DeckTheme): string[] {
  const d = storedDesign(row);
  const bg = base.premium?.content.bg ?? base.bg;
  return [d.accent, d.accent2, d.accent3].filter((c): c is string => Boolean(c) && contrast(c as string, bg) < 4.5);
}

/** Avtomatik ranglarni (qayta) hisoblab yozadi; admin bergan urgʻu ranglari va `accentsManual` olib tashlanadi. Oʻzgargan boʻlsa true. */
export async function applyAutoAccents(db: Db, row: Template): Promise<{ row: Template; changed: boolean }> {
  const base = row.theme as unknown as DeckTheme | null;
  if (!base) return { row, changed: false };
  const design = storedDesign(row);
  const { accent, accent2, accent3, accentsManual, ...rest } = design;
  const auto = autoAccentsFor({ ...base, design: undefined, autoAccents: undefined });
  const same = JSON.stringify(auto) === JSON.stringify(base.autoAccents ?? []) && !accent && !accent2 && !accent3 && accentsManual === undefined;
  if (same) return { row, changed: false };
  const { autoAccents: _old, ...theme } = base;
  const updated = await db.template.update({
    where: { id: row.id },
    data: { theme: { ...theme, ...(auto.length ? { autoAccents: auto } : {}) } as never, design: Object.keys(rest).length ? (rest as never) : Prisma.DbNull },
  });
  return { row: updated, changed: true };
}
