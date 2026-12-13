/**
 * Foydalanuvchi qoʻlda tahrirlagan elementlar (Canva/PowerPoint kabi): joyi, rangi, shrifti, matni.
 * Maket (SlideLayout) elementlariga render oxirida qoʻllanadi, shuning uchun preview (SVG) va .pptx bir xil.
 * Override yoʻq boʻlsa chiqish aynan oldingidek.
 */
import { isSlideKind } from "./registry.js";
import { SLIDE_H, SLIDE_W, type DeckElement, type Run, type SlideLayout } from "../deck.js";

/** dx/dy/w/h — slayd foizida (w/h mutlaq oʻlcham). Qolganlari element turiga qarab. */
export interface ElementOverride {
  dx?: number;
  dy?: number;
  w?: number;
  h?: number;
  /** Matn rangi */
  color?: string;
  /** Shakl toʻldirish rangi */
  fill?: string;
  /** Chiziq (yoki shakl hoshiyasi) rangi */
  lineColor?: string;
  /** Chiziq/hoshiya qalinligi (pt) */
  lineWidth?: number;
  fontFamily?: string;
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  align?: "left" | "center" | "right";
  /** Matn (qatorlar "\n" bilan) */
  text?: string;
  /** Aylantirish (daraja) */
  rot?: number;
  underline?: boolean;
  /** Matn boʻlaklari (rich text) */
  runs?: Run[];
  /** Element oʻchirilgan */
  hidden?: boolean;
  /** Nusxa: shu asl element id sidan yasaladi (Ctrl+D) */
  copyOf?: string;
  /** Qatlam tartibi: kichigi orqada (yoʻq boʻlsa — element tartibi) */
  z?: number;
  /** Guruh id si: bir guruhdagilar birga tanlanadi va suriladi */
  group?: string;
}

/** { [slayd tartibi (0 dan)]: { [element id]: override } } */
export type DeckOverrides = Record<string, Record<string, ElementOverride>>;

/** Xavfsiz shriftlar (hamma qurilmada oʻzbek/kirill harflari bor). */
export const FONT_CHOICES = ["Calibri", "Arial", "Segoe UI", "Tahoma", "Candara", "Corbel", "Bahnschrift", "Cambria", "Times New Roman", "Ink Free"] as const;

const HEX = /^[0-9A-F]{6}$/i;
const hex = (v: unknown): string | undefined => {
  const s = typeof v === "string" ? v.replace(/^#/, "") : "";
  return HEX.test(s) ? s.toUpperCase() : undefined;
};

const finite = (v: unknown, min: number, max: number): number | undefined => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : undefined);

/** Ichkaridan kelgan (ishonchsiz) qiymatni toza ElementOverride ga aylantiradi. */
export function cleanOverride(raw: unknown): ElementOverride | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const out: ElementOverride = {};
  const set = <K extends keyof ElementOverride>(k: K, v: ElementOverride[K] | undefined) => {
    if (v !== undefined) out[k] = v;
  };
  set("dx", finite(r.dx, -100, 100));
  set("dy", finite(r.dy, -100, 100));
  set("w", finite(r.w, 0, 100));
  set("h", finite(r.h, 0, 100));
  set("color", hex(r.color));
  set("fill", hex(r.fill));
  set("lineColor", hex(r.lineColor));
  set("lineWidth", finite(r.lineWidth, 0, 20));
  if (typeof r.fontFamily === "string" && (FONT_CHOICES as readonly string[]).includes(r.fontFamily)) out.fontFamily = r.fontFamily;
  set("fontSize", finite(r.fontSize, 6, 200));
  if (typeof r.bold === "boolean") out.bold = r.bold;
  if (typeof r.italic === "boolean") out.italic = r.italic;
  if (r.align === "left" || r.align === "center" || r.align === "right") out.align = r.align;
  if (typeof r.text === "string") out.text = r.text.slice(0, 2000);
  set("rot", finite(r.rot, -360, 360));
  if (typeof r.underline === "boolean") out.underline = r.underline;
  if (Array.isArray(r.runs)) {
    const runs: Run[] = [];
    for (const x of r.runs.slice(0, 300)) {
      if (!x || typeof x !== "object" || typeof (x as Run).t !== "string") continue;
      const q = x as Record<string, unknown>;
      const run: Run = { t: (q.t as string).slice(0, 2000) };
      const c = hex(q.c);
      if (c) run.c = c;
      if (typeof q.b === "boolean") run.b = q.b;
      if (typeof q.i === "boolean") run.i = q.i;
      if (typeof q.u === "boolean") run.u = q.u;
      const s = finite(q.s, 6, 200);
      if (s !== undefined) run.s = s;
      runs.push(run);
    }
    if (runs.length) out.runs = runs;
  }
  if (r.hidden === true) out.hidden = true;
  if (typeof r.copyOf === "string" && /^[\w.~-]{1,60}$/.test(r.copyOf)) out.copyOf = r.copyOf;
  set("z", finite(r.z, -10000, 10000));
  if (typeof r.group === "string" && /^[\w-]{1,30}$/.test(r.group)) out.group = r.group;
  return Object.keys(out).length ? out : undefined;
}

/** Butun override obyektini tozalaydi va hajmini cheklaydi (API uchun). */
export function cleanOverrides(raw: unknown): DeckOverrides {
  const out: DeckOverrides = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [slide, els] of Object.entries(raw as Record<string, unknown>).slice(0, 300)) {
    if (!/^\d{1,3}$/.test(slide) || !els || typeof els !== "object") continue;
    const clean: Record<string, ElementOverride> = {};
    for (const [id, o] of Object.entries(els as Record<string, unknown>).slice(0, 300)) {
      const c = /^[\w.~-]{1,60}$/.test(id) ? cleanOverride(o) : undefined;
      if (c) clean[id] = c;
    }
    if (Object.keys(clean).length) out[slide] = clean;
  }
  return out;
}

/** Shablon element sozlamalarini tozalaydi: { [slayd turi]: { [element id]: override } } (admin API uchun). */
export function cleanTemplateElements(raw: unknown): Record<string, Record<string, ElementOverride>> {
  const out: Record<string, Record<string, ElementOverride>> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [kind, els] of Object.entries(raw as Record<string, unknown>)) {
    if (!isSlideKind(kind)) continue;
    // Bitta "0" kalitli DeckOverrides sifatida tozalanadi
    const clean = cleanOverrides({ "0": els })["0"];
    if (clean) out[kind] = clean;
  }
  return out;
}

/** Shablon bezaklari sozlamalarini tozalaydi: faqat cover/content, `decor-N` idlar, joy/oʻlcham/aylantirish/yashirish. */
export function cleanDecor(raw: unknown): { cover?: Record<string, ElementOverride>; content?: Record<string, ElementOverride> } {
  const out: { cover?: Record<string, ElementOverride>; content?: Record<string, ElementOverride> } = {};
  if (!raw || typeof raw !== "object") return out;
  for (const layout of ["cover", "content"] as const) {
    const m = (raw as Record<string, unknown>)[layout];
    if (!m || typeof m !== "object") continue;
    const only = Object.fromEntries(Object.entries(m as Record<string, unknown>).filter(([id]) => /^decor-\d{1,3}$/.test(id)));
    const clean = cleanOverrides({ "0": only })["0"];
    if (clean) out[layout] = clean;
  }
  return out;
}

/** Elementlarga override qoʻllaydi (joyida): oʻchirish, nusxa, qatlam tartibi, joy, rang, shrift. Id si yoʻq elementlar (shablon bezagi) tegilmaydi va orqada qoladi. */
export function applyOverrides(elements: DeckElement[], map: Record<string, ElementOverride> | undefined): void {
  if (!map) return;
  const fixed = elements.filter((e) => !e.id);
  const live = elements.filter((e) => e.id);
  // Nusxalar asl elementdan (oʻzgartirilmagan holda) yasaladi, keyin oʻz override i qoʻllanadi
  const copies: DeckElement[] = [];
  for (const [id, o] of Object.entries(map)) {
    if (!o.copyOf || live.some((e) => e.id === id)) continue;
    const src = live.find((e) => e.id === o.copyOf);
    if (src) copies.push({ ...(JSON.parse(JSON.stringify(src)) as DeckElement), id });
  }
  const keyed: { e: DeckElement; key: number }[] = [];
  [...live, ...copies].forEach((e, i) => {
    const o = map[e.id!];
    if (o?.hidden) return;
    if (o) applyOne(e, o);
    keyed.push({ e, key: o?.z ?? i });
  });
  keyed.sort((a, b) => a.key - b.key);
  elements.splice(0, elements.length, ...fixed, ...keyed.map((k) => k.e));
}

function applyOne(e: DeckElement, o: ElementOverride): void {
  e.x += ((o.dx ?? 0) / 100) * SLIDE_W;
  e.y += ((o.dy ?? 0) / 100) * SLIDE_H;
  if (o.rot) e.rot = o.rot;
  if (o.w !== undefined) e.w = (o.w / 100) * SLIDE_W;
  if (o.h !== undefined) e.h = (o.h / 100) * SLIDE_H;
  switch (e.kind) {
    case "text":
      if (o.color) {
        e.color = o.color;
        if (e.bullet) e.bulletColor = o.color;
      }
      if (o.fontFamily) e.font = o.fontFamily;
      if (o.fontSize) e.size = o.fontSize;
      if (o.bold !== undefined) e.bold = o.bold;
      if (o.italic !== undefined) e.italic = o.italic;
      if (o.align) e.align = o.align;
      if (o.underline !== undefined) e.underline = o.underline;
      if (o.runs?.length) e.runs = o.runs;
      if (o.text !== undefined) {
        const lines = o.text.split("\n").map((l) => l.trim()).filter(Boolean);
        if (lines.length) e.lines = lines;
      }
      break;
    case "rect":
    case "ellipse":
      if (o.fill) e.fill = o.fill;
      if (o.lineColor || o.lineWidth !== undefined) {
        const width = o.lineWidth ?? e.stroke?.width ?? 1;
        e.stroke = width > 0 ? { color: o.lineColor ?? e.stroke?.color ?? "000000", width } : undefined;
      }
      break;
    case "poly":
      if (o.fill) e.fill = o.fill;
      break;
    case "line":
      if (o.lineColor ?? o.color) e.color = (o.lineColor ?? o.color)!;
      if (o.lineWidth !== undefined) e.width = Math.max(0.25, o.lineWidth);
      break;
    default:
      break;
  }
}

/** Tayyor maketning nusxasiga override qoʻllaydi (tahrirlagich: asl maketni qayta chizmasdan). */
export function layoutWithOverrides(layout: SlideLayout, map: Record<string, ElementOverride> | undefined): SlideLayout {
  const elements = (JSON.parse(JSON.stringify(layout.elements)) as DeckElement[]).map((e) => e);
  applyOverrides(elements, map);
  return { ...layout, elements };
}

/** Slayd elementlarining id si (tahrirlanadiganlar). */
/** Tahrirlanadigan elementlar. Shablon bezaklari (`decor-N`) faqat admin tahrirlagichida (`withDecor`). */
export const editableOf = (layout: SlideLayout, withDecor = false): DeckElement[] => layout.elements.filter((e) => Boolean(e.id) && (withDecor || !e.id!.startsWith("decor-")));
