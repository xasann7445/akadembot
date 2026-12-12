import { SLIDE_H, SLIDE_W, charsPerLine, type DeckElement, type SlideLayout } from "../deck.js";
import { expandChart } from "./chart.js";

/**
 * Maketni mustaqil SVG matniga aylantiradi (serverda shablon rasmi va sinov uchun: sharp/librsvg).
 * Matn qoʻlda qatorlarga boʻlinadi (librsvg foreignObject ni chizmaydi).
 */
export interface SvgOptions {
  /** Bezak rasmi (picture) uchun data: URL yoki null */
  asset?: (asset: string) => string | null;
  /** Formula SVG si (rangi bilan) */
  math?: (tex: string, color: string) => string | null;
  /** 1 duym necha piksel */
  scale?: number;
  /** Eski taqdimotlardagi slayd rasmi (URL); yoʻq boʻlsa rangli joy */
  image?: string | null;
  /** true: kenglik/balandlik atributlarisiz (konteynerga moslashadi) */
  fluid?: boolean;
  /** true: id li elementlar `data-eid` bilan oʻraladi (tahrirlagich) */
  ids?: boolean;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function wrapLine(text: string, perLine: number): string[] {
  const out: string[] = [];
  let cur = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (cur && (cur + " " + word).length > perLine) {
      out.push(cur);
      cur = word;
    } else cur = cur ? `${cur} ${word}` : word;
    while (cur.length > perLine) {
      out.push(cur.slice(0, perLine));
      cur = cur.slice(perLine);
    }
  }
  if (cur) out.push(cur);
  return out.length ? out : [""];
}

/** Rolli element (admin rangini oʻzgartiradi) `data-role`/`data-item` bilan oʻraladi: preview da bosilganini topish uchun. */
function element(el: DeckElement, K: number, o: SvgOptions): string {
  let svg = shape(el, K, o);
  if (svg && el.role && el.kind !== "chart") svg = `<g data-role="${el.role}"${el.item ? ` data-item="${el.item}"` : ""}>${svg}</g>`;
  return svg && o.ids && el.id ? `<g data-eid="${esc(el.id)}">${svg}</g>` : svg;
}

function shape(el: DeckElement, K: number, o: SvgOptions): string {
  const x = el.x * K;
  const y = el.y * K;
  const w = el.w * K;
  const h = el.h * K;
  switch (el.kind) {
    case "rect":
    case "ellipse": {
      const stroke = el.stroke ? ` stroke="#${el.stroke.color}" stroke-width="${(el.stroke.width / 72) * K}"` : "";
      const op = ` fill-opacity="${1 - (el.transparency ?? 0) / 100}"`;
      return el.kind === "rect"
        ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${(el.radius ?? 0) * K}" fill="#${el.fill}"${op}${stroke}/>`
        : `<ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w / 2}" ry="${h / 2}" fill="#${el.fill}"${op}${stroke}/>`;
    }
    case "line": {
      const [y1, y2] = el.flipV ? [y + h, y] : [y, y + h];
      const head = (fx: number, fy: number, tx: number, ty: number) => {
        const a = Math.atan2(ty - fy, tx - fx);
        const s = Math.max(6, el.width * 3) * (K / 72);
        return `<path d="M${tx} ${ty}L${tx - s * Math.cos(a - 0.45)} ${ty - s * Math.sin(a - 0.45)}L${tx - s * Math.cos(a + 0.45)} ${ty - s * Math.sin(a + 0.45)}z" fill="#${el.color}"/>`;
      };
      return (
        `<line x1="${x}" y1="${y1}" x2="${x + w}" y2="${y2}" stroke="#${el.color}" stroke-width="${(el.width / 72) * K}"${el.dash ? ` stroke-dasharray="${K * 0.08} ${K * 0.06}"` : ""}/>` +
        (el.arrow === "end" || el.arrow === "both" ? head(x, y1, x + w, y2) : "") +
        (el.arrow === "start" || el.arrow === "both" ? head(x + w, y2, x, y1) : "")
      );
    }
    case "poly":
      return `<polygon points="${el.points.map(([px, py]) => `${x + px * w},${y + py * h}`).join(" ")}" fill="#${el.fill}" fill-opacity="${1 - (el.transparency ?? 0) / 100}"/>`;
    case "picture": {
      const href = o.asset?.(el.asset);
      return href ? `<image x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="none" href="${esc(href)}"/>` : "";
    }
    case "image":
      return o.image ? `<image x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" href="${esc(o.image)}"/>` : `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#888888" fill-opacity="0.25"/>`;
    case "math": {
      const svg = o.math?.(el.tex, el.color);
      return svg ? `<image x="${x}" y="${y}" width="${w}" height="${h}" href="data:image/svg+xml;base64,${toBase64(svg)}"/>` : "";
    }
    case "chart":
      return expandChart(el, el.chart)
        .map((e) => element(e, K, o))
        .join("");
    case "text": {
      const size = el.size * (K / 72);
      const per = charsPerLine(el.w, el.size, el.bullet);
      const lines = el.lines.flatMap((l, i) => wrapLine(l, per).map((t, j) => ({ t, first: j === 0, gap: j === 0 && i > 0 })));
      const lineH = size * 1.22;
      const total = lines.length * lineH + lines.filter((l) => l.gap).length * size * 0.4;
      const top = el.valign === "middle" ? y + (h - total) / 2 : el.valign === "bottom" ? y + h - total : y;
      const anchor = el.align === "center" ? "middle" : el.align === "right" ? "end" : "start";
      const indent = el.bullet ? size * 1.1 : 0;
      const tx = el.align === "center" ? x + w / 2 : el.align === "right" ? x + w : x + 2 + indent;
      let cy = top;
      return lines
        .map((l) => {
          if (l.gap) cy += size * 0.4;
          cy += lineH;
          const bullet = el.bullet && l.first ? `<circle data-role="bullet"${el.item ? ` data-item="${el.item}"` : ""} cx="${x + 2 + size * 0.3}" cy="${cy - size * 0.35}" r="${size * 0.13}" fill="#${el.bulletColor ?? el.color}"/><circle data-role="bullet"${el.item ? ` data-item="${el.item}"` : ""} cx="${x + 2 + size * 0.3}" cy="${cy - size * 0.35}" r="${size * 0.4}" fill="#000000" fill-opacity="0"/>` : "";
          return `${bullet}<text x="${tx}" y="${cy - lineH * 0.22}" font-family="${esc(el.font)}, Arial, sans-serif" font-size="${size}" font-weight="${el.bold ? 700 : 400}"${el.italic ? ' font-style="italic"' : ""} fill="#${el.color}" text-anchor="${anchor}" xml:space="preserve">${esc(l.t)}</text>`;
        })
        .join("");
    }
  }
}

const toBase64 = (s: string): string => {
  const g = globalThis as { Buffer?: { from(s: string, e: string): { toString(e: string): string } }; btoa?: (s: string) => string };
  if (g.Buffer) return g.Buffer.from(s, "utf8").toString("base64");
  return g.btoa!(unescape(encodeURIComponent(s)));
};

export function layoutToSvg(layout: SlideLayout, o: SvgOptions = {}): string {
  const K = o.scale ?? 96;
  const body = layout.elements.map((el) => element(el, K, o)).join("");
  const size = o.fluid ? `style="display:block;width:100%;height:auto"` : `width="${SLIDE_W * K}" height="${SLIDE_H * K}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" ${size} viewBox="0 0 ${SLIDE_W * K} ${SLIDE_H * K}"><rect width="100%" height="100%" fill="#${layout.background}"/>${body}</svg>`;
}
