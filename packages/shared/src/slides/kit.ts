import { MIN_FONT, SLIDE_H, SLIDE_W, charsPerLine, textHeight, type Box, type ChartSpec, type DeckElement } from "../deck.js";

/** pptx matn qutisining ichki chekinishi (yuqori + past 2 pt) va kichik zaxira. */
const PAD = 0.05;
export const fitsInBox = (lines: string[], w: number, h: number, size: number, bullet = false): boolean => textHeight(lines, w, size, bullet) <= h - PAD + 1e-6;

/**
 * Maket yigʻuvchisi: hamma oʻlcham xavfsiz hududga (area) nisbatan foizda hisoblanadi,
 * matn esa qutiga sigʻadigan eng katta shriftda (minimal shriftdan kichik emas) yoziladi.
 */
export interface Palette {
  bg: string;
  surface: string;
  title: string;
  text: string;
  accent: string;
  accent2: string;
  onAccent: string;
  /** Ikkinchi darajali matn (izoh, sana) */
  muted: string;
  /** Ingichka chiziqlar, hoshiyalar */
  line: string;
}

export interface TextOptions {
  max: number;
  min?: number;
  bold?: boolean;
  italic?: boolean;
  color?: string;
  font?: string;
  align?: "left" | "center" | "right";
  valign?: "top" | "middle" | "bottom";
  bullet?: boolean;
  mono?: boolean;
  /** Sigʻmasa ogohlantirishda koʻrinadigan nom */
  label?: string;
}

export interface MathSize {
  /** MathJax oʻlchami (ex) */
  w: number;
  h: number;
}

/** Kichik belgilar (raqam doirasi, sahifa raqami): ogohlantirish berilmaydi. */
const QUIET = new Set(["badge", "mark", "page", "lang"]);

export const inset = (b: Box, dx: number, dy = dx): Box => ({ x: b.x + dx, y: b.y + dy, w: Math.max(0.05, b.w - 2 * dx), h: Math.max(0.05, b.h - 2 * dy) });

/** Qutini n ta ustunga boʻladi (gap — oraliq). */
export function cols(b: Box, n: number, gap: number, weights?: number[]): Box[] {
  const ws = weights ?? Array.from({ length: n }, () => 1);
  const total = ws.reduce((a, c) => a + c, 0);
  const free = b.w - gap * (n - 1);
  let x = b.x;
  return ws.map((wt) => {
    const w = (free * wt) / total;
    const out = { x, y: b.y, w, h: b.h };
    x += w + gap;
    return out;
  });
}

/** Qutini n ta qatorga boʻladi. */
export function rows(b: Box, n: number, gap: number, weights?: number[]): Box[] {
  const ws = weights ?? Array.from({ length: n }, () => 1);
  const total = ws.reduce((a, c) => a + c, 0);
  const free = b.h - gap * (n - 1);
  let y = b.y;
  return ws.map((wt) => {
    const h = (free * wt) / total;
    const out = { x: b.x, y, w: b.w, h };
    y += h + gap;
    return out;
  });
}

/** Panjara: n ta element, `columns` ustun; oxirgi qatordagi kam element markazga suriladi (boʻsh karta qolmaydi). */
export function grid(b: Box, n: number, columns: number, gapX: number, gapY = gapX): Box[] {
  const c = Math.max(1, Math.min(columns, n));
  const r = Math.ceil(n / c);
  const cellW = (b.w - gapX * (c - 1)) / c;
  const cellH = (b.h - gapY * (r - 1)) / r;
  const out: Box[] = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / c);
    const inRow = row === r - 1 ? n - row * c : c;
    const offset = ((c - inRow) * (cellW + gapX)) / 2;
    out.push({ x: b.x + offset + (i % c) * (cellW + gapX), y: b.y + row * (cellH + gapY), w: cellW, h: cellH });
  }
  return out;
}

/** Matn kengligi baholanadigan kenglik: qalin va monospace harflar kengroq. */
/** Eng uzun soʻz uzunligi (kodda hisobga olinmaydi). */
const longestWord = (lines: string[]) => Math.max(0, ...lines.flatMap((l) => l.split(/\s+/).map((x) => x.length)));

/** Matn sigʻadi va eng uzun soʻz ham zaxira bilan sigʻadi: aks holda PowerPoint soʻzni oʻrtasidan boʻladi ("Salomatli-k"). */
const fitsText = (lines: string[], w: number, h: number, size: number, o: { bullet?: boolean; mono?: boolean }) =>
  fitsInBox(lines, w, h, size, o.bullet) && (o.mono || longestWord(lines) <= charsPerLine(w, size, o.bullet) * 0.85);

const widthFor = (w: number, o: { bold?: boolean; mono?: boolean }) => w / ((o.bold ? 1.08 : 1) * (o.mono ? 1.12 : 1));

export class Kit {
  readonly elements: DeckElement[] = [];
  readonly warnings: string[] = [];

  constructor(
    readonly p: Palette,
    readonly fonts: { head: string; body: string; mono: string },
    /** Xavfsiz hudud (duym) */
    readonly area: Box,
    private readonly mathSize: (tex: string) => MathSize | undefined = () => undefined,
    /** Fondagi mayda bezaklar (belgi, rasmcha): sarlavha ularning ustiga tushmaydi */
    private readonly obstacles: readonly Box[] = [],
  ) {}

  rect(b: Box, fill: string, extra: { radius?: number; transparency?: number; stroke?: { color: string; width: number } } = {}) {
    this.elements.push({ kind: "rect", ...b, fill, ...extra });
  }

  ellipse(b: Box, fill: string, extra: { transparency?: number; stroke?: { color: string; width: number } } = {}) {
    this.elements.push({ kind: "ellipse", ...b, fill, ...extra });
  }

  /** (x1, y1) → (x2, y2) chiziq yoki strelka. */
  line(x1: number, y1: number, x2: number, y2: number, color: string, width = 1.5, extra: { arrow?: "end" | "both"; dash?: boolean } = {}) {
    // Quti chapdan oʻngga yoziladi; chiziq teskari boʻlsa nuqtalar almashadi va strelka boshiga oʻtadi.
    let arrow: "start" | "end" | "both" | undefined = extra.arrow;
    if (x2 < x1 || (x2 === x1 && y2 < y1)) {
      [x1, y1, x2, y2] = [x2, y2, x1, y1];
      if (arrow === "end") arrow = "start";
    }
    this.elements.push({
      kind: "line",
      x: x1,
      y: Math.min(y1, y2),
      w: x2 - x1,
      h: Math.abs(y2 - y1),
      color,
      width,
      ...(y2 < y1 ? { flipV: true } : {}),
      ...(arrow ? { arrow } : {}),
      ...(extra.dash ? { dash: true } : {}),
    });
  }

  poly(b: Box, points: [number, number][], fill: string, transparency?: number) {
    this.elements.push({ kind: "poly", ...b, points, fill, ...(transparency ? { transparency } : {}) });
  }

  /**
   * Matn: qutiga sigʻadigan eng katta shrift (max dan min gacha). Minimal shriftda ham sigʻmasa
   * ogohlantirish yoziladi (limitlarni sozlashda ishlatiladi).
   */
  text(lines: string[], b: Box, o: TextOptions): number {
    // Kod: boshidagi (NBSP) chekinish va boʻsh qatorlar saqlanadi; trim() NBSP ni ham oʻchiradi.
    const clean = o.mono ? lines.map((l) => l.replace(/[ \t]+$/, "") || "\u00A0") : lines.map((l) => l.trim()).filter(Boolean);
    if (clean.length === 0) return 0;
    const min = o.min ?? MIN_FONT;
    const w = widthFor(b.w, o);
    const fits = (size: number) => fitsText(clean, w, b.h, size, o);
    let size = o.max;
    while (size > min && !fits(size)) size -= 1;
    if (!fitsInBox(clean, w, b.h, size, o.bullet) && !QUIET.has(o.label ?? "")) this.warnings.push(`${o.label ?? "text"}: ${clean.join(" | ").slice(0, 40)}… sigʻmadi (${textHeight(clean, w, size, o.bullet).toFixed(2)} > ${b.h.toFixed(2)})`);
    this.elements.push({
      kind: "text",
      ...b,
      lines: clean,
      size,
      color: o.color ?? this.p.text,
      font: o.mono ? this.fonts.mono : (o.font ?? this.fonts.body),
      ...(o.bold ? { bold: true } : {}),
      ...(o.italic ? { italic: true } : {}),
      ...(o.bullet ? { bullet: true } : {}),
      align: o.align ?? "left",
      valign: o.valign ?? "top",
    });
    return size;
  }

  /** Bir nechta matnga umumiy shrift: kartalar bir xil koʻrinsin (eng kichigi tanlanadi). */
  commonSize(texts: { lines: string[]; box: Box; bullet?: boolean; bold?: boolean }[], max: number, min = MIN_FONT): number {
    let size = max;
    const fits = (s: number) => texts.every((t) => t.lines.filter(Boolean).length === 0 || fitsText(t.lines.filter(Boolean), widthFor(t.box.w, t), t.box.h, s, t));
    while (size > min && !fits(size)) size -= 1;
    return size;
  }

  /** Formula: nisbati saqlanadi, quti ichida markazlashadi; shrift ~ size pt. */
  math(tex: string, b: Box, size: number, color = this.p.title, align: "left" | "center" = "center") {
    const m = this.mathSize(tex) ?? { w: Math.max(4, tex.length * 0.9), h: 3 };
    // 1 ex ≈ shriftning yarmi.
    const exIn = (size * 0.5) / 72;
    let w = m.w * exIn;
    let h = m.h * exIn;
    const scale = Math.min(1, b.w / w, b.h / h);
    w *= scale;
    h *= scale;
    const x = align === "center" ? b.x + (b.w - w) / 2 : b.x;
    this.elements.push({ kind: "math", x, y: b.y + (b.h - h) / 2, w, h, tex, color });
  }

  chart(spec: Omit<ChartSpec, "text" | "grid" | "font"> & Partial<Pick<ChartSpec, "text" | "grid" | "font">>, b: Box) {
    this.elements.push({ kind: "chart", ...b, chart: { text: this.p.text, grid: this.p.line, font: this.fonts.body, ...spec } });
  }

  /** Karta: yumaloq fon va (ixtiyoriy) yuqorida urgʻu chizigʻi. */
  card(b: Box, o: { fill?: string; bar?: string | false; radius?: number; stroke?: boolean } = {}) {
    this.rect(b, o.fill ?? this.p.surface, { radius: o.radius ?? 0.1, ...(o.stroke ? { stroke: { color: this.p.line, width: 1 } } : {}) });
    if (o.bar !== false) this.rect({ x: b.x, y: b.y, w: b.w, h: Math.min(0.08, b.h * 0.05) }, o.bar ?? this.p.accent);
  }

  /** Raqam yoki belgi yozilgan doira. */
  badge(b: Box, label: string, fill = this.p.accent, color = this.p.onAccent, max = 22) {
    this.ellipse(b, fill);
    this.text([label], b, { max, min: 10, bold: true, color, align: "center", valign: "middle", font: this.fonts.head, label: "badge" });
  }

  /**
   * Slayd sarlavhasi: hudud tepasida, ostida urgʻu chizigʻi. Qolgan (tana) qutini qaytaradi.
   * Sarlavha 2 qatorgacha sigʻadi; uzunligi registry limitida cheklangan.
   */
  /**
   * [left, right] oraligʻida, top..bottom qatorida bezaklar egallamagan eng keng boʻlak.
   * U hudud kengligining yarmidan tor boʻlsa, butun oraliq qaytadi (bezak ustiga tushsa ham).
   */
  private freeSpan(left: number, right: number, top: number, bottom: number): { x: number; w: number } {
    const gap = 0.12;
    const hits = this.obstacles
      .filter((o) => o.y < bottom && o.y + o.h > top && o.x < right && o.x + o.w > left)
      .map((o) => [o.x - gap, o.x + o.w + gap] as const)
      .sort((p, q) => p[0] - q[0]);
    if (hits.length === 0) return { x: left, w: right - left };
    let best = { x: left, w: 0 };
    let cursor = left;
    for (const [from, to] of [...hits, [right, right] as const]) {
      if (from - cursor > best.w) best = { x: cursor, w: Math.min(from, right) - cursor };
      cursor = Math.max(cursor, to);
    }
    return best.w >= (right - left) * 0.5 ? best : { x: left, w: right - left };
  }

  heading(title: string, align: "left" | "center" = "left"): Box {
    const a = this.area;
    const band = Math.min(1.2, a.h * 0.19);
    const t = this.freeSpan(a.x, a.x + a.w, a.y, a.y + band + 0.15);
    this.text([title], { x: t.x, y: a.y, w: t.w, h: band }, { max: 32, min: 20, bold: true, color: this.p.title, font: this.fonts.head, valign: "middle", align, label: "title" });
    const barW = Math.min(1.2, t.w * 0.1);
    this.rect({ x: align === "center" ? t.x + (t.w - barW) / 2 : t.x + 0.02, y: a.y + band + 0.04, w: barW, h: 0.07 }, this.p.accent);
    const top = a.y + band + 0.3;
    return { x: a.x, y: top, w: a.w, h: a.y + a.h - top };
  }
}

/** Foizdagi hudud → duym. */
export const areaOf = (safe: { x: number; y: number; w: number; h: number }): Box => ({
  x: (safe.x / 100) * SLIDE_W,
  y: (safe.y / 100) * SLIDE_H,
  w: (safe.w / 100) * SLIDE_W,
  h: (safe.h / 100) * SLIDE_H,
});
