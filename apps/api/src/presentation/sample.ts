import { SAMPLE_DRAFTS, SLIDE_TYPES, draftToSlide, fixDraft, type DeckData, type SlideData } from "@akadembot/shared";
import type { Db } from "../db.js";
import { generationPlan } from "../templates/layouts.js";
import { assertDeckClean } from "./deck.js";

/**
 * Namunaviy mavzudagi sinov prezentatsiya: shablon qoʻllaydigan har bir tur uchun bitta slayd.
 * AI ishlatilmaydi, lekin matn shablon limitlari bilan xuddi haqiqiy ishdagidek tekshiriladi.
 */
export async function sampleDeck(db: Db, slug: string): Promise<DeckData> {
  const plan = await generationPlan(db, slug);
  const slides: SlideData[] = SLIDE_TYPES.filter((t) => plan.types.has(t) || t === "title" || t === "thanks").map((type) =>
    draftToSlide(fixDraft(SAMPLE_DRAFTS[type], plan.placeholders[type])),
  );
  // Titul slaydida muallif qatori ham koʻrinsin.
  const first = slides.find((s) => s.layout === "title");
  if (first) first.bullets = ["Tayyorladi: A. Karimova"];
  assertDeckClean(slides, { placeholders: plan.placeholders, latin: false });
  return { title: SAMPLE_DRAFTS.title.title ?? "Sinov", theme: plan.theme.id, ...(plan.dynamic ? { themeData: plan.theme } : {}), slides };
}
