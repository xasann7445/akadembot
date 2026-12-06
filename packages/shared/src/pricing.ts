import type { ServiceId } from "./services.js";
import type { Settings } from "./settings.js";

/** Narx formulasi: brauzer va server aynan shu funksiyani ishlatadi. */
export function calcPrice(service: ServiceId, answers: Record<string, unknown>, s: Settings): number {
  switch (service) {
    case "presentation":
      return answers.tier === "premium" ? s["price.presentation.premium"] : s["price.presentation.standard"];
    case "essay": {
      const words = Number(answers.words) || 0;
      const extra = Math.ceil(Math.max(0, words - s["price.essay.baseWords"]) / Math.max(1, s["price.essay.stepWords"]));
      return s["price.essay.base"] + extra * s["price.essay.stepPrice"];
    }
    case "referat":
    case "independent": {
      const pages = Number(answers.pages) || 0;
      return s["price.referat.base"] + Math.max(0, pages - s["price.referat.basePages"]) * s["price.referat.pagePrice"];
    }
    case "summary": {
      const size = answers.size === "short" || answers.size === "detailed" ? answers.size : "medium";
      return s[`price.summary.${size}`];
    }
    default:
      throw new Error(`Narx qoidasi yoʻq: ${service}`);
  }
}
