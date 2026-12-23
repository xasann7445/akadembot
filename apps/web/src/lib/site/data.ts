import type { TemplateDto } from "@akadembot/shared";

/** /api/public/catalog javobi (apps/api/src/routes/public.ts). */
export interface PublicPrices {
  presentation: number;
  essayBase: number;
  essayBaseWords: number;
  essayStepWords: number;
  essayStepPrice: number;
  referatBase: number;
  referatBasePages: number;
  referatPagePrice: number;
  summaryShort: number;
  summaryMedium: number;
  summaryDetailed: number;
}
export interface Catalog {
  templates: TemplateDto[];
  prices: PublicPrices;
}

const API = process.env.API_URL || "http://127.0.0.1:4000";

/** Standart narxlar (API javob bermasa; admin paneldagi qiymat ustun, bu faqat zaxira). */
export const FALLBACK_PRICES: PublicPrices = {
  presentation: 3000,
  essayBase: 2000,
  essayBaseWords: 600,
  essayStepWords: 100,
  essayStepPrice: 300,
  referatBase: 4000,
  referatBasePages: 15,
  referatPagePrice: 200,
  summaryShort: 1500,
  summaryMedium: 2500,
  summaryDetailed: 4000,
};

/** Server tomonda, 10 daqiqa keshlanadi. API ishlamasa — null (xato keshlanmaydi). */
export async function getCatalog(): Promise<Catalog | null> {
  try {
    const res = await fetch(`${API}/api/public/catalog`, { next: { revalidate: 600 }, signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    return (await res.json()) as Catalog;
  } catch {
    return null;
  }
}

export const som = (n: number) => `${new Intl.NumberFormat("fr-FR").format(n).replace(/\u202f|\u00a0/g, " ")} soʻm`;
