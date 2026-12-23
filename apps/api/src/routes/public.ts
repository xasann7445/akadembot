import { Router } from "express";
import type { TemplateDto } from "@akadembot/shared";
import type { Db } from "../db.js";
import { getSettings } from "../lib/settings.js";
import { toPublicDto, visibleTemplates } from "../templates/themes.js";

/** Ochiq sayt (SEO) uchun: sessiyasiz oʻqiladigan faqat-oʻqish maʼlumotlari. Maxfiy narsa yoʻq. */
export function publicRoutes(db: Db) {
  const router = Router();

  router.get("/public/catalog", async (_req, res) => {
    const [list, s] = await Promise.all([visibleTemplates(db), getSettings(db)]);
    res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=3600");
    res.json({
      templates: list.map((x) => toPublicDto(x.row, x.theme)) satisfies TemplateDto[],
      prices: {
        presentation: s["price.presentation"],
        essayBase: s["price.essay.base"],
        essayBaseWords: s["price.essay.baseWords"],
        essayStepWords: s["price.essay.stepWords"],
        essayStepPrice: s["price.essay.stepPrice"],
        referatBase: s["price.referat.base"],
        referatBasePages: s["price.referat.basePages"],
        referatPagePrice: s["price.referat.pagePrice"],
        summaryShort: s["price.summary.short"],
        summaryMedium: s["price.summary.medium"],
        summaryDetailed: s["price.summary.detailed"],
      },
    });
  });

  return router;
}
