/**
 * Shablonga xos matn limitlari. Maydon limitlari (registry) 80×76% hudud uchun tanlangan; bezakli shablonda
 * xavfsiz hudud kichikroq boʻlishi mumkin. Har tur shu shablonda eng uzun (limitgacha) matn bilan chiziladi:
 * sigʻmasa limitlar bosqichma-bosqich kichraytiriladi, eng kichigida ham sigʻmasa tur shu shablonda ishlatilmaydi.
 * Natija AI katalogiga (limitlar), tekshiruvga va qisqartirishga, admin ogohlantirishiga beriladi.
 */
import type { DeckTheme } from "../templates.js";
import { scaleField, type Field } from "./fields.js";
import { BODY_KINDS, SLIDE_DEFS, type SlideKind } from "./registry.js";
import { renderTypedSlide } from "./render.js";
import { maxSlide } from "./samples.js";

/** Titul, reja, xulosa, rahmat va zaxira roʻyxat: ular tashlab boʻlmaydi (eng kichik limit bilan qoladi). */
export const FRAME_KINDS: readonly SlideKind[] = ["title", "plan", "summary", "thanks", "bullets"];
/** AI tanlaydigan asosiy turlar */
export const AI_BODY_KINDS: SlideKind[] = BODY_KINDS.filter((k) => !FRAME_KINDS.includes(k));

/** Sinab koʻriladigan koeffitsientlar (1 — registry limiti) */
export const LIMIT_SCALES = [1, 0.85, 0.7, 0.55, 0.45] as const;
/** Bundan kam asosiy tur qolsa, qolganlari tashlanmaydi (eng kichik limit bilan ishlatiladi): taqdimot bir xil boʻlib qolmasin. */
const MIN_KINDS = 6;

export interface DeckLimits {
  /** Tur → limit koeffitsienti (1 dan kichiklari) */
  scale: Partial<Record<SlideKind, number>>;
  /** Shu shablonda ishlatilmaydigan asosiy turlar */
  excluded: SlideKind[];
  /** Eng kichik limitda ham sigʻmaydigan (lekin tashlab boʻlmaydigan) turlar */
  tight: SlideKind[];
}

export const FULL_LIMITS: DeckLimits = { scale: {}, excluded: [], tight: [] };

/** Tur maydonlari shu limitlar bilan */
export function fieldsOf(kind: SlideKind, limits?: DeckLimits): Record<string, Field> {
  const s = limits?.scale[kind] ?? 1;
  const fields = SLIDE_DEFS[kind].fields;
  return s >= 1 ? fields : (scaleField({ kind: "object", fields }, s) as Extract<Field, { kind: "object" }>).fields;
}

/** Shu limit koeffitsienti bilan eng uzun matn sigʻadimi */
export function fitsAt(theme: DeckTheme, kind: SlideKind, s: number): boolean {
  return renderTypedSlide(maxSlide(kind, s), theme, 1).warnings.length === 0;
}

/** Shablon (va uning xavfsiz hududi) uchun limitlar. Natija bir xil dizaynda har doim bir xil. */
export function fitLimits(theme: DeckTheme): DeckLimits {
  const scale: DeckLimits["scale"] = {};
  const failed: SlideKind[] = [];
  for (const kind of [...FRAME_KINDS, ...AI_BODY_KINDS]) {
    const s = LIMIT_SCALES.find((v) => fitsAt(theme, kind, v));
    if (s === undefined) failed.push(kind);
    else if (s < 1) scale[kind] = s;
  }
  const smallest = LIMIT_SCALES[LIMIT_SCALES.length - 1]!;
  const canDrop = failed.filter((k) => AI_BODY_KINDS.includes(k));
  const excluded = AI_BODY_KINDS.length - canDrop.length >= MIN_KINDS ? canDrop : [];
  const tight = failed.filter((k) => !excluded.includes(k));
  for (const k of tight) scale[k] = smallest;
  return { scale, excluded, tight };
}

/** AI ga beriladigan asosiy turlar */
export const bodyKindsOf = (limits?: DeckLimits): SlideKind[] => (limits?.excluded.length ? AI_BODY_KINDS.filter((k) => !limits.excluded.includes(k)) : AI_BODY_KINDS);
