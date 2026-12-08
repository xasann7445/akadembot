import { layoutToSvg, renderDeckSlide, type AnyDeck } from "@akadembot/shared";
import { texToSvg } from "./math.js";
import { assetDataUrl } from "./pptx.js";

/** Bitta slaydning SVG si (admin namunasi, shablon koʻrinishi): bezak rasmlari va formulalar bilan. */
export function slideSvg(deck: AnyDeck, index: number, scale = 72): string {
  return layoutToSvg(renderDeckSlide(deck, index), {
    scale,
    asset: assetDataUrl,
    math: (tex, color) => texToSvg(tex)?.svg.replace(/currentColor/g, `#${color}`) ?? null,
  });
}
