/**
 * Admin paneldan oʻzgartiriladigan sozlamalar. Bu yerdagi qiymatlar faqat
 * boshlangʻich holat: bazadagi qiymat ustun turadi. Summalar butun soʻmda.
 */
export const DEFAULT_SETTINGS = {
  "signup.bonus": 3000,
  "price.presentation.standard": 3000,
  "price.essay.base": 2000,
  "price.essay.baseWords": 600,
  "price.essay.stepWords": 100,
  "price.essay.stepPrice": 300,
  "price.referat.base": 3000,
  "price.referat.basePages": 15,
  "price.referat.pagePrice": 200,
} as const;

export type SettingKey = keyof typeof DEFAULT_SETTINGS;
