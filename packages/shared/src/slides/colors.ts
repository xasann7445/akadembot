/**
 * Admin bergan element ranglari (PowerPoint dagidek): render oxirida rol boʻyicha qoʻllanadi, shuning uchun
 * preview (SVG), .pptx va PDF bir xil. Kalit: "rol" (shu turdagi hamma element) yoki "rol.N" (faqat N-karta).
 */
import type { DeckElement } from "../deck.js";
import type { ColorMap } from "../templates.js";
import { readableOn } from "./color.js";

const HEX = /^[0-9A-F]{6}$/i;

/** Element uchun admin rangi: avval "rol.N", keyin "rol" */
export function colorFor(map: ColorMap | undefined, role: string | undefined, item?: number): string | undefined {
  if (!map || !role) return undefined;
  const c = (item ? map[`${role}.${item}`] : undefined) ?? map[role];
  return c && HEX.test(c) ? c.toUpperCase() : undefined;
}

/** Bosilgan element roli → tanlanadigan rol (jadval sarlavhasi matni — jadval) */
export const pickRole = (role: string): string => (role === "tableHead" ? "table" : role);

/**
 * Ranglarni qoʻllaydi (joyida). Doira yoki jadval sarlavhasi rangi oʻzgarib, ichidagi matnga rang berilmagan boʻlsa,
 * matn yangi fonda oʻqiladigan rangga oʻtadi.
 */
export function applyColors(elements: DeckElement[], map: ColorMap | undefined): void {
  if (!map || Object.keys(map).length === 0) return;
  const badgeFill = new Map<number | undefined, string>();
  let tableFill: string | undefined;
  for (const e of elements) {
    const c = colorFor(map, e.role, e.item);
    switch (e.kind) {
      case "rect":
      case "ellipse":
      case "poly":
        if (c) {
          e.fill = c;
          if (e.role === "badge") badgeFill.set(e.item, c);
          if (e.role === "table") tableFill = c;
        }
        // Hoshiyali (fonsiz) karta: hoshiya rangi
        if (e.kind === "rect" && e.stroke && e.role === "divider" && c) e.stroke = { ...e.stroke, color: c };
        break;
      case "line":
        if (c) e.color = c;
        break;
      case "text": {
        if (c) e.color = c;
        else if (e.role === "badgeText" && badgeFill.has(e.item)) e.color = readableOn(badgeFill.get(e.item)!);
        else if (e.role === "tableHead" && tableFill) e.color = readableOn(tableFill);
        const bullet = e.bullet ? colorFor(map, "bullet", e.item) : undefined;
        if (bullet) e.bulletColor = bullet;
        break;
      }
      case "chart":
        e.chart = { ...e.chart, colors: e.chart.colors.map((x, i) => colorFor(map, "chart", i + 1) ?? x) };
        break;
      default:
        break;
    }
  }
}
