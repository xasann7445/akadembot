import { createHash } from "node:crypto";
import { commonLimits, findDeckTheme, fitLimits, type DeckLimits, type DeckTheme } from "@akadembot/shared";
import type { Db } from "../db.js";
import { visibleTemplates } from "./themes.js";

/** fitLimits ogʻir (har tur uchun chizib koʻradi): bir xil dizayn uchun natija bir marta hisoblanadi. */
const cache = new Map<string, DeckLimits>();

export function limitsOf(theme: DeckTheme): DeckLimits {
  const key = createHash("sha1").update(JSON.stringify(theme)).digest("hex");
  let hit = cache.get(key);
  if (!hit) {
    hit = fitLimits(theme);
    if (cache.size > 200) cache.clear();
    cache.set(key, hit);
  }
  return hit;
}

/**
 * Shablon tanlanmagan taqdimot uchun: birinchi koʻrinish dizayni (birinchi faol shablon, yoʻq boʻlsa neytral)
 * va hamma faol shablonga sigʻadigan umumiy matn limitlari.
 */
export async function neutralDeckSetup(db: Db): Promise<{ theme: DeckTheme; dynamic: boolean; limits: DeckLimits }> {
  const list = await visibleTemplates(db);
  const first = list[0];
  if (!first) {
    const theme = findDeckTheme("");
    return { theme, dynamic: false, limits: limitsOf(theme) };
  }
  return { theme: first.theme, dynamic: true, limits: commonLimits(list.map((t) => limitsOf(t.theme))) };
}
