import { fitSize, type Box, type ChartSpec, type DeckElement } from "../deck.js";

/**
 * Diagrammani oddiy shakllarga yoyadi (brauzerdagi preview va shablon rasmi uchun).
 * .pptx da esa haqiqiy diagramma yoziladi (foydalanuvchi PowerPoint da tahrirlay oladi).
 */
const fmt = (v: number) => (Math.abs(v) >= 1000 ? v.toLocaleString("ru-RU").replace(/[\u00A0\u202F]/g, " ") : String(Math.round(v * 100) / 100).replace(".", ","));

export function expandChart(box: Box, c: ChartSpec): DeckElement[] {
  const out: DeckElement[] = [];
  const label = (lines: string[], b: Box, align: "left" | "center" | "right" = "center", max = c.size, bold = false) =>
    out.push({ kind: "text", ...b, lines, size: fitSize(lines, b.w, b.h, max, 8), color: c.text, font: c.font, align, valign: "middle", ...(bold ? { bold: true } : {}) });

  if (c.type === "pie") {
    const total = c.values.reduce((a, v) => a + Math.max(0, v), 0) || 1;
    const d = Math.min(box.h, box.w * 0.5);
    const cx = box.x + d / 2;
    const cy = box.y + box.h / 2;
    let start = -Math.PI / 2;
    c.values.forEach((v, i) => {
      const sweep = (Math.max(0, v) / total) * Math.PI * 2;
      if (sweep <= 0) return;
      const steps = Math.max(2, Math.ceil(sweep / 0.12));
      const pts: [number, number][] = [[0.5, 0.5]];
      for (let s = 0; s <= steps; s++) {
        const a = start + (sweep * s) / steps;
        pts.push([0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a)]);
      }
      out.push({ kind: "poly", x: cx - d / 2, y: cy - d / 2, w: d, h: d, points: pts, fill: c.colors[i % c.colors.length]!, role: "chart", item: (i % c.colors.length) + 1 });
      start += sweep;
    });
    const legend = { x: box.x + d + 0.3, y: box.y, w: box.w - d - 0.3, h: box.h };
    const rowH = Math.min(0.6, legend.h / Math.max(1, c.labels.length));
    const top = legend.y + (legend.h - rowH * c.labels.length) / 2;
    c.labels.forEach((l, i) => {
      const y = top + i * rowH;
      out.push({ kind: "rect", x: legend.x, y: y + rowH * 0.3, w: rowH * 0.4, h: rowH * 0.4, fill: c.colors[i % c.colors.length]!, radius: 0.04, role: "chart", item: (i % c.colors.length) + 1 });
      const pct = Math.round((Math.max(0, c.values[i] ?? 0) / total) * 100);
      label([`${l} — ${pct}%`], { x: legend.x + rowH * 0.6, y, w: legend.w - rowH * 0.6, h: rowH }, "left");
    });
    return out;
  }

  const max = Math.max(0, ...c.values);
  const min = Math.min(0, ...c.values);
  const span = max - min || 1;
  const axisW = 0.15;
  const plot = { x: box.x + axisW, y: box.y + 0.35, w: box.w - axisW, h: box.h - 0.35 - 0.6 };
  const zeroY = plot.y + plot.h * (max / span);
  const yOf = (v: number) => plot.y + plot.h * ((max - v) / span);
  out.push({ kind: "line", x: plot.x, y: zeroY, w: plot.w, h: 0, color: c.grid, width: 1 });
  const n = c.values.length;
  const slot = plot.w / Math.max(1, n);
  c.values.forEach((v, i) => {
    const cx = plot.x + slot * (i + 0.5);
    const valueText = `${fmt(v)}${c.unit === "%" ? "%" : ""}`;
    if (c.type === "bar") {
      const bw = slot * 0.6;
      const top = Math.min(yOf(v), zeroY);
      out.push({ kind: "rect", x: cx - bw / 2, y: top, w: bw, h: Math.max(0.02, Math.abs(zeroY - yOf(v))), fill: c.colors[0]!, radius: 0.03, role: "chart", item: 1 });
      label([valueText], { x: cx - slot / 2, y: top - 0.34, w: slot, h: 0.32 }, "center", c.size, true);
    } else {
      const next = c.values[i + 1];
      if (next !== undefined) {
        const x2 = plot.x + slot * (i + 1.5);
        const [y1, y2] = [yOf(v), yOf(next)];
        out.push({ kind: "line", x: cx, y: Math.min(y1, y2), w: x2 - cx, h: Math.abs(y2 - y1), color: c.colors[0]!, width: 2.5, ...(y2 < y1 ? { flipV: true } : {}), role: "chart", item: 1 });
      }
      out.push({ kind: "ellipse", x: cx - 0.07, y: yOf(v) - 0.07, w: 0.14, h: 0.14, fill: c.colors[0]!, role: "chart", item: 1 });
      label([valueText], { x: cx - slot / 2, y: yOf(v) - 0.38, w: slot, h: 0.3 }, "center", c.size - 2);
    }
    label([c.labels[i] ?? ""], { x: cx - slot / 2, y: plot.y + plot.h + 0.05, w: slot, h: 0.55 }, "center", c.size - 1);
  });
  if (c.unit && c.unit !== "%") label([c.unit], { x: box.x, y: box.y, w: 2, h: 0.3 }, "left", c.size - 2);
  return out;
}
