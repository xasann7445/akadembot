import { MIN_FONT, SLIDE_H, SLIDE_W, charsPerLine, textHeight, type Box, type ChartSpec, type DeckElement } from "../deck.js";
import { readableOn } from "./color.js";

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
  /** Ustun va kartalar navbat bilan oladigan urgʻu ranglari (2–3 ta, fon ustida koʻrinadigan) */
  accents: string[];
}

/** Toza uslub: kartalar va panel toʻldirilmaydi; ajratish raqamli doiralar, ingichka chiziqlar bilan. */
export interface KitStyle {
  clean: boolean;
  /** Kam matnda shrift kattalashishi uchun maksimal shrift koeffitsienti (sigʻish baribir tekshiriladi) */
  boost: number;
}

export const CLEAN_STYLE: KitStyle = { clean: true, boost: 1.25 };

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
  /** Rang roli (berilmasa yorliqdan: sarlavha, kichik sarlavha, oddiy matn) va karta raqami */
  role?: string;
  item?: number;
}

/** Element rollari: admin rangini alohida oʻzgartiradi (COLOR_ROLES) */
type Tagged = { role?: string; item?: number };
/** Matn yorligʻi → rang roli */
const LABEL_ROLE: Record<string, string> = {
  title: "title",
  badge: "badgeText",
  subtitle: "subhead",
  "card.head": "subhead",
  "column.head": "subhead",
  head: "subhead",
  term: "subhead",
  date: "subhead",
  word: "subhead",
  level: "subhead",
  value: "subhead",
  th: "tableHead",
  page: "",
  lang: "",
};
const tag = (role?: string, item?: number): Tagged => ({ ...(role ? { role } : {}), ...(item ? { item } : {}) });

export interface MathSize {
  /** MathJax oʻlchami (ex) */
  w: number;
  h: number;
}

/** Kichik belgilar (raqam doirasi, sahifa raqami): ogohlantirish berilmaydi. */
const QUIET = new Set(["badge", "mark", "page", "lang"]);
/** Bu matnlar kattalashtirilmaydi (sarlavha oʻz chegarasida, belgilar doira ichida). */
const FIXED = new Set(["badge", "mark", "page", "lang", "title"]);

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
// Tutuq belgilari (oʻ, gʻ, taʼlim) tor: yarim harf hisoblanadi.
const longestWord = (lines: string[]) => Math.max(0, ...lines.flatMap((l) => l.split(/\s+/).map((x) => x.length - (x.match(/[ʻʼ'’‘]/g)?.length ?? 0) / 2)));

/** Matn sigʻadi va eng uzun soʻz ham zaxira bilan sigʻadi: aks holda PowerPoint soʻzni oʻrtasidan boʻladi ("Salomatli-k"). */
const fitsText = (lines: string[], w: number, h: number, size: number, o: { bullet?: boolean; mono?: boolean }) =>
  fitsInBox(lines, w, h, size, o.bullet) && (o.mono || longestWord(lines) <= charsPerLine(w, size, o.bullet) * 0.85);

const widthFor = (w: number, o: { bold?: boolean; mono?: boolean }) => w / ((o.bold ? 1.08 : 1) * (o.mono ? 1.12 : 1));

export class Kit {
  readonly elements: DeckElement[] = [];
  readonly warnings: string[] = [];
  /** Sarlavhadan keyingi (tana) elementlar boshi va tana yuqorisi: markazlash uchun */
  private bodyStart = -1;
  private bodyTop = 0;
  /** Vertikal ajratuvchi chiziq chiziladigan ustunlar guruhlari */
  private readonly columnGroups: Box[][] = [];
  /** commonSize natijalari: guruh matnlari bir xil oʻlchamda qolsin (ular qayta kattalashtirilmaydi) */
  private readonly groupSizes = new Set<number>();

  constructor(
    readonly p: Palette,
    readonly fonts: { head: string; body: string; mono: string },
    /** Xavfsiz hudud (duym) */
    readonly area: Box,
    private readonly mathSize: (tex: string) => MathSize | undefined = () => undefined,
    /** Fondagi mayda bezaklar (belgi, rasmcha): sarlavha ularning ustiga tushmaydi */
    private readonly obstacles: readonly Box[] = [],
    readonly style: KitStyle = CLEAN_STYLE,
  ) {}

  /** Kichik xavfsiz hudud: shrift chegarasi pastroq, sarlavha qatori va oraliqlar ixchamroq */
  get compact(): boolean {
    return this.area.w < 9.6 || this.area.h < 5.3;
  }

  /** Ixcham hududda shrift chegarasi 2 pt past (12 dan kichik emas); sarlavha va belgilar oʻzgarmaydi */
  private minFor(min: number, label?: string): number {
    return this.compact && !FIXED.has(label ?? "") && min > 12 ? Math.max(12, min - 2) : min;
  }

  /** Ichki chekinish: ixcham hududda kichikroq */
  pad(v: number): number {
    return this.compact ? v * 0.55 : v;
  }

  /** i-urgʻu rangi (navbat bilan) */
  acc(i: number): string {
    const list = this.p.accents.length ? this.p.accents : [this.p.accent];
    return list[((i % list.length) + list.length) % list.length]!;
  }

  /** Rangli doira/lenta ustidagi matn rangi */
  on(fill: string): string {
    return fill === this.p.accent ? this.p.onAccent : readableOn(fill);
  }

  rect(b: Box, fill: string, extra: { radius?: number; transparency?: number; stroke?: { color: string; width: number } } & Tagged = {}) {
    // Toza uslub: karta/qator foni (surface, bg) chizilmaydi. Hoshiyali boʻlsa faqat hoshiya,
    // keng qator boʻlsa ostida ingichka chiziq qoladi (qatorlar ajralib tursin).
    if (this.style.clean && (fill === this.p.surface || fill === this.p.bg)) {
      if (extra.stroke) this.elements.push({ kind: "rect", ...b, fill: this.p.bg, transparency: 100, radius: extra.radius, stroke: { color: extra.stroke.color, width: Math.min(1, extra.stroke.width) }, ...tag("divider", extra.item) });
      else if (b.w > b.h * 2.2) this.line(b.x, b.y + b.h, b.x + b.w, b.y + b.h, this.p.line, 0.75, { role: "divider", item: extra.item });
      return;
    }
    const { role, item, ...rest } = extra;
    this.elements.push({ kind: "rect", ...b, fill, ...rest, ...tag(role, item) });
  }

  ellipse(b: Box, fill: string, extra: { transparency?: number; stroke?: { color: string; width: number } } & Tagged = {}) {
    const { role, item, ...rest } = extra;
    this.elements.push({ kind: "ellipse", ...b, fill, ...rest, ...tag(role, item) });
  }

  /** (x1, y1) → (x2, y2) chiziq yoki strelka. */
  line(x1: number, y1: number, x2: number, y2: number, color: string, width = 1.5, extra: { arrow?: "end" | "both"; dash?: boolean } & Tagged = {}) {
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
      ...tag(extra.role, extra.item),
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
    const min = this.minFor(o.min ?? MIN_FONT, o.label);
    const w = widthFor(b.w, o);
    const fits = (size: number) => fitsText(clean, w, b.h, size, o);
    // Kam matnda shrift kattalashadi: yuqori chegara koeffitsient bilan, sigʻishi baribir tekshiriladi.
    let size = FIXED.has(o.label ?? "") || this.groupSizes.has(o.max) ? o.max : Math.round(o.max * this.style.boost);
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
      ...tag(o.role ?? LABEL_ROLE[o.label ?? ""] ?? "text", o.item),
    });
    return size;
  }

  /** Bir nechta matnga umumiy shrift: kartalar bir xil koʻrinsin (eng kichigi tanlanadi). */
  commonSize(texts: { lines: string[]; box: Box; bullet?: boolean; bold?: boolean }[], max: number, minFont = MIN_FONT): number {
    const min = this.minFor(minFont);
    let size = Math.round(max * this.style.boost);
    const fits = (s: number) => texts.every((t) => t.lines.filter(Boolean).length === 0 || fitsText(t.lines.filter(Boolean), widthFor(t.box.w, t), t.box.h, s, t));
    while (size > min && !fits(size)) size -= 1;
    this.groupSizes.add(size);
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
    this.elements.push({ kind: "chart", ...b, chart: { text: this.p.text, grid: this.p.line, font: this.fonts.body, ...spec }, role: "chart" });
  }

  /** Karta: yumaloq fon va (ixtiyoriy) yuqorida urgʻu chizigʻi. */
  card(b: Box, o: { fill?: string; bar?: string | false; radius?: number; stroke?: boolean; item?: number } = {}) {
    if (this.style.clean) {
      // Toza: fon yoʻq, faqat tepada ingichka urgʻu chizigʻi (yoki hoshiya).
      if (o.stroke) this.rect(b, this.p.surface, { radius: o.radius ?? 0.1, stroke: { color: this.p.line, width: 1 }, item: o.item });
      if (o.bar !== false) this.rect({ x: b.x, y: b.y, w: b.w, h: 0.045 }, o.bar ?? this.p.accent, { role: "cardLine", item: o.item });
      return;
    }
    this.rect(b, o.fill ?? this.p.surface, { radius: o.radius ?? 0.1, ...(o.stroke ? { stroke: { color: this.p.line, width: 1 } } : {}) });
    if (o.bar !== false) this.rect({ x: b.x, y: b.y, w: b.w, h: Math.min(0.08, b.h * 0.05) }, o.bar ?? this.p.accent);
  }

  /** Yonma-yon ustunlar: toza uslubda oralariga ingichka vertikal chiziq (kontent balandligida) chiziladi. */
  columns(boxes: Box[]) {
    if (!this.style.clean || boxes.length < 2) return;
    const byRow = new Map<number, Box[]>();
    for (const b of boxes) byRow.set(Math.round(b.y * 20), [...(byRow.get(Math.round(b.y * 20)) ?? []), b]);
    for (const row of byRow.values()) if (row.length > 1) this.columnGroups.push([...row].sort((a, b) => a.x - b.x));
  }

  /** Elementning koʻrinadigan yuqori va pastki chegarasi (matn — haqiqiy balandligi boʻyicha). */
  private extent(e: DeckElement): [number, number] {
    if (e.kind !== "text") return [e.y, e.y + e.h];
    const th = Math.min(e.h, textHeight(e.lines, widthFor(e.w, { bold: e.bold, mono: e.font === this.fonts.mono }), e.size, e.bullet) + PAD);
    const top = e.valign === "middle" ? e.y + (e.h - th) / 2 : e.valign === "bottom" ? e.y + e.h - th : e.y;
    return [top, top + th];
  }

  /**
   * Yakunlash (toza uslub): ustunlar orasiga chiziq va tana blokini sarlavha ostidagi joyda vertikal markazlash
   * (kam matnda pastda katta boʻsh joy qolmasin). Elementlar faqat pastga suriladi, hududdan chiqmaydi.
   */
  finish() {
    if (!this.style.clean || this.bodyStart < 0) return;
    const body = this.elements.slice(this.bodyStart);
    if (!body.length) return;
    for (const group of this.columnGroups) {
      const top = group[0]!.y;
      const left = group[0]!.x;
      const right = group[group.length - 1]!.x + group[group.length - 1]!.w;
      const inside = body.filter((e) => e.x >= left - 0.01 && e.x + e.w <= right + 0.01 && e.y >= top - 0.01);
      const bottom = Math.max(top + 0.5, ...inside.map((e) => this.extent(e)[1]));
      for (let i = 0; i < group.length - 1; i++) {
        const x = (group[i]!.x + group[i]!.w + group[i + 1]!.x) / 2;
        this.line(x, top + 0.05, x, bottom, this.p.line, 0.75, { role: "divider" });
      }
    }
    const all = this.elements.slice(this.bodyStart);
    const ext = all.map((e) => this.extent(e));
    const minTop = Math.min(...ext.map((x) => x[0]));
    const maxBottom = Math.max(...ext.map((x) => x[1]));
    const areaBottom = this.area.y + this.area.h;
    const shift = Math.min(areaBottom - maxBottom, ((areaBottom - this.bodyTop) - (maxBottom - minTop)) / 2 + this.bodyTop - minTop);
    if (shift < 0.12) return;
    for (const e of all) {
      e.y += shift;
      // Matn qutisi hududdan chiqsa, matn egallagan qismiga qisqaradi (koʻrinish oʻzgarmaydi).
      if (e.y + e.h > areaBottom + 0.001) {
        const [top, bottom] = this.extent(e);
        e.h = Math.max(0.05, Math.min(bottom, areaBottom) - top);
        e.y = top;
      }
    }
  }

  /** Raqam yoki belgi yozilgan doira. */
  badge(b: Box, label: string, fill = this.p.accent, color = this.p.onAccent, max = 22, item?: number) {
    this.ellipse(b, fill, { role: "badge", item });
    this.text([label], b, { max, min: 10, bold: true, color, align: "center", valign: "middle", font: this.fonts.head, label: "badge", item });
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
    const band = this.compact ? Math.min(0.95, a.h * 0.17) : Math.min(1.2, a.h * 0.19);
    const t = this.freeSpan(a.x, a.x + a.w, a.y, a.y + band + 0.15);
    this.text([title], { x: t.x, y: a.y, w: t.w, h: band }, { max: 32, min: 20, bold: true, color: this.p.title, font: this.fonts.head, valign: "middle", align, label: "title" });
    const barW = Math.min(1.2, t.w * 0.1);
    const barX = align === "center" ? t.x + (t.w - barW) / 2 : t.x + 0.02;
    // Bezak chizigʻi: qisqa qalin urgʻu boʻlagi va (toza uslubda) davomida ingichka chiziq.
    if (this.style.clean && align !== "center") this.line(barX + barW, a.y + band + 0.075, t.x + t.w, a.y + band + 0.075, this.p.line, 0.75, { role: "titleRule" });
    this.rect({ x: barX, y: a.y + band + 0.04, w: barW, h: 0.07 }, this.p.accent, { role: "titleRule" });
    const top = a.y + band + (this.compact ? 0.2 : 0.3);
    this.bodyStart = this.elements.length;
    this.bodyTop = top;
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
