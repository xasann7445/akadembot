import type { SlideKind } from "@akadembot/shared";
import { cleanDisabledKinds } from "@akadembot/shared";
import type { Db } from "../db.js";

/**
 * Admin oʻchirgan slayd turlari. Mavjud `AiInstruction` jadvalida alohida slot (migratsiyasiz, qoʻshimcha):
 * AI koʻrsatmalari faqat taniqli xizmat slotlarini oʻqiydi, shuning uchun bu qator ularga aralashmaydi.
 */
const SLOT = "slides.disabled";

export async function getDisabledKinds(db: Db): Promise<SlideKind[]> {
  const row = await db.aiInstruction.findUnique({ where: { slot: SLOT } });
  if (!row) return [];
  try {
    return cleanDisabledKinds(JSON.parse(row.text));
  } catch {
    return [];
  }
}

export async function setDisabledKinds(db: Db, kinds: SlideKind[]): Promise<void> {
  const text = JSON.stringify(kinds);
  await db.aiInstruction.upsert({ where: { slot: SLOT }, create: { slot: SLOT, text }, update: { text } });
}
