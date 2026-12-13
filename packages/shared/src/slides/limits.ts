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
/** Admin oʻchira olmaydigan (majburiy) turlar: taqdimot tuzilmasi ularga tayanadi */
export const LOCKED_KINDS: readonly SlideKind[] = FRAME_KINDS;
/** Kamida shuncha asosiy tur yoqiq qolishi shart */
export const MIN_ENABLED_KINDS = 6;

/** Admin oʻchirgan turlarni tozalaydi: faqat asosiy (qulflanmagan) turlar, takrorsiz. */
export const cleanDisabledKinds = (v: unknown): SlideKind[] =>
  Array.isArray(v) ? AI_BODY_KINDS.filter((k) => v.includes(k)) : [];

/** Oʻchirilganlar chegaradan keyin ham kamida MIN_ENABLED_KINDS ta asosiy tur qoldiradimi */
export const enoughKinds = (disabled: readonly SlideKind[]): boolean => AI_BODY_KINDS.length - disabled.length >= MIN_ENABLED_KINDS;

/** Limitlarga admin oʻchirgan turlarni qoʻshadi (AI ga berilmaydi). Mavjud taqdimotlar chizilishiga taʼsir qilmaydi. */
export function withDisabled(limits: DeckLimits, disabled: readonly SlideKind[]): DeckLimits {
  if (!disabled.length) return limits;
  const excluded = [...new Set([...limits.excluded, ...disabled])];
  return { ...limits, excluded, tight: limits.tight.filter((k) => !excluded.includes(k)) };
}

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
  /** Shu shablonda admin oʻchirgan turlar: umumiy limit hisobiga shu shablon kirmaydi (AI roʻyxatiga taʼsir qilmaydi) */
  off?: SlideKind[];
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
  const off = cleanDisabledKinds(theme.design?.disabledTypes);
  for (const kind of [...FRAME_KINDS, ...AI_BODY_KINDS]) {
    if (off.includes(kind)) continue;
    const s = LIMIT_SCALES.find((v) => fitsAt(theme, kind, v));
    if (s === undefined) failed.push(kind);
    else if (s < 1) scale[kind] = s;
  }
  const smallest = LIMIT_SCALES[LIMIT_SCALES.length - 1]!;
  const canDrop = failed.filter((k) => AI_BODY_KINDS.includes(k));
  const excluded = AI_BODY_KINDS.length - canDrop.length >= MIN_KINDS ? canDrop : [];
  const tight = failed.filter((k) => !excluded.includes(k));
  for (const k of tight) scale[k] = smallest;
  return { scale, excluded, tight, ...(off.length ? { off } : {}) };
}

/** AI ga beriladigan asosiy turlar */
export const bodyKindsOf = (limits?: DeckLimits): SlideKind[] => (limits?.excluded.length ? AI_BODY_KINDS.filter((k) => !limits.excluded.includes(k)) : AI_BODY_KINDS);

/**
 * Hamma berilgan shablonga birdan sigʻadigan umumiy limitlar: har tur uchun eng kichik koeffitsient,
 * birorta shablonda ishlatilmaydigan tur umumiy ham ishlatilmaydi (turlar juda kam qolmasa).
 * Shablon tanlanmasdan matn yozilganda AI shu limit bilan yozadi; keyin qaysi shablonga sigʻmasligi
 * almashtirishda ogohlantirish boʻlib chiqadi.
 */
export function commonLimits(list: DeckLimits[]): DeckLimits {
  if (list.length === 0) return FULL_LIMITS;
  if (list.length === 1) return list[0]!;
  const smallest = LIMIT_SCALES[LIMIT_SCALES.length - 1]!;
  const union = new Set(list.flatMap((l) => l.excluded));
  const common = AI_BODY_KINDS.filter((k) => list.every((l) => l.excluded.includes(k)));
  const dropped = AI_BODY_KINDS.length - union.size >= MIN_KINDS ? [...union] : common;
  const scale: DeckLimits["scale"] = {};
  const tight = new Set(list.flatMap((l) => l.tight));
  for (const kind of [...FRAME_KINDS, ...AI_BODY_KINDS]) {
    if (dropped.includes(kind)) continue;
    // Boshqa shablonda tashlangan, lekin bu yerda ishlatiladigan tur: eng kichik limit bilan
    // Shu turni oʻchirgan shablon hisobga olinmaydi (hammasi oʻchirgan boʻlsa — hammasi)
    const rel = list.filter((l) => !l.off?.includes(kind));
    const use = rel.length ? rel : list;
    const s = use.some((l) => l.excluded.includes(kind)) ? smallest : Math.min(...use.map((l) => l.scale[kind] ?? 1));
    if (s < 1) scale[kind] = s;
    if (use.some((l) => l.excluded.includes(kind))) tight.add(kind);
  }
  return { scale, excluded: dropped, tight: [...tight].filter((k) => !dropped.includes(k)) };
}
