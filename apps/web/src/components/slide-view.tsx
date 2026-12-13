"use client";

import { useMemo } from "react";
import { isTypedDeck, layoutToSvg, renderDeckSlide, slideTitle, type AnyDeck, type SlideLayout } from "@akadembot/shared";

/** Shablon rasmi ("@<id>/<fayl>") API orqali; avvalgi ichki shablonlar rasmi endi yoʻq (eski natijada chizilmaydi). */
export const assetUrl = (asset: string) => {
  if (!asset.startsWith("@")) return null;
  const [id, file] = asset.slice(1).split("/");
  return `/api/templates/${id}/asset/${file}`;
};

/**
 * Slayd: serverdagi .pptx bilan bir xil maket (umumiy renderer), SVG koʻrinishida.
 * Yangi (turli) va eski (layout) taqdimotlarning ikkalasi ham chiziladi. Matnlar SVG ichida ekranlangan.
 */
export function SlideView({ deck, index, imageUrl, label, layout, ids }: { deck: AnyDeck; index: number; imageUrl?: string | null; label?: string; layout?: SlideLayout; ids?: boolean }) {
  const svg = useMemo(() => {
    const math = isTypedDeck(deck) ? (deck.math ?? {}) : {};
    return layoutToSvg(layout ?? renderDeckSlide(deck, index), {
      ids,
      scale: 72,
      fluid: true,
      asset: assetUrl,
      image: imageUrl ?? null,
      math: (tex, color) => math[tex]?.svg.replace(/currentColor/g, `#${color}`) ?? null,
    });
  }, [deck, index, imageUrl, layout, ids]);
  return <div role="img" aria-label={label ?? slideTitle(deck, index)} className="block w-full" dangerouslySetInnerHTML={{ __html: svg }} />;
}
