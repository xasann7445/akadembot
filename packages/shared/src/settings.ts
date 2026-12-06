/**
 * Admin paneldan oʻzgartiriladigan sozlamalar. Bu yerdagi qiymatlar faqat
 * boshlangʻich holat: bazadagi qiymat ustun turadi. Summalar butun soʻmda.
 */
export const DEFAULT_SETTINGS = {
  "signup.bonus": 3000,
  "price.presentation.standard": 3000,
  "price.presentation.premium": 6000,
  "price.essay.base": 2000,
  "price.essay.baseWords": 600,
  "price.essay.stepWords": 100,
  "price.essay.stepPrice": 300,
  "price.referat.base": 3000,
  "price.referat.basePages": 15,
  "price.referat.pagePrice": 200,
  "price.summary.short": 1500,
  "price.summary.medium": 2500,
  "price.summary.detailed": 4000,
  "referral.inviterBonus": 1500,
  "referral.percent": 20,
  "referral.months": 12,
  /** AI xarajatini soʻmga aylantirish kursi (1 USD) */
  "fx.usdUzs": 12800,
} as const;

export type SettingKey = keyof typeof DEFAULT_SETTINGS;
export type Settings = Record<SettingKey, number>;
export const SETTING_KEYS = Object.keys(DEFAULT_SETTINGS) as SettingKey[];
