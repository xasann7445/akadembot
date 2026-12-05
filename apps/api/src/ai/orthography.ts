/**
 * Oʻzbek lotin imlosi: o/g dan keyingi apostrof "ʻ" (U+02BB), qolgan joyda
 * tutuq belgisi "ʼ" (U+02BC). Bir tirnoqqa olingan soʻz «…» ga aylanadi,
 * aks holda tirnoqlar tutuq belgisiga aylanib qolardi.
 */
const QUOTED = /(?<![\p{L}\p{N}])['‘]((?:[^'‘’\n]|(?<=\p{L})['‘’](?=\p{L}))+?)['’](?!\p{L})/gu;
const AFTER_OG = /(?<=[oOgG])['`´‘’ʼ]/g;
// o/g dan keyingilari yuqorida almashib boʻlgan.
const OTHER = /['`´‘’]/g;
/** Havolalarga tegilmaydi. */
const URL_PART = /(https?:\/\/\S+)/;

const fix = (text: string) => text.replace(QUOTED, "«$1»").replace(AFTER_OG, "ʻ").replace(OTHER, "ʼ");

export function normalizeUzbek(text: string): string {
  return text
    .split(URL_PART)
    .map((part, i) => (i % 2 ? part : fix(part)))
    .join("");
}

/** Faqat lotin yozuvidagi oʻzbekcha hujjatlarga (kirillda bu belgilar yoʻq). */
export const orthography = (language: string) => (text: string) =>
  language === "uz" || language === "uz-new" ? normalizeUzbek(text) : text;
