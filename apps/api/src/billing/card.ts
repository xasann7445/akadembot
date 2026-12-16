import type { Db } from "../db.js";
import type { Env } from "../env.js";

/**
 * Admin paneldan saqlangan karta env dagidan ustun. env obyekti butun ilovada bitta, shuning uchun qiymat shu yerda
 * almashtiriladi: toʻldirish sahifasi, bot matni va SMS filtridagi oxirgi 4 raqam darhol yangisini koʻradi.
 */
export async function applyCard(db: Db, env: Env) {
  const row = await db.cardSetting.findUnique({ where: { id: "main" } });
  if (!row) return;
  env.CARD_NUMBER = row.number;
  env.CARD_HOLDER = row.holder ?? undefined;
  env.CARD_LAST4 = undefined;
}
