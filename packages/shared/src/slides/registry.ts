import type { Box } from "../deck.js";
import { mix, readableOn, visibleOn } from "./color.js";
import { bool, index, list, num, obj, text, type Field, type FieldIssue } from "./fields.js";
import { cols, grid, inset, rows, type Kit } from "./kit.js";

/**
 * Slayd turlari registri. Har bir tur: maydonlar (limitlar bilan), AI uchun qisqa tavsif,
 * chizish (xavfsiz hudud ichida, foizlarda), oddiy roʻyxatga aylantirish va (boʻlsa) javoblar.
 *
 * Limitlar har bir turni eng uzun matn bilan chizib, PDF da tekshirib tanlangan (`npm run slides:check`).
 * Rasm talab qiladigan turlar yoʻq.
 */
export const SLIDE_KINDS = [
  "title",
  "plan",
  "subtitle_description",
  "definition",
  "cards_3",
  "cards_4",
  "cards_2x2",
  "quote",
  "key_takeaway",
  "comparison_2",
  "comparison_3",
  "pros_cons",
  "cause_effect",
  "before_after",
  "timeline",
  "vertical_timeline",
  "process_steps",
  "cycle",
  "pyramid",
  "statistics",
  "table",
  "bar_chart",
  "line_chart",
  "pie_chart",
  "formula",
  "solution_steps",
  "task",
  "discussion",
  "fill_blanks",
  "true_false",
  "matching",
  "did_you_know",
  "vocabulary",
  "code",
  "quiz",
  "summary",
  "thanks",
  /** Ichki: tuzalmagan slayd shu oddiy roʻyxatga aylanadi (AI tanlamaydi) */
  "bullets",
] as const;
export type SlideKind = (typeof SLIDE_KINDS)[number];

export const isSlideKind = (v: unknown): v is SlideKind => typeof v === "string" && (SLIDE_KINDS as readonly string[]).includes(v);

export type SlideValues = Record<string, unknown>;

export interface RenderCtx {
  /** Premium titul shablonidagi sarlavha joyi */
  coverTitleBox?: Box & { align: "left" | "center" | "right" };
  /** Titul shablonida sarlavha ostidagi ingichka chiziq (boʻlsa taglavha uning ostiga tushadi) */
  coverRule?: Box;
}

export interface SlideDef {
  kind: SlideKind;
  /** Admin va hisobotlar uchun nom */
  label: string;
  group: "frame" | "text" | "compare" | "sequence" | "data" | "math" | "practice";
  /** AI uchun: qachon ishlatiladi (inglizcha, qisqa) */
  ai: string;
  fields: Record<string, Field>;
  /** Titul fonida chiziladi (titul va rahmat) */
  cover?: boolean;
  /** AI asosiy qismda tanlay oladi */
  body: boolean;
  /** Qoʻshimcha tekshiruv (tuzilma): masalan jadval qatoridagi kataklar soni */
  check?(d: SlideValues): FieldIssue[];
  render(d: SlideValues, k: Kit, ctx: RenderCtx): void;
  /** Tuzalmagan slayd: sarlavha va oddiy bandlar */
  toList(d: SlideValues): { title: string; bullets: string[] };
  /** Savol-javob turlari: toʻgʻri javoblar (maʼruzachi izohiga yoziladi) */
  answers?(d: SlideValues): string | undefined;
}

// ---------- qiymatlarni xavfsiz oʻqish ----------

const S = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const L = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const LS = (v: unknown): string[] => L(v).map(S).filter(Boolean);
const O = (v: unknown): SlideValues => (v && typeof v === "object" && !Array.isArray(v) ? (v as SlideValues) : {});
const LO = (v: unknown): SlideValues[] => L(v).map(O);
const N = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

const LETTERS = "ABCDEFGH";
const pair = (a: string, b: string) => (a && b ? `${a}: ${b}` : a || b);

/** Moslash va boʻsh joy toʻldirish uchun: maʼnosi oʻzgarmaydigan, lekin tartibi aralashgan indekslar (hech biri oʻz joyida emas). */
export function derange(n: number, seed: string): number[] {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const rand = () => {
    h = (Math.imul(h, 1103515245) + 12345) >>> 0;
    return h / 2 ** 32;
  };
  for (let attempt = 0; attempt < 50; attempt++) {
    const order = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [order[i], order[j]] = [order[j]!, order[i]!];
    }
    if (n < 2 || order.every((v, i) => v !== i)) return order;
  }
  return Array.from({ length: n }, (_, i) => (i + 1) % n);
}

// ---------- umumiy maketlar ----------

const T = (max = 70) => text(max, { hint: "slide heading" });

/** Bir xil shriftli kartalar: sarlavha (raqam doirasi bilan bir qatorda) va matn. */
function cards(k: Kit, boxes: Box[], items: { head: string; body: string }[], o: { headMax?: number; bodyMax?: number; numbered?: boolean } = {}) {
  const pad = k.pad(Math.min(0.22, boxes[0]!.w * 0.06));
  const parts = boxes.map((b) => {
    const inner = inset({ ...b, y: b.y + 0.08, h: b.h - 0.08 }, pad, pad * 0.8);
    // Tor karta: raqam tepada, sarlavha uning ostida toʻliq kenglikda (soʻz boʻlinmasin).
    if (o.numbered && inner.w < 2.6) {
      const badge = Math.min(0.45, inner.w * 0.2);
      const headH = Math.min(inner.h * 0.26, 0.8);
      const hy = inner.y + badge + 0.1;
      return {
        head: { x: inner.x, y: hy, w: inner.w, h: headH },
        body: { x: inner.x, y: hy + headH + 0.06, w: inner.w, h: inner.y + inner.h - (hy + headH + 0.06) },
        badge: { x: inner.x, y: inner.y, w: badge, h: badge },
      };
    }
    const headH = Math.min(inner.h * 0.32, 0.95);
    const badge = o.numbered ? Math.min(0.5, headH * 0.75, inner.w * 0.2) : 0;
    const shift = badge ? badge + 0.15 : 0;
    return {
      head: { x: inner.x + shift, y: inner.y, w: inner.w - shift, h: headH },
      body: { x: inner.x, y: inner.y + headH + 0.08, w: inner.w, h: inner.h - headH - 0.08 },
      badge: badge ? { x: inner.x, y: inner.y + (headH - badge) / 2, w: badge, h: badge } : undefined,
    };
  });
  const headSize = k.commonSize(parts.map((p, i) => ({ lines: [items[i]!.head], box: p.head, bold: true })), o.headMax ?? 22, 14);
  const bodySize = k.commonSize(parts.map((p, i) => ({ lines: [items[i]!.body], box: p.body })), o.bodyMax ?? 19, 14);
  k.columns(boxes);
  boxes.forEach((b, i) => {
    // Har karta navbatdagi urgʻu rangida: tepadagi chiziq va raqamli doira.
    k.card(b, { bar: k.acc(i), item: i + 1 });
    const p = parts[i]!;
    if (p.badge) k.badge(p.badge, String(i + 1), k.acc(i), k.on(k.acc(i)), 18, i + 1);
    k.text([items[i]!.head], p.head, { max: headSize, min: Math.min(headSize, 14), bold: true, color: k.p.title, font: k.fonts.head, valign: "middle", label: "card.head", item: i + 1 });
    k.text([items[i]!.body], p.body, { max: bodySize, min: Math.min(bodySize, 14), label: "card.body", item: i + 1 });
  });
}

/** Ustun: rangli sarlavha lentasi va bandlar. */
/** Ustun sarlavhasi balandligi (ixcham hududda pastroq) */
const colHead = (k: Kit, b: Box) => (k.compact ? Math.min(0.7, b.h * 0.18) : Math.min(0.95, b.h * 0.2));
/** Ustunning roʻyxat qismi (sarlavhadan pastda) */
const colBody = (k: Kit, b: Box): Box => ({ ...b, y: b.y + colHead(k, b), h: b.h - colHead(k, b) });

function column(k: Kit, b: Box, head: string, items: string[], fill: string, size: { head: number; body: number }, badge?: string, item?: number) {
  const headH = colHead(k, b);
  const bx = badge ? headH * 0.62 : 0;
  if (k.style.clean) {
    // Toza: sarlavha urgʻu rangidagi matn, ostida shu rangdagi chiziq; fon lentasi yoʻq.
    if (badge) k.badge({ x: b.x + 0.1, y: b.y + (headH - bx) / 2, w: bx, h: bx }, badge, fill, k.on(fill), 22, item);
    k.text([head], { x: b.x + 0.12 + (bx ? bx + 0.15 : 0), y: b.y, w: b.w - 0.24 - (bx ? bx + 0.15 : 0), h: headH }, { max: size.head, min: 14, bold: true, color: fill, font: k.fonts.head, valign: "middle", label: "column.head", item });
    k.rect({ x: b.x + 0.1, y: b.y + headH, w: b.w - 0.2, h: 0.05 }, fill, { role: "cardLine", item });
  } else {
    k.card(b, { bar: false });
    k.rect({ x: b.x, y: b.y, w: b.w, h: headH }, fill, { radius: 0.1 });
    if (badge) k.badge({ x: b.x + 0.18, y: b.y + (headH - bx) / 2, w: bx, h: bx }, badge, mix(fill, "FFFFFF", 0.85), fill, 22);
    k.text([head], { x: b.x + 0.2 + (bx ? bx + 0.15 : 0), y: b.y, w: b.w - 0.4 - (bx ? bx + 0.15 : 0), h: headH }, { max: size.head, min: 14, bold: true, color: readable(fill, k), font: k.fonts.head, valign: "middle", label: "column.head", item });
  }
  k.text(items, inset({ x: b.x, y: b.y + headH, w: b.w, h: b.h - headH }, k.pad(0.22), k.pad(0.2)), { max: size.body, min: 14, bullet: true, label: "column.items", item });
}

const readable = (fill: string, k: Kit) => (fill === k.p.accent ? k.p.onAccent : readableOn(fill));

/** Bir xil oʻlchamli bandlar roʻyxati uchun umumiy shrift. */
const listSize = (k: Kit, groups: { items: string[]; box: Box }[], max: number) => k.commonSize(groups.map((g) => ({ lines: g.items, box: inset(g.box, k.pad(0.22), k.pad(0.2)), bullet: true })), max, 14);

/** Raqamli qatorlar (reja, xulosa): chapda doira, oʻngda matn kartasi. */
function numberedRows(k: Kit, b: Box, items: string[], o: { columns?: number; max?: number; mark?: (i: number) => string } = {}) {
  const columns = o.columns ?? (items.length > 4 ? 2 : 1);
  const per = Math.ceil(items.length / columns);
  const gapY = Math.min(0.2, b.h * 0.035);
  const rowH = Math.min(1.25, (b.h - gapY * (per - 1)) / per);
  const colBoxes = cols(b, columns, b.w * 0.03);
  const boxes = items.map((_, i) => {
    const c = colBoxes[Math.floor(i / per)]!;
    return { x: c.x, y: b.y + (i % per) * (rowH + gapY), w: c.w, h: rowH };
  });
  const badge = Math.min(rowH * 0.7, 0.62);
  const textBox = (r: Box) => ({ x: r.x + badge + 0.35, y: r.y, w: r.w - badge - 0.5, h: r.h });
  const size = k.commonSize(items.map((t, i) => ({ lines: [t], box: textBox(boxes[i]!) })), o.max ?? 22, 14);
  items.forEach((t, i) => {
    const r = boxes[i]!;
    k.rect(r, k.p.surface, { radius: 0.1 });
    k.badge({ x: r.x + 0.14, y: r.y + (r.h - badge) / 2, w: badge, h: badge }, o.mark ? o.mark(i) : String(i + 1), k.acc(i), k.on(k.acc(i)), 20, i + 1);
    k.text([t], textBox(r), { max: size, min: Math.min(14, size), valign: "middle", label: "row" });
  });
}

/** Oʻngga yoʻnalgan strelka (chevron) — koʻpburchak. */
function chevron(k: Kit, b: Box, fill: string) {
  k.poly(b, [
    [0, 0.25],
    [0.55, 0.25],
    [0.55, 0],
    [1, 0.5],
    [0.55, 1],
    [0.55, 0.75],
    [0, 0.75],
  ], fill);
}

function noteBox(k: Kit, b: Box, note: string) {
  k.card(b, { bar: k.p.accent2 });
  k.text([note], inset(b, 0.22, 0.25), { max: 18, min: 14, color: k.p.text, label: "note" });
}

// ---------- turlar ----------

/**
 * Premium titul (va rahmat): shablondagi sarlavha joyi. Sarlavha ostida chiziq boʻlsa, sarlavha chiziqdan yuqorida,
 * taglavha va muallif qatorlari chiziq ostida. Matn sarlavha joyidan uzoqlashmaydi (fon bezagi ustiga tushmasin).
 */
function coverBoxes(box: Box, rule: Box | undefined, area: Box, hasSub: boolean, metaCount: number): { title: Box; sub?: Box; meta?: Box } {
  const metaH = metaCount ? Math.min(1.1, 0.4 * metaCount) : 0;
  const subH = hasSub ? 0.85 : 0;
  const areaBottom = area.y + area.h;
  if (rule && rule.y - box.y >= 1) {
    const title = { x: box.x, y: box.y, w: box.w, h: rule.y - 0.08 - box.y };
    const y = rule.y + rule.h + 0.12;
    const bottom = Math.min(areaBottom, y + subH + metaH + 0.1);
    const sub = subH ? { x: box.x, y, w: box.w, h: Math.max(0.5, Math.min(subH, bottom - metaH - y)) } : undefined;
    const meta = metaH ? { x: box.x, y: Math.max(y + (sub?.h ?? 0), bottom - metaH), w: box.w, h: metaH } : undefined;
    return { title, ...(sub ? { sub } : {}), ...(meta ? { meta } : {}) };
  }
  // Pastdan yuqoriga: muallif qatorlari, taglavha, qolgani sarlavhaga. Joy yetmasa (past sarlavha joyi) pastga choʻziladi.
  // Sarlavha uchun kamida 1.3 dyuym: eng uzun sarlavha ham 2 qatorda sigʻadi.
  const bottom = Math.min(areaBottom, Math.max(box.y + box.h + 0.8, box.y + 1.3 + 0.1 + subH + metaH + 0.25));
  // Sarlavha xavfsiz hudud pastidan chiqmaydi.
  const titleH = Math.min(Math.max(1.3, Math.min(box.h, bottom - box.y - metaH - subH - 0.2)), Math.max(0.8, areaBottom - box.y));
  const y = box.y + titleH + 0.1;
  return {
    title: { x: box.x, y: box.y, w: box.w, h: titleH },
    ...(subH ? { sub: { x: box.x, y, w: box.w, h: Math.max(0.5, Math.min(subH, bottom - metaH - y)) } } : {}),
    ...(metaH ? { meta: { x: box.x, y: bottom - metaH, w: box.w, h: metaH } } : {}),
  };
}

const defs: SlideDef[] = [
  {
    kind: "title",
    label: "Titul",
    group: "frame",
    ai: "First slide: presentation title and a short subtitle.",
    fields: { title: text(80), subtitle: text(120, { optional: true }) },
    cover: true,
    body: false,
    render(d, k, ctx) {
      const meta = LS(d.meta).slice(0, 3);
      const box = ctx.coverTitleBox;
      if (box) {
        const c = coverBoxes(box, ctx.coverRule, k.area, Boolean(S(d.subtitle)), meta.length);
        k.text([S(d.title)], c.title, { max: 54, min: 24, bold: true, color: k.p.title, font: k.fonts.head, align: box.align, valign: "middle", label: "title" });
        if (c.sub) k.text([S(d.subtitle)], c.sub, { max: 24, min: 14, color: k.p.text, align: box.align, label: "subtitle" });
        if (c.meta) k.text(meta, c.meta, { max: 16, min: 11, color: k.p.text, align: box.align, valign: "bottom", label: "meta" });
        return;
      }
      // Xavfsiz hudud ichida markazda: sarlavha, urgʻu chizigʻi, taglavha; muallif qatorlari pastda.
      const a = k.area;
      const metaH = meta.length ? Math.min(a.h * 0.22, 0.4 * meta.length + 0.1) : 0;
      const titleBox = { x: a.x, y: a.y + a.h * 0.06, w: a.w, h: a.h * 0.44 };
      k.text([S(d.title)], titleBox, { max: 50, min: 26, bold: true, color: k.p.title, font: k.fonts.head, align: "center", valign: "bottom", label: "title" });
      const barY = titleBox.y + titleBox.h + 0.12;
      k.rect({ x: a.x + (a.w - 1.4) / 2, y: barY, w: 1.4, h: 0.07 }, k.p.accent, { role: "titleRule" });
      const subY = barY + 0.25;
      const subH = Math.max(0.6, Math.min(1.3, a.y + a.h - metaH - 0.3 - subY));
      k.text([S(d.subtitle)], { x: a.x + a.w * 0.08, y: subY, w: a.w * 0.84, h: subH }, { max: 26, min: 14, align: "center", label: "subtitle" });
      // Muallif qatorlari taglavha ostida (hudud pastidagi bezakka tushmaydi).
      if (meta.length) k.text(meta, { x: a.x, y: subY + subH + 0.2, w: a.w, h: metaH }, { max: 16, min: 12, align: "center", label: "meta" });
    },
    toList: (d) => ({ title: S(d.title), bullets: [S(d.subtitle)].filter(Boolean) }),
  },
  {
    kind: "plan",
    label: "Reja",
    group: "frame",
    ai: "Second slide: the outline (chapters of the talk).",
    fields: { title: text(40), items: list(3, 7, text(70)) },
    body: false,
    render(d, k) {
      numberedRows(k, k.heading(S(d.title)), LS(d.items));
    },
    toList: (d) => ({ title: S(d.title), bullets: LS(d.items) }),
  },
  {
    kind: "subtitle_description",
    label: "Boʻlim sarlavhasi + tavsif",
    group: "text",
    ai: "Opens a new section: a heading, a one-line subtitle and a short paragraph.",
    fields: { title: T(70), subtitle: text(100), text: text(450) },
    body: true,
    render(d, k) {
      const a = inset(k.area, k.area.w * 0.04, 0);
      const [t, s, p] = rows(a, 3, 0.15, [0.3, 0.16, 0.54]);
      k.text([S(d.title)], t!, { max: 40, min: 24, bold: true, color: k.p.title, font: k.fonts.head, valign: "bottom", label: "title" });
      k.rect({ x: a.x + 0.02, y: s!.y - 0.1, w: 1.4, h: 0.08 }, k.p.accent);
      k.text([S(d.subtitle)], { ...s!, y: s!.y + 0.05 }, { max: 26, min: 16, bold: true, color: k.p.accent, valign: "middle", label: "subtitle" });
      k.text([S(d.text)], p!, { max: 22, min: 14, label: "text" });
    },
    toList: (d) => ({ title: S(d.title), bullets: [S(d.subtitle), S(d.text)].filter(Boolean) }),
  },
  {
    kind: "definition",
    label: "Taʼrif",
    group: "text",
    ai: "Defines one key term precisely; optional short example. The slide title names the section (e.g. \"Basic concept\"), not the term itself.",
    fields: { title: T(60), term: text(50), definition: text(320), example: text(200, { optional: true }) },
    body: true,
    render(d, k) {
      const b = k.heading(S(d.title));
      const example = S(d.example);
      const [main, ex] = example ? rows(b, 2, 0.25, [0.68, 0.32]) : [b];
      k.rect(main!, k.p.surface, { radius: 0.12 });
      k.rect({ x: main!.x, y: main!.y, w: 0.12, h: main!.h }, k.p.accent);
      const inner = inset({ ...main!, x: main!.x + 0.12, w: main!.w - 0.12 }, 0.35, 0.25);
      const [term, def] = rows(inner, 2, 0.1, [0.3, 0.7]);
      k.text([S(d.term)], term!, { max: 34, min: 20, bold: true, color: k.p.accent, font: k.fonts.head, valign: "bottom", label: "term" });
      k.text([S(d.definition)], def!, { max: 24, min: 14, label: "definition" });
      if (example && ex) {
        k.rect(ex, k.p.surface, { radius: 0.12, transparency: 40, stroke: { color: k.p.line, width: 1 } });
        k.text(["“"], { x: ex.x + 0.15, y: ex.y, w: 0.6, h: Math.min(0.9, ex.h) }, { max: 48, min: 24, bold: true, color: k.p.accent2, font: k.fonts.head, label: "mark" });
        k.text([example], inset({ ...ex, x: ex.x + 0.7, w: ex.w - 0.7 }, 0.2, 0.18), { max: 19, min: 14, italic: true, valign: "middle", label: "example" });
      }
    },
    toList: (d) => ({ title: S(d.title), bullets: [pair(S(d.term), S(d.definition)), S(d.example)].filter(Boolean) }),
  },
  ...(
    [
      ["cards_3", "3 ta karta", "Three parallel ideas, features or types side by side.", 3, 3, 40, 150],
      ["cards_4", "4 ta karta", "Four short parallel items in one row.", 4, 4, 30, 100],
      ["cards_2x2", "2×2 kartalar", "Four items with a bit more text, in a 2×2 grid.", 4, 2, 36, 120],
    ] as const
  ).map(
    ([kind, label, ai, n, columns, headMax, bodyMax]): SlideDef => ({
      kind,
      label,
      group: "text",
      ai,
      fields: { title: T(60), cards: list(n, n, obj({ head: text(headMax), text: text(bodyMax) })) },
      body: true,
      render(d, k) {
        const items = LO(d.cards).map((c) => ({ head: S(c.head), body: S(c.text) }));
        const b = k.heading(S(d.title));
        // Tor hududda 4 ta karta 2×2 (karta 2,3 duymdan tor boʻlmasin)
        const cols = columns === 4 && b.w / 4 < 2.3 ? 2 : columns;
        cards(k, grid(b, items.length, cols, b.w * 0.025, b.h * 0.05), items, { numbered: true, headMax: cols === 4 ? 20 : 22, bodyMax: cols === 4 ? 18 : 20 });
      },
      toList: (d) => ({ title: S(d.title), bullets: LO(d.cards).map((c) => pair(S(c.head), S(c.text))) }),
    }),
  ),
  {
    kind: "quote",
    label: "Iqtibos",
    group: "text",
    ai: "A real, well-known quotation with its real author. Never invent quotes or authors; if unsure, use another type.",
    fields: { quote: text(220), author: text(60), context: text(90, { optional: true }) },
    body: true,
    render(d, k) {
      const a = inset(k.area, k.area.w * 0.05, k.area.h * 0.06);
      k.rect({ x: a.x, y: a.y + a.h * 0.12, w: 0.1, h: a.h * 0.76 }, k.p.accent);
      k.text(["“"], { x: a.x + 0.3, y: a.y, w: 1.6, h: a.h * 0.3 }, { max: 110, min: 60, bold: true, color: k.p.accent, font: k.fonts.head, label: "mark" });
      const inner = { x: a.x + 0.5, y: a.y + a.h * 0.2, w: a.w - 0.6, h: a.h * 0.8 };
      const [q, au, ctx] = rows(inner, 3, 0.1, [0.66, 0.17, 0.17]);
      k.text([S(d.quote)], q!, { max: 36, min: 18, italic: true, color: k.p.title, font: k.fonts.head, valign: "middle", label: "quote" });
      k.text([`— ${S(d.author)}`], au!, { max: 24, min: 14, bold: true, color: k.p.accent, valign: "middle", label: "author" });
      k.text([S(d.context)], ctx!, { max: 18, min: 14, color: k.p.muted, label: "context" });
    },
    toList: (d) => ({ title: S(d.author), bullets: [S(d.quote), S(d.context)].filter(Boolean) }),
  },
  {
    kind: "key_takeaway",
    label: "Asosiy fikr",
    group: "text",
    ai: "One central message in a highlighted box, with up to three supporting points.",
    fields: { title: T(60), message: text(170), points: list(0, 3, text(100), { optional: true }) },
    body: true,
    render(d, k) {
      const b = k.heading(S(d.title));
      const points = LS(d.points);
      const [hero, rest] = points.length ? rows(b, 2, 0.3, [0.5, 0.5]) : [b];
      k.rect(hero!, k.p.accent, { radius: 0.15 });
      k.text([S(d.message)], inset(hero!, hero!.w * 0.06, 0.3), { max: 34, min: 18, bold: true, color: k.p.onAccent, font: k.fonts.head, align: "center", valign: "middle", label: "message" });
      if (rest && points.length) {
        const boxes = cols(rest, points.length, rest.w * 0.025);
        const size = k.commonSize(points.map((p, i) => ({ lines: [p], box: inset(boxes[i]!, 0.25, 0.2) })), 20, 14);
        points.forEach((p, i) => {
          k.card(boxes[i]!, { bar: k.p.accent2 });
          k.text([p], inset(boxes[i]!, 0.25, 0.2), { max: size, min: Math.min(size, 14), valign: "middle", align: "center", label: "point" });
        });
      }
    },
    toList: (d) => ({ title: S(d.title), bullets: [S(d.message), ...LS(d.points)] }),
  },
  {
    kind: "comparison_2",
    label: "Ikki tomonlama taqqoslash",
    group: "compare",
    ai: "Compares two things (concepts, periods, approaches) point by point.",
    fields: { title: T(60), left: obj({ head: text(40), items: list(2, 5, text(75)) }), right: obj({ head: text(40), items: list(2, 5, text(75)) }) },
    body: true,
    render(d, k) {
      const b = k.heading(S(d.title));
      const sides = [O(d.left), O(d.right)];
      const boxes = cols(b, 2, b.w * 0.035);
      const body = listSize(k, sides.map((s, i) => ({ items: LS(s.items), box: colBody(k, boxes[i]!) })), 20);
      k.columns(boxes);
      sides.forEach((s, i) => column(k, boxes[i]!, S(s.head), LS(s.items), k.acc(i), { head: 22, body }, undefined, i + 1));
    },
    toList: (d) => ({ title: S(d.title), bullets: [O(d.left), O(d.right)].map((s) => pair(S(s.head), LS(s.items).join("; "))) }),
  },
  {
    kind: "comparison_3",
    label: "Uch tomonlama taqqoslash",
    group: "compare",
    ai: "Compares three options or categories in three columns.",
    fields: { title: T(60), columns: list(3, 3, obj({ head: text(30), items: list(2, 4, text(45)) })) },
    body: true,
    render(d, k) {
      const b = k.heading(S(d.title));
      const list3 = LO(d.columns);
      const boxes = cols(b, list3.length, b.w * 0.025);
      const fills = k.p.accents.length >= 3 ? [0, 1, 2].map((i) => k.acc(i)) : [k.p.accent, k.p.accent2, mix(k.p.accent, k.p.accent2, 0.5)];
      const body = listSize(k, list3.map((c, i) => ({ items: LS(c.items), box: colBody(k, boxes[i]!) })), 19);
      k.columns(boxes);
      list3.forEach((c, i) => column(k, boxes[i]!, S(c.head), LS(c.items), fills[i]!, { head: 20, body }, undefined, i + 1));
    },
    toList: (d) => ({ title: S(d.title), bullets: LO(d.columns).map((c) => pair(S(c.head), LS(c.items).join("; "))) }),
  },
  {
    kind: "pros_cons",
    label: "Afzallik va kamchiliklar",
    group: "compare",
    ai: "Advantages versus disadvantages of one thing; give both column headings in the presentation language.",
    fields: { title: T(60), prosHead: text(30), pros: list(2, 5, text(75)), consHead: text(30), cons: list(2, 5, text(75)) },
    body: true,
    render(d, k) {
      const b = k.heading(S(d.title));
      const boxes = cols(b, 2, b.w * 0.035);
      const groups = [LS(d.pros), LS(d.cons)];
      const body = listSize(k, groups.map((items, i) => ({ items, box: colBody(k, boxes[i]!) })), 20);
      k.columns(boxes);
      column(k, boxes[0]!, S(d.prosHead), groups[0]!, visibleOn("2E8B57", k.p.bg, 3), { head: 22, body }, "+", 1);
      column(k, boxes[1]!, S(d.consHead), groups[1]!, visibleOn("C0392B", k.p.bg, 3), { head: 22, body }, "−", 2);
    },
    toList: (d) => ({ title: S(d.title), bullets: [pair(S(d.prosHead), LS(d.pros).join("; ")), pair(S(d.consHead), LS(d.cons).join("; "))] }),
  },
  {
    kind: "cause_effect",
    label: "Sabab va oqibat",
    group: "compare",
    ai: "Pairs of cause → effect (each row one cause and its effect).",
    fields: { title: T(60), causeHead: text(25), effectHead: text(25), pairs: list(2, 4, obj({ cause: text(55), effect: text(55) })) },
    body: true,
    render(d, k) {
      const b = k.heading(S(d.title));
      const pairs = LO(d.pairs);
      const [left, mid, right] = cols(b, 3, 0.15, [0.45, 0.1, 0.45]);
      const headH = Math.min(0.6, b.h * 0.12);
      k.text([S(d.causeHead)], { ...left!, h: headH }, { max: 22, min: 14, bold: true, color: k.p.accent, align: "center", valign: "middle", label: "head" });
      k.text([S(d.effectHead)], { ...right!, h: headH }, { max: 22, min: 14, bold: true, color: k.p.accent2, align: "center", valign: "middle", label: "head" });
      const body = { x: b.x, y: b.y + headH + 0.12, w: b.w, h: b.h - headH - 0.12 };
      const lines = rows(body, pairs.length, Math.min(0.22, body.h * 0.04));
      const cell = (r: Box, c: Box) => inset({ x: c.x, y: r.y, w: c.w, h: r.h }, 0.22, 0.12);
      const size = k.commonSize(pairs.flatMap((p, i) => [{ lines: [S(p.cause)], box: cell(lines[i]!, left!) }, { lines: [S(p.effect)], box: cell(lines[i]!, right!) }]), 20, 14);
      pairs.forEach((p, i) => {
        const r = lines[i]!;
        k.rect({ x: left!.x, y: r.y, w: left!.w, h: r.h }, k.p.surface, { radius: 0.1, stroke: { color: k.p.accent, width: 1.25 } });
        k.rect({ x: right!.x, y: r.y, w: right!.w, h: r.h }, k.p.surface, { radius: 0.1, stroke: { color: k.p.accent2, width: 1.25 } });
        k.text([S(p.cause)], cell(r, left!), { max: size, min: Math.min(14, size), valign: "middle", label: "cause" });
        k.text([S(p.effect)], cell(r, right!), { max: size, min: Math.min(14, size), valign: "middle", label: "effect" });
        const ah = Math.min(0.5, r.h * 0.5);
        chevron(k, { x: mid!.x + mid!.w * 0.15, y: r.y + (r.h - ah) / 2, w: mid!.w * 0.7, h: ah }, k.p.accent);
      });
    },
    toList: (d) => ({ title: S(d.title), bullets: LO(d.pairs).map((p) => `${S(p.cause)} → ${S(p.effect)}`) }),
  },
  {
    kind: "before_after",
    label: "Oldin va keyin",
    group: "compare",
    ai: "Situation before and after a change, event or reform.",
    fields: { title: T(60), beforeHead: text(30), before: list(2, 4, text(70)), afterHead: text(30), after: list(2, 4, text(70)) },
    body: true,
    render(d, k) {
      const b = k.heading(S(d.title));
      const [l, m, r] = cols(b, 3, 0.15, [0.45, 0.1, 0.45]);
      const groups = [LS(d.before), LS(d.after)];
      const body = listSize(k, groups.map((items, i) => ({ items, box: colBody(k, [l!, r!][i]!) })), 20);
      column(k, l!, S(d.beforeHead), groups[0]!, mix(k.p.text, k.p.bg, 0.35), { head: 22, body }, undefined, 1);
      column(k, r!, S(d.afterHead), groups[1]!, k.acc(1), { head: 22, body }, undefined, 2);
      const ah = Math.min(0.9, m!.w * 0.9);
      chevron(k, { x: m!.x + (m!.w - ah * 0.9) / 2, y: m!.y + (m!.h - ah) / 2, w: ah * 0.9, h: ah }, k.p.accent2);
    },
    toList: (d) => ({ title: S(d.title), bullets: [pair(S(d.beforeHead), LS(d.before).join("; ")), pair(S(d.afterHead), LS(d.after).join("; "))] }),
  },
  {
    kind: "timeline",
    label: "Vaqt chizigʻi",
    group: "sequence",
    ai: "Chronology of 3-6 events on a horizontal line. Use only dates you are certain about.",
    fields: { title: T(60), events: list(3, 6, obj({ date: text(12), text: text(80) })) },
    body: true,
    render(d, k) {
      const b = k.heading(S(d.title));
      const ev = LO(d.events);
      const lineY = b.y + b.h * 0.34;
      k.rect({ x: b.x, y: lineY - 0.035, w: b.w, h: 0.07 }, k.p.accent);
      const slots = cols(b, ev.length, b.w * 0.02);
      const dateBox = (s: Box) => ({ x: s.x, y: b.y, w: s.w, h: lineY - b.y - 0.3 });
      const textBox = (s: Box) => ({ x: s.x, y: lineY + 0.35, w: s.w, h: b.y + b.h - lineY - 0.35 });
      const dateSize = k.commonSize(ev.map((e, i) => ({ lines: [S(e.date)], box: dateBox(slots[i]!), bold: true })), 28, 16);
      const textSize = k.commonSize(ev.map((e, i) => ({ lines: [S(e.text)], box: textBox(slots[i]!) })), 19, 14);
      ev.forEach((e, i) => {
        const s = slots[i]!;
        const dot = 0.34;
        k.ellipse({ x: s.x + (s.w - dot) / 2, y: lineY - dot / 2, w: dot, h: dot }, k.acc(i), { stroke: { color: k.p.bg, width: 2 }, role: "badge", item: i + 1 });
        k.text([S(e.date)], dateBox(s), { max: dateSize, min: Math.min(16, dateSize), bold: true, color: k.p.accent, font: k.fonts.head, align: "center", valign: "bottom", label: "date" });
        k.text([S(e.text)], textBox(s), { max: textSize, min: Math.min(14, textSize), align: "center", label: "event" });
      });
    },
    toList: (d) => ({ title: S(d.title), bullets: LO(d.events).map((e) => pair(S(e.date), S(e.text))) }),
  },
  {
    kind: "vertical_timeline",
    label: "Vertikal vaqt chizigʻi",
    group: "sequence",
    ai: "Chronology of 3-5 events with a short heading and explanation each. Use only dates you are certain about.",
    fields: { title: T(60), events: list(3, 5, obj({ date: text(14), head: text(44), text: text(75) })) },
    body: true,
    render(d, k) {
      const b = k.heading(S(d.title));
      const ev = LO(d.events);
      const lineX = b.x + b.w * 0.22;
      k.rect({ x: lineX - 0.03, y: b.y, w: 0.06, h: b.h }, k.p.accent);
      const lines = rows(b, ev.length, Math.min(0.15, b.h * 0.03));
      const rightBox = (r: Box) => ({ x: lineX + 0.4, y: r.y, w: b.x + b.w - lineX - 0.4, h: r.h });
      const headSize = k.commonSize(ev.map((e, i) => ({ lines: [S(e.head)], box: { ...rightBox(lines[i]!), h: lines[i]!.h * 0.4 }, bold: true })), 22, 14);
      const textSize = k.commonSize(ev.map((e, i) => ({ lines: [S(e.text)], box: { ...rightBox(lines[i]!), h: lines[i]!.h * 0.58 } })), 18, 14);
      ev.forEach((e, i) => {
        const r = lines[i]!;
        const dot = Math.min(0.34, r.h * 0.4);
        k.ellipse({ x: lineX - dot / 2, y: r.y + r.h * 0.2 - dot / 2 + 0.1, w: dot, h: dot }, k.p.accent2, { stroke: { color: k.p.bg, width: 2 } });
        k.text([S(e.date)], { x: b.x, y: r.y, w: lineX - b.x - 0.3, h: r.h * 0.6 }, { max: 24, min: 14, bold: true, color: k.p.accent, font: k.fonts.head, align: "right", label: "date" });
        const rb = rightBox(r);
        k.text([S(e.head)], { ...rb, h: rb.h * 0.4 }, { max: headSize, min: Math.min(14, headSize), bold: true, color: k.p.title, label: "head" });
        k.text([S(e.text)], { ...rb, y: rb.y + rb.h * 0.42, h: rb.h * 0.58 }, { max: textSize, min: Math.min(14, textSize), label: "text" });
      });
    },
    toList: (d) => ({ title: S(d.title), bullets: LO(d.events).map((e) => `${S(e.date)} — ${pair(S(e.head), S(e.text))}`) }),
  },
  {
    kind: "process_steps",
    label: "Jarayon bosqichlari",
    group: "sequence",
    ai: "A process or algorithm as 3-5 ordered steps.",
    fields: { title: T(60), steps: list(3, 4, obj({ head: text(26), text: text(90) })) },
    body: true,
    render(d, k) {
      const b = k.heading(S(d.title));
      const steps = LO(d.steps);
      const arrow = 0.32;
      const boxes = cols(b, steps.length, arrow + 0.16);
      cards(
        k,
        boxes,
        steps.map((s) => ({ head: S(s.head), body: S(s.text) })),
        { numbered: true, headMax: 20, bodyMax: 18 },
      );
      boxes.slice(0, -1).forEach((bx) => chevron(k, { x: bx.x + bx.w + 0.08, y: bx.y + bx.h / 2 - arrow / 2, w: arrow, h: arrow }, k.p.accent2));
    },
    toList: (d) => ({ title: S(d.title), bullets: LO(d.steps).map((s) => pair(S(s.head), S(s.text))) }),
  },
  {
    kind: "cycle",
    label: "Sikl",
    group: "sequence",
    ai: "A repeating cycle of 3-6 stages (e.g. water cycle, life cycle).",
    fields: { title: T(60), center: text(24, { optional: true }), steps: list(3, 5, obj({ head: text(28), text: text(60) })) },
    body: true,
    render(d, k) {
      const b = k.heading(S(d.title));
      const steps = LO(d.steps);
      const side = Math.min(b.h, b.w * 0.42);
      const ring = { x: b.x + (b.w * 0.42 - side) / 2, y: b.y + (b.h - side) / 2, w: side, h: side };
      const node = Math.min(0.75, side * 0.2);
      const cx = ring.x + side / 2;
      const cy = ring.y + side / 2;
      const r = side / 2 - node / 2;
      k.ellipse({ x: cx - r, y: cy - r, w: 2 * r, h: 2 * r }, k.p.bg, { transparency: 100, stroke: { color: k.p.accent, width: 3 } });
      const center = S(d.center);
      if (center) k.text([center], { x: cx - r * 0.62, y: cy - r * 0.4, w: r * 1.24, h: r * 0.8 }, { max: 22, min: 14, bold: true, color: k.p.title, align: "center", valign: "middle", label: "center" });
      steps.forEach((_, i) => {
        const ang = -Math.PI / 2 + (2 * Math.PI * i) / steps.length;
        k.badge({ x: cx + r * Math.cos(ang) - node / 2, y: cy + r * Math.sin(ang) - node / 2, w: node, h: node }, String(i + 1), k.acc(i), k.on(k.acc(i)), 22, i + 1);
      });
      const listBox = { x: b.x + b.w * 0.46, y: b.y, w: b.w * 0.54, h: b.h };
      const lines = rows(listBox, steps.length, Math.min(0.12, b.h * 0.02));
      const size = k.commonSize(steps.map((s, i) => ({ lines: [pair(S(s.head), S(s.text))], box: { ...lines[i]!, x: lines[i]!.x + 0.6, w: lines[i]!.w - 0.6 } })), 19, 14);
      steps.forEach((s, i) => {
        const l = lines[i]!;
        const dot = Math.min(0.42, l.h * 0.7);
        k.badge({ x: l.x, y: l.y + (l.h - dot) / 2, w: dot, h: dot }, String(i + 1), k.acc(i), k.on(k.acc(i)), 16, i + 1);
        k.text([pair(S(s.head), S(s.text))], { ...l, x: l.x + 0.6, w: l.w - 0.6 }, { max: size, min: Math.min(14, size), valign: "middle", label: "step" });
      });
    },
    toList: (d) => ({ title: S(d.title), bullets: LO(d.steps).map((s) => pair(S(s.head), S(s.text))) }),
  },
  {
    kind: "pyramid",
    label: "Piramida",
    group: "sequence",
    ai: "A hierarchy of 3-5 levels; the first level is the top (smallest or most important).",
    fields: { title: T(60), levels: list(3, 5, obj({ head: text(30), text: text(80) })) },
    body: true,
    render(d, k) {
      const b = k.heading(S(d.title));
      const levels = LO(d.levels);
      const n = levels.length;
      const pw = Math.min(b.w * 0.42, b.h * 1.25);
      const px = b.x;
      const bands = rows(b, n, 0.06);
      const right = { x: b.x + pw + 0.4, w: b.w - pw - 0.4 };
      const size = k.commonSize(levels.map((l, i) => ({ lines: [pair(S(l.head), S(l.text))], box: { x: right.x, y: bands[i]!.y, w: right.w, h: bands[i]!.h } })), 19, 14);
      levels.forEach((l, i) => {
        const band = bands[i]!;
        // Piramida qirralari: tepasi uchli, har qatlam pastga qarab kengayadi.
        const topW = (pw * (band.y - b.y)) / b.h;
        const botW = (pw * (band.y + band.h - b.y)) / b.h;
        const box = { x: px, y: band.y, w: pw, h: band.h };
        const l0 = (pw - topW) / 2 / pw;
        const l1 = (pw - botW) / 2 / pw;
        k.poly(box, [
          [l0, 0],
          [1 - l0, 0],
          [1 - l1, 1],
          [l1, 1],
        ], mix(k.p.accent, k.p.accent2, n > 1 ? i / (n - 1) : 0));
        const label = String(i + 1);
        k.text([label], { x: px + l1 * pw + 0.15, y: band.y, w: Math.max(0.3, botW - 0.3), h: band.h }, { max: 24, min: 12, bold: true, color: k.p.onAccent, align: "center", valign: "middle", label: "level" });
        k.line(px + pw / 2 + (topW + botW) / 4 + 0.1, band.y + band.h / 2, right.x - 0.1, band.y + band.h / 2, k.p.line, 1, { dash: true });
        k.text([pair(S(l.head), S(l.text))], { x: right.x, y: band.y, w: right.w, h: band.h }, { max: size, min: Math.min(14, size), valign: "middle", label: "text" });
      });
    },
    toList: (d) => ({ title: S(d.title), bullets: LO(d.levels).map((l) => pair(S(l.head), S(l.text))) }),
  },
  {
    kind: "statistics",
    label: "Statistika",
    group: "data",
    ai: "2-4 key figures in big numbers. Only well-established, verifiable figures; never invent or estimate numbers.",
    fields: { title: T(60), stats: list(2, 4, obj({ value: text(10, { hint: "e.g. 75%, 1,2 mln" }), label: text(55) })), note: text(140, { optional: true }) },
    body: true,
    render(d, k) {
      const b = k.heading(S(d.title));
      const stats = LO(d.stats);
      const note = S(d.note);
      const [top, bottom] = note ? rows(b, 2, 0.25, [0.74, 0.26]) : [b];
      const boxes = cols(top!, stats.length, top!.w * 0.025);
      // Raqam bitta qatorda: quti balandligi bir qatorga yetadigan qilib cheklanadi.
      const val = (bx: Box) => ({ x: bx.x + 0.15, y: bx.y + bx.h * 0.12, w: bx.w - 0.3, h: Math.min(bx.h * 0.4, 1.0) });
      const lab = (bx: Box) => ({ x: bx.x + 0.2, y: bx.y + bx.h * 0.55, w: bx.w - 0.4, h: bx.h * 0.4 });
      const vSize = k.commonSize(stats.map((s, i) => ({ lines: [S(s.value)], box: val(boxes[i]!), bold: true })), 60, 20);
      const lSize = k.commonSize(stats.map((s, i) => ({ lines: [S(s.label)], box: lab(boxes[i]!) })), 20, 14);
      stats.forEach((s, i) => {
        const bx = boxes[i]!;
        k.card(bx);
        k.text([S(s.value)], val(bx), { max: vSize, min: Math.min(vSize, 20), bold: true, color: k.p.accent, font: k.fonts.head, align: "center", valign: "bottom", label: "value" });
        k.text([S(s.label)], lab(bx), { max: lSize, min: Math.min(lSize, 14), align: "center", label: "label" });
      });
      if (bottom && note) k.text([note], bottom, { max: 18, min: 14, color: k.p.muted, italic: true, valign: "middle", label: "note" });
    },
    toList: (d) => ({ title: S(d.title), bullets: [...LO(d.stats).map((s) => `${S(s.value)} — ${S(s.label)}`), S(d.note)].filter(Boolean) }),
  },
  {
    kind: "table",
    label: "Jadval",
    group: "data",
    ai: "Structured comparison in rows and columns. Only facts you are sure about.",
    fields: { title: T(60), heads: list(2, 4, text(22)), rows: list(2, 5, list(2, 4, text(40), { hint: "one cell per heading" })) },
    body: true,
    check(d) {
      const n = LS(d.heads).length;
      return L(d.rows).flatMap((r, i) => (L(r).filter((c) => S(c).trim()).length !== n ? [{ path: `rows[${i}]`, code: "type" as const, message: `must have exactly ${n} non-empty cells, one per heading` }] : []));
    },
    render(d, k) {
      const b = k.heading(S(d.title));
      const heads = LS(d.heads);
      const body = L(d.rows).map((r) => L(r).map(S));
      const n = heads.length;
      const headH = Math.min(0.75, b.h / (body.length + 1.4));
      const rowH = Math.min(1.1, (b.h - headH) / Math.max(1, body.length));
      const widths = heads.map((_, c) => (c === 0 ? 1.15 : 1));
      const colBoxes = cols({ ...b, h: headH }, n, 0, widths);
      const cell = (c: number, y: number, h: number) => inset({ x: colBoxes[c]!.x, y, w: colBoxes[c]!.w, h }, 0.12, 0.05);
      const headSize = k.commonSize(heads.map((h, c) => ({ lines: [h], box: cell(c, b.y, headH), bold: true })), 20, 12);
      const cellSize = k.commonSize(body.flatMap((r, ri) => r.map((v, c) => ({ lines: [v], box: cell(c, b.y + headH + ri * rowH, rowH) }))), 18, 12);
      k.rect({ x: b.x, y: b.y, w: b.w, h: headH }, k.p.accent, { radius: 0.08, role: "table" });
      heads.forEach((h, c) => k.text([h], cell(c, b.y, headH), { max: headSize, min: Math.min(12, headSize), bold: true, color: k.p.onAccent, align: "center", valign: "middle", font: k.fonts.head, label: "th" }));
      body.forEach((r, ri) => {
        const y = b.y + headH + ri * rowH;
        k.rect({ x: b.x, y, w: b.w, h: rowH }, ri % 2 ? k.p.bg : k.p.surface, { transparency: ri % 2 ? 60 : 0 });
        r.slice(0, n).forEach((v, c) => k.text([v], cell(c, y, rowH), { max: cellSize, min: Math.min(12, cellSize), bold: c === 0, align: c === 0 ? "left" : "center", valign: "middle", label: "td" }));
      });
      k.line(b.x, b.y + headH + body.length * rowH, b.x + b.w, b.y + headH + body.length * rowH, k.p.accent, 1.5);
    },
    toList: (d) => ({ title: S(d.title), bullets: L(d.rows).map((r) => L(r).map(S).filter(Boolean).join(" — ")) }),
  },
  ...(
    [
      ["bar_chart", "Ustunli diagramma", "Compare 2-8 quantities. Only real, reliable values; if you do not know exact data, choose another type.", 2, 8, 20],
      ["line_chart", "Chiziqli diagramma", "A trend over 3-12 time points. Only real, reliable values; otherwise choose another type.", 3, 12, 12],
      ["pie_chart", "Doiraviy diagramma", "Shares of a whole (2-6 parts). Only real, reliable values; otherwise choose another type.", 2, 6, 28],
    ] as const
  ).map(
    ([kind, label, ai, min, max, labelMax]): SlideDef => ({
      kind,
      label,
      group: "data",
      ai,
      fields: {
        title: T(60),
        unit: text(12, { optional: true, hint: "unit of the values, e.g. %, mln, km" }),
        items: list(min, max, obj({ label: text(labelMax), value: num(kind === "pie_chart" ? { min: 0 } : {}) })),
        note: text(160, { optional: true, hint: "what the data shows" }),
      },
      body: true,
      check(d) {
        if (kind !== "pie_chart") return [];
        return LO(d.items).reduce((s, i) => s + N(i.value), 0) > 0 ? [] : [{ path: "items", code: "type", message: "values must add up to more than 0" }];
      },
      render(d, k) {
        const b = k.heading(S(d.title));
        const items = LO(d.items);
        const note = S(d.note);
        const [chartBox, noteBoxArea] = note ? cols(b, 2, b.w * 0.03, [0.7, 0.3]) : [b];
        const type = kind === "bar_chart" ? "bar" : kind === "line_chart" ? "line" : "pie";
        const palette = [k.p.accent, k.p.accent2, mix(k.p.accent, k.p.accent2, 0.5), mix(k.p.accent, "FFFFFF", 0.4), mix(k.p.accent2, "000000", 0.25), mix(k.p.accent, "000000", 0.3)];
        k.rect(chartBox!, k.p.surface, { radius: 0.1, transparency: 15 });
        k.chart(
          {
            type,
            labels: items.map((i) => S(i.label)),
            values: items.map((i) => N(i.value)),
            colors: type === "pie" ? palette.slice(0, items.length) : [k.p.accent],
            size: 14,
            ...(S(d.unit) ? { unit: S(d.unit) } : {}),
          },
          inset(chartBox!, 0.2, 0.15),
        );
        if (note && noteBoxArea) noteBox(k, noteBoxArea, note);
      },
      toList: (d) => ({ title: S(d.title), bullets: [...LO(d.items).map((i) => `${S(i.label)}: ${N(i.value)}${S(d.unit) ? ` ${S(d.unit)}` : ""}`), S(d.note)].filter(Boolean) }),
    }),
  ),
  {
    kind: "formula",
    label: "Formula",
    group: "math",
    ai: 'A key formula in LaTeX (e.g. "E = mc^2", "\\frac{a}{b}"), what it means and what each symbol stands for.',
    fields: {
      title: T(60),
      formula: text(220, { hint: "LaTeX without $ signs" }),
      explanation: text(220),
      variables: list(0, 4, obj({ symbol: text(20, { hint: "LaTeX" }), meaning: text(55) }), { optional: true }),
    },
    body: true,
    render(d, k) {
      const b = k.heading(S(d.title));
      const vars = LO(d.variables);
      const [top, mid, bottom] = vars.length ? rows(b, 3, 0.2, [0.36, 0.24, 0.4]) : rows(b, 2, 0.25, [0.55, 0.45]);
      k.rect(top!, k.p.surface, { radius: 0.12 });
      k.math(S(d.formula), inset(top!, 0.3, 0.15), 44, k.p.title);
      k.text([S(d.explanation)], mid!, { max: 22, min: 14, valign: "middle", label: "explanation" });
      if (vars.length && bottom) {
        const cells = grid(bottom, vars.length, vars.length > 2 ? 2 : vars.length, 0.2, 0.1);
        const size = k.commonSize(vars.map((v, i) => ({ lines: [S(v.meaning)], box: { ...cells[i]!, x: cells[i]!.x + cells[i]!.w * 0.32, w: cells[i]!.w * 0.66 } })), 18, 14);
        vars.forEach((v, i) => {
          const c = cells[i]!;
          k.rect(c, k.p.surface, { radius: 0.08, transparency: 30 });
          k.math(S(v.symbol), { x: c.x + 0.1, y: c.y + 0.05, w: c.w * 0.25, h: c.h - 0.1 }, 26, k.p.accent);
          k.text([S(v.meaning)], { x: c.x + c.w * 0.32, y: c.y, w: c.w * 0.66, h: c.h }, { max: size, min: Math.min(14, size), valign: "middle", label: "meaning" });
        });
      }
    },
    toList: (d) => ({ title: S(d.title), bullets: [S(d.formula), S(d.explanation), ...LO(d.variables).map((v) => `${S(v.symbol)} — ${S(v.meaning)}`)].filter(Boolean) }),
  },
  {
    kind: "solution_steps",
    label: "Yechim bosqichlari",
    group: "math",
    ai: "A worked example: the problem, 2-4 solution steps (each may have a LaTeX expression) and the answer.",
    fields: {
      title: T(60),
      problem: text(130),
      steps: list(2, 4, obj({ text: text(75), math: text(80, { optional: true, hint: "LaTeX" }) })),
      answer: text(90),
    },
    body: true,
    render(d, k) {
      const b = k.heading(S(d.title));
      const steps = LO(d.steps);
      const [prob, mid, ans] = rows(b, 3, 0.15, [0.19, 0.65, 0.16]);
      k.card(prob!, { bar: k.p.accent2 });
      k.text([S(d.problem)], inset(prob!, 0.25, 0.07), { max: 20, min: 14, bold: true, valign: "middle", label: "problem" });
      const lines = rows(mid!, steps.length, 0.08);
      const hasMath = steps.some((s) => S(s.math));
      const textW = hasMath ? 0.5 : 0.92;
      const size = k.commonSize(steps.map((s, i) => ({ lines: [S(s.text)], box: { ...lines[i]!, x: lines[i]!.x + 0.6, w: lines[i]!.w * textW - 0.6 } })), 19, 14);
      steps.forEach((s, i) => {
        const l = lines[i]!;
        const dot = Math.min(0.44, l.h * 0.75);
        k.badge({ x: l.x, y: l.y + (l.h - dot) / 2, w: dot, h: dot }, String(i + 1), k.p.accent, k.p.onAccent, 16, i + 1);
        k.text([S(s.text)], { ...l, x: l.x + 0.6, w: l.w * textW - 0.6 }, { max: size, min: Math.min(14, size), valign: "middle", label: "step" });
        if (S(s.math)) k.math(S(s.math), { x: l.x + l.w * 0.52, y: l.y, w: l.w * 0.48, h: l.h }, 26, k.p.title, "left");
      });
      k.rect(ans!, k.p.accent, { radius: 0.1 });
      k.text([S(d.answer)], inset(ans!, 0.3, 0.06), { max: 22, min: 14, bold: true, color: k.p.onAccent, valign: "middle", label: "answer" });
    },
    toList: (d) => ({ title: S(d.title), bullets: [S(d.problem), ...LO(d.steps).map((s) => [S(s.text), S(s.math)].filter(Boolean).join(" ")), S(d.answer)].filter(Boolean) }),
  },
  {
    kind: "task",
    label: "Topshiriq",
    group: "practice",
    ai: "An exercise for the audience, optionally with sub-questions; the answer goes to the speaker notes only.",
    fields: { title: T(60), task: text(300), parts: list(0, 4, text(80), { optional: true }), answer: text(220, { optional: true, hint: "not shown on the slide" }) },
    body: true,
    render(d, k) {
      const b = k.heading(S(d.title));
      const parts = LS(d.parts);
      k.card(b, { bar: k.p.accent2 });
      const inner = inset(b, 0.35, 0.3);
      const icon = Math.min(0.8, inner.h * 0.2);
      k.badge({ x: inner.x, y: inner.y, w: icon, h: icon }, "✎", k.p.accent2, k.p.onAccent, 26);
      const [tb, pb] = parts.length ? rows({ ...inner, x: inner.x + icon + 0.3, w: inner.w - icon - 0.3 }, 2, 0.2, [0.45, 0.55]) : [{ ...inner, x: inner.x + icon + 0.3, w: inner.w - icon - 0.3 }];
      k.text([S(d.task)], tb!, { max: 24, min: 14, bold: parts.length > 0, valign: parts.length ? "bottom" : "middle", label: "task" });
      if (pb && parts.length) k.text(parts.map((p, i) => `${"abcd"[i]}) ${p}`), pb, { max: 20, min: 14, label: "parts" });
    },
    toList: (d) => ({ title: S(d.title), bullets: [S(d.task), ...LS(d.parts)] }),
    answers: (d) => S(d.answer) || undefined,
  },
  {
    kind: "discussion",
    label: "Muhokama",
    group: "practice",
    ai: "2-4 open questions for discussion with the audience.",
    fields: { title: T(60), questions: list(2, 4, text(130)) },
    body: true,
    render(d, k) {
      const b = k.heading(S(d.title));
      const qs = LS(d.questions);
      const boxes = grid(b, qs.length, 2, b.w * 0.03, b.h * 0.06);
      const icon = Math.min(0.6, boxes[0]!.h * 0.3);
      const tb = (bx: Box) => ({ x: bx.x + icon + 0.4, y: bx.y + 0.15, w: bx.w - icon - 0.6, h: bx.h - 0.3 });
      const size = k.commonSize(qs.map((q, i) => ({ lines: [q], box: tb(boxes[i]!) })), 22, 14);
      qs.forEach((q, i) => {
        const bx = boxes[i]!;
        k.card(bx, { bar: false });
        k.badge({ x: bx.x + 0.2, y: bx.y + (bx.h - icon) / 2, w: icon, h: icon }, "?", k.acc(i), k.on(k.acc(i)), 26, i + 1);
        k.text([q], tb(bx), { max: size, min: Math.min(14, size), valign: "middle", label: "question" });
      });
    },
    toList: (d) => ({ title: S(d.title), bullets: LS(d.questions) }),
  },
  {
    kind: "fill_blanks",
    label: "Boʻsh joyni toʻldiring",
    group: "practice",
    ai: 'Sentences with one gap each, written as "___", plus the missing word; the words are shown shuffled.',
    fields: { title: T(60), sentences: list(2, 5, obj({ text: text(120, { hint: 'contains "___"' }), answer: text(20) })) },
    body: true,
    check(d) {
      return LO(d.sentences).flatMap((s, i) => (/_{2,}/.test(S(s.text)) ? [] : [{ path: `sentences[${i}].text`, code: "type" as const, message: 'must contain the gap "___"' }]));
    },
    render(d, k) {
      const b = k.heading(S(d.title));
      const ss = LO(d.sentences);
      const [top, bank] = rows(b, 2, 0.25, [0.78, 0.22]);
      const lines = ss.map((s, i) => `${i + 1}. ${S(s.text).replace(/_{2,}/g, "________")}`);
      k.text(lines, top!, { max: 22, min: 14, label: "sentences" });
      const words = derange(ss.length, lines.join()).map((i) => S(ss[i]!.answer));
      k.rect(bank!, k.p.surface, { radius: 0.12, stroke: { color: k.p.accent, width: 1.25 } });
      const chips = cols(inset(bank!, 0.2, 0.15), words.length, 0.15);
      const size = k.commonSize(words.map((w, i) => ({ lines: [w], box: inset(chips[i]!, 0.08, 0.02), bold: true })), 20, 12);
      words.forEach((w, i) => {
        k.rect(chips[i]!, k.p.accent, { radius: 0.12 });
        k.text([w], inset(chips[i]!, 0.08, 0.02), { max: size, min: Math.min(12, size), bold: true, color: k.p.onAccent, align: "center", valign: "middle", label: "word" });
      });
    },
    toList: (d) => ({ title: S(d.title), bullets: LO(d.sentences).map((s) => S(s.text).replace(/_{2,}/g, `[${S(s.answer)}]`)) }),
    answers: (d) =>
      LO(d.sentences)
        .map((s, i) => `${i + 1}) ${S(s.answer)}`)
        .join("; "),
  },
  {
    kind: "true_false",
    label: "Toʻgʻri / notoʻgʻri",
    group: "practice",
    ai: "3-6 statements the audience marks true or false; give the correct answer for each.",
    fields: { title: T(60), statements: list(3, 6, obj({ text: text(120), answer: bool() })) },
    body: true,
    render(d, k) {
      const b = k.heading(S(d.title));
      const st = LO(d.statements);
      const lines = rows(b, st.length, Math.min(0.14, b.h * 0.025));
      const mark = Math.min(0.5, lines[0]!.h * 0.7);
      const tb = (l: Box) => ({ x: l.x + 0.75, y: l.y, w: l.w - 0.75 - mark * 2 - 0.6, h: l.h });
      const size = k.commonSize(st.map((s, i) => ({ lines: [S(s.text)], box: tb(lines[i]!) })), 20, 14);
      st.forEach((s, i) => {
        const l = lines[i]!;
        k.rect(l, k.p.surface, { radius: 0.08 });
        const dot = Math.min(0.42, l.h * 0.7);
        k.badge({ x: l.x + 0.15, y: l.y + (l.h - dot) / 2, w: dot, h: dot }, String(i + 1), k.p.accent, k.p.onAccent, 16, i + 1);
        k.text([S(s.text)], tb(l), { max: size, min: Math.min(14, size), valign: "middle", label: "statement" });
        ["✓", "✗"].forEach((sym, j) => {
          const x = l.x + l.w - (2 - j) * (mark + 0.15) - 0.1;
          k.rect({ x, y: l.y + (l.h - mark) / 2, w: mark, h: mark }, k.p.bg, { radius: 0.06, stroke: { color: j ? "C0392B" : "2E8B57", width: 1.5 } });
          k.text([sym], { x, y: l.y + (l.h - mark) / 2, w: mark, h: mark }, { max: 18, min: 10, bold: true, color: j ? "C0392B" : "2E8B57", align: "center", valign: "middle", label: "mark" });
        });
      });
    },
    toList: (d) => ({ title: S(d.title), bullets: LO(d.statements).map((s) => S(s.text)) }),
    answers: (d) =>
      LO(d.statements)
        .map((s, i) => `${i + 1}) ${s.answer ? "✓" : "✗"}`)
        .join("; "),
  },
  {
    kind: "matching",
    label: "Moslashtirish",
    group: "practice",
    ai: "3-5 pairs to match (term ↔ description); write them as correct pairs, they are shuffled on the slide.",
    fields: { title: T(60), pairs: list(3, 5, obj({ left: text(35), right: text(80) })) },
    body: true,
    render(d, k) {
      const b = k.heading(S(d.title));
      const pairs = LO(d.pairs);
      const order = derange(pairs.length, pairs.map((p) => S(p.left)).join());
      const [lc, , rc] = cols(b, 3, 0.1, [0.36, 0.06, 0.58]);
      const lL = rows(lc!, pairs.length, Math.min(0.16, b.h * 0.03));
      const rL = rows(rc!, pairs.length, Math.min(0.16, b.h * 0.03));
      const tb = (l: Box) => ({ x: l.x + 0.7, y: l.y, w: l.w - 0.85, h: l.h });
      const lSize = k.commonSize(pairs.map((p, i) => ({ lines: [S(p.left)], box: tb(lL[i]!), bold: true })), 20, 14);
      const rSize = k.commonSize(order.map((o, i) => ({ lines: [S(pairs[o]!.right)], box: tb(rL[i]!) })), 19, 14);
      pairs.forEach((p, i) => {
        const l = lL[i]!;
        const dot = Math.min(0.44, l.h * 0.7);
        k.card(l, { bar: false });
        k.badge({ x: l.x + 0.15, y: l.y + (l.h - dot) / 2, w: dot, h: dot }, String(i + 1), k.p.accent, k.p.onAccent, 16, i + 1);
        k.text([S(p.left)], tb(l), { max: lSize, min: Math.min(14, lSize), bold: true, valign: "middle", label: "left" });
      });
      order.forEach((o, i) => {
        const r = rL[i]!;
        const dot = Math.min(0.44, r.h * 0.7);
        k.card(r, { bar: false });
        k.badge({ x: r.x + 0.15, y: r.y + (r.h - dot) / 2, w: dot, h: dot }, LETTERS[i]!, k.p.accent2, k.p.onAccent, 16, i + 1);
        k.text([S(pairs[o]!.right)], tb(r), { max: rSize, min: Math.min(14, rSize), valign: "middle", label: "right" });
      });
    },
    toList: (d) => ({ title: S(d.title), bullets: LO(d.pairs).map((p) => `${S(p.left)} — ${S(p.right)}`) }),
    answers: (d) => {
      const pairs = LO(d.pairs);
      const order = derange(pairs.length, pairs.map((p) => S(p.left)).join());
      return pairs.map((_, i) => `${i + 1}–${LETTERS[order.indexOf(i)]}`).join(", ");
    },
  },
  {
    kind: "did_you_know",
    label: "Bilasizmi?",
    group: "text",
    ai: "One surprising but true and well-documented fact related to the topic.",
    fields: { title: text(40, { hint: 'e.g. "Did you know?" in the presentation language' }), fact: text(260), detail: text(160, { optional: true }) },
    body: true,
    render(d, k) {
      const a = k.area;
      const icon = Math.min(a.h * 0.42, a.w * 0.22);
      k.badge({ x: a.x + a.w * 0.04, y: a.y + (a.h - icon) / 2, w: icon, h: icon }, "!", k.p.accent, k.p.onAccent, 96);
      const right = { x: a.x + a.w * 0.08 + icon, y: a.y + a.h * 0.08, w: a.w * 0.88 - icon, h: a.h * 0.84 };
      const detail = S(d.detail);
      const [t, f, de] = rows(right, 3, 0.15, detail ? [0.2, 0.52, 0.28] : [0.22, 0.78, 0.0001]);
      k.text([S(d.title)], t!, { max: 36, min: 20, bold: true, color: k.p.accent, font: k.fonts.head, valign: "bottom", label: "title" });
      k.text([S(d.fact)], f!, { max: 28, min: 16, color: k.p.title, valign: "middle", label: "fact" });
      if (detail) k.text([detail], de!, { max: 18, min: 14, color: k.p.muted, label: "detail" });
    },
    toList: (d) => ({ title: S(d.title), bullets: [S(d.fact), S(d.detail)].filter(Boolean) }),
  },
  {
    kind: "vocabulary",
    label: "Lugʻat",
    group: "text",
    ai: "3-6 terms with short meanings (glossary, foreign-language words).",
    fields: { title: T(60), terms: list(3, 6, obj({ term: text(26), meaning: text(90) })) },
    body: true,
    render(d, k) {
      const b = k.heading(S(d.title));
      const terms = LO(d.terms);
      const lines = rows(b, terms.length, Math.min(0.12, b.h * 0.02));
      const [tc, mc] = cols(b, 2, 0.25, [0.32, 0.68]);
      const termSize = k.commonSize(terms.map((t, i) => ({ lines: [S(t.term)], box: inset({ x: tc!.x, y: lines[i]!.y, w: tc!.w, h: lines[i]!.h }, 0.2, 0.05), bold: true })), 22, 14);
      const meanSize = k.commonSize(terms.map((t, i) => ({ lines: [S(t.meaning)], box: inset({ x: mc!.x, y: lines[i]!.y, w: mc!.w, h: lines[i]!.h }, 0.05) })), 20, 14);
      terms.forEach((t, i) => {
        const l = lines[i]!;
        k.rect(l, i % 2 ? k.p.bg : k.p.surface, { radius: 0.08, transparency: i % 2 ? 60 : 0 });
        k.rect({ x: tc!.x, y: l.y, w: tc!.w, h: l.h }, mix(k.p.accent, k.p.surface, 0.82), { radius: 0.08 });
        k.text([S(t.term)], inset({ x: tc!.x, y: l.y, w: tc!.w, h: l.h }, 0.2, 0.05), { max: termSize, min: Math.min(14, termSize), bold: true, color: k.p.accent, valign: "middle", label: "term" });
        k.text([S(t.meaning)], inset({ x: mc!.x, y: l.y, w: mc!.w, h: l.h }, 0.05), { max: meanSize, min: Math.min(14, meanSize), valign: "middle", label: "meaning" });
      });
    },
    toList: (d) => ({ title: S(d.title), bullets: LO(d.terms).map((t) => `${S(t.term)} — ${S(t.meaning)}`) }),
  },
  {
    kind: "code",
    label: "Kod",
    group: "math",
    ai: "A short program or code fragment (informatics, programming); real, runnable code.",
    fields: { title: T(60), language: text(20), code: text(650, { multiline: 13, hint: "use \\n for new lines, at most 60 characters per line" }), explanation: text(220, { optional: true }) },
    body: true,
    render(d, k) {
      const b = k.heading(S(d.title));
      const exp = S(d.explanation);
      const [cb, eb] = exp ? cols(b, 2, b.w * 0.03, [0.64, 0.36]) : [b];
      k.rect(cb!, "1E2230", { radius: 0.12 });
      const bar = Math.min(0.45, cb!.h * 0.1);
      ["FF5F56", "FFBD2E", "27C93F"].forEach((c, i) => k.ellipse({ x: cb!.x + 0.2 + i * 0.25, y: cb!.y + (bar - 0.15) / 2 + 0.05, w: 0.15, h: 0.15 }, c));
      k.text([S(d.language)], { x: cb!.x + cb!.w - 2.2, y: cb!.y + 0.02, w: 2, h: bar }, { max: 14, min: 10, color: "9AA4BF", align: "right", valign: "middle", mono: true, label: "lang" });
      const lines = S(d.code).split("\n");
      k.text(lines.map((l) => l.replace(/ /g, "\u00A0") || "\u00A0"), inset({ ...cb!, y: cb!.y + bar, h: cb!.h - bar }, 0.3, 0.15), { max: 18, min: 11, color: "E6E9F2", mono: true, label: "code" });
      if (exp && eb) noteBox(k, eb, exp);
    },
    toList: (d) => ({ title: S(d.title), bullets: [S(d.explanation), ...S(d.code).split("\n").slice(0, 4)].filter(Boolean) }),
  },
  {
    kind: "quiz",
    label: "Test savoli",
    group: "practice",
    ai: "A multiple-choice question with 3-4 options; answer is the index (0-based) of the correct option.",
    fields: { question: text(160), options: list(3, 4, text(80)), answer: index(3, "0-based index of the correct option") },
    body: true,
    check(d) {
      return N(d.answer) < LS(d.options).length ? [] : [{ path: "answer", code: "type", message: "must point to an existing option" }];
    },
    render(d, k) {
      const a = k.area;
      const qh = Math.min(1.7, a.h * 0.28);
      k.rect({ x: a.x, y: a.y, w: a.w, h: qh }, k.p.accent, { radius: 0.12 });
      k.text([S(d.question)], inset({ x: a.x, y: a.y, w: a.w, h: qh }, 0.35, 0.12), { max: 30, min: 18, bold: true, color: k.p.onAccent, font: k.fonts.head, valign: "middle", label: "question" });
      const opts = LS(d.options);
      const body = { x: a.x, y: a.y + qh + 0.35, w: a.w, h: a.h - qh - 0.35 };
      const boxes = grid(body, opts.length, 2, body.w * 0.03, body.h * 0.08);
      const letter = Math.min(0.6, boxes[0]!.h * 0.55);
      const tb = (bx: Box) => ({ x: bx.x + letter + 0.45, y: bx.y + 0.1, w: bx.w - letter - 0.6, h: bx.h - 0.2 });
      const size = k.commonSize(opts.map((o, i) => ({ lines: [o], box: tb(boxes[i]!) })), 24, 14);
      opts.forEach((o, i) => {
        const bx = boxes[i]!;
        k.card(bx, { bar: false, stroke: true });
        k.badge({ x: bx.x + 0.2, y: bx.y + (bx.h - letter) / 2, w: letter, h: letter }, LETTERS[i]!, k.p.accent2, k.p.onAccent, 22, i + 1);
        k.text([o], tb(bx), { max: size, min: Math.min(14, size), valign: "middle", label: "option" });
      });
    },
    toList: (d) => ({ title: S(d.question), bullets: LS(d.options).map((o, i) => `${LETTERS[i]}) ${o}`) }),
    answers: (d) => {
      const i = N(d.answer);
      return LS(d.options)[i] ? `${LETTERS[i]}) ${LS(d.options)[i]}` : undefined;
    },
  },
  {
    kind: "summary",
    label: "Xulosa",
    group: "frame",
    ai: "Last slide before the thank-you slide: the main conclusions.",
    fields: { title: text(40), points: list(3, 6, text(95)) },
    body: false,
    render(d, k) {
      const b = k.heading(S(d.title));
      k.rect(b, k.p.surface, { radius: 0.15 });
      k.rect({ x: b.x, y: b.y, w: 0.13, h: b.h }, k.p.accent);
      const pts = LS(d.points);
      const inner = inset({ ...b, x: b.x + 0.13, w: b.w - 0.13 }, 0.35, 0.3);
      const lines = rows(inner, pts.length, Math.min(0.15, inner.h * 0.03));
      const size = k.commonSize(pts.map((p, i) => ({ lines: [p], box: { ...lines[i]!, x: lines[i]!.x + 0.6, w: lines[i]!.w - 0.6 } })), 22, 14);
      pts.forEach((p, i) => {
        const l = lines[i]!;
        const dot = Math.min(0.4, l.h * 0.7);
        k.badge({ x: l.x, y: l.y + (l.h - dot) / 2, w: dot, h: dot }, "✓", k.p.accent, k.p.onAccent, 16, i + 1);
        k.text([p], { ...l, x: l.x + 0.6, w: l.w - 0.6 }, { max: size, min: Math.min(14, size), valign: "middle", label: "point" });
      });
    },
    toList: (d) => ({ title: S(d.title), bullets: LS(d.points) }),
  },
  {
    kind: "thanks",
    label: "Rahmat",
    group: "frame",
    ai: "Closing slide (made by the system).",
    fields: { title: text(40), subtitle: text(90, { optional: true }) },
    cover: true,
    body: false,
    render(d, k, ctx) {
      const box = ctx.coverTitleBox;
      const a = k.area;
      if (box) {
        const c = coverBoxes(box, ctx.coverRule, a, Boolean(S(d.subtitle)), 0);
        k.text([S(d.title)], c.title, { max: 56, min: 26, bold: true, color: k.p.title, font: k.fonts.head, align: box.align, valign: "middle", label: "title" });
        if (c.sub) k.text([S(d.subtitle)], c.sub, { max: 22, min: 14, color: k.p.text, align: box.align, label: "subtitle" });
        return;
      }
      // Xavfsiz hudud markazida: sarlavha, urgʻu chizigʻi, taglavha.
      const main = { x: a.x, y: a.y + a.h * 0.18, w: a.w, h: a.h * 0.34 };
      k.text([S(d.title)], main, { max: 56, min: 26, bold: true, color: k.p.title, font: k.fonts.head, align: "center", valign: "bottom", label: "title" });
      const barY = main.y + main.h + 0.12;
      k.rect({ x: a.x + (a.w - 1.4) / 2, y: barY, w: 1.4, h: 0.07 }, k.p.accent, { role: "titleRule" });
      const y = barY + 0.25;
      k.text([S(d.subtitle)], { x: main.x + a.w * 0.08, y, w: main.w * 0.84, h: Math.min(1.2, a.y + a.h - y) }, { max: 22, min: 14, color: k.p.text, align: "center", label: "subtitle" });
    },
    toList: (d) => ({ title: S(d.title), bullets: [S(d.subtitle)].filter(Boolean) }),
  },
  {
    kind: "bullets",
    label: "Oddiy roʻyxat",
    group: "text",
    ai: "Plain list (fallback).",
    fields: { title: T(70), bullets: list(1, 6, text(170)) },
    body: false,
    render(d, k) {
      const b = k.heading(S(d.title));
      k.text(LS(d.bullets), inset(b, 0.1, 0.05), { max: 24, min: 14, bullet: true, label: "bullets" });
    },
    toList: (d) => ({ title: S(d.title), bullets: LS(d.bullets) }),
  },
];

export const SLIDE_DEFS: Record<SlideKind, SlideDef> = Object.fromEntries(defs.map((d) => [d.kind, d])) as Record<SlideKind, SlideDef>;

/** AI asosiy qismda tanlay oladigan turlar. */
export const BODY_KINDS: SlideKind[] = SLIDE_KINDS.filter((k) => SLIDE_DEFS[k].body);
