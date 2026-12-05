export const LOCALES = ["uz", "ru", "en"] as const;
export type Locale = (typeof LOCALES)[number];

/** Uch tildagi matn. */
export type L = Record<Locale, string>;
export const l = (uz: string, ru: string, en: string): L => ({ uz, ru, en });

export const THEMES = ["light", "dark", "system"] as const;
export type Theme = (typeof THEMES)[number];

/** 12500 -> "12 500" */
export function formatSom(amount: number): string {
  return Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}
