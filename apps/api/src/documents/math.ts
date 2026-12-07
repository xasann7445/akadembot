import { mathjax } from "mathjax-full/js/mathjax.js";
import { TeX } from "mathjax-full/js/input/tex.js";
import { SVG } from "mathjax-full/js/output/svg.js";
import { liteAdaptor } from "mathjax-full/js/adaptors/liteAdaptor.js";
import { RegisterHTMLHandler } from "mathjax-full/js/handlers/html.js";
import { AllPackages } from "mathjax-full/js/input/tex/AllPackages.js";
import sharp from "sharp";
import type { MathImage, TypedDeck } from "@akadembot/shared";

/**
 * Formulalar: LaTeX → SVG (MathJax, serverda). SVG taqdimot maʼlumotiga saqlanadi (brauzer preview),
 * .pptx ga esa PNG koʻrinishida qoʻyiladi (PowerPoint va LibreOffice bir xil koʻrsatadi).
 */
const adaptor = liteAdaptor();
RegisterHTMLHandler(adaptor);
// Tashqi fayl yuklaydigan paketlar ishlatilmaydi.
const packages = AllPackages.filter((p) => !["bussproofs", "require", "autoload", "html", "configmacros"].includes(p));
const doc = mathjax.document("", { InputJax: new TeX({ packages }), OutputJax: new SVG({ fontCache: "none" }) });

const cache = new Map<string, MathImage | null>();

/** LaTeX ni SVG ga aylantiradi; xato boʻlsa (notanish buyruq, qavs yopilmagan) null. */
export function texToSvg(tex: string): MathImage | null {
  const key = tex.trim();
  if (!key || key.length > 400) return null;
  if (cache.has(key)) return cache.get(key)!;
  let result: MathImage | null = null;
  try {
    const node = doc.convert(key.replace(/^\$+|\$+$/g, ""), { display: true });
    const svg = adaptor.innerHTML(node);
    if (!/data-mjx-error|merror/.test(svg)) {
      const w = Number(/width="([\d.]+)ex"/.exec(svg)?.[1]);
      const h = Number(/height="([\d.]+)ex"/.exec(svg)?.[1]);
      if (w > 0 && h > 0) result = { svg, w, h };
    }
  } catch {
    result = null;
  }
  if (cache.size > 2000) cache.clear();
  cache.set(key, result);
  return result;
}

/** Formula toʻgʻri yozilganmi (AI javobini tekshirish uchun). */
export const texOk = (tex: string): boolean => texToSvg(tex) !== null;

/** Taqdimotdagi barcha formulalarni yasab, deck.math ga yozadi. */
export function attachMath(deck: TypedDeck): TypedDeck {
  const math: Record<string, MathImage> = {};
  const add = (tex: unknown) => {
    if (typeof tex !== "string" || !tex.trim() || math[tex]) return;
    const img = texToSvg(tex);
    if (img) math[tex] = img;
  };
  for (const s of deck.slides) {
    if (s.kind === "formula") {
      add(s.data.formula);
      for (const v of (s.data.variables as { symbol?: unknown }[] | undefined) ?? []) add(v.symbol);
    }
    if (s.kind === "solution_steps") for (const step of (s.data.steps as { math?: unknown }[] | undefined) ?? []) add(step.math);
  }
  return { ...deck, math };
}

/** Rangli PNG (pptx uchun): qutining kengligiga mos aniqlik. */
export async function mathPng(img: MathImage, color: string, widthInches: number): Promise<Buffer> {
  const svg = img.svg.replace(/currentColor/g, `#${color}`);
  const px = Math.max(200, Math.min(3000, Math.round(widthInches * 300)));
  return sharp(Buffer.from(svg), { density: 600 }).resize({ width: px }).png().toBuffer();
}
