import { MIN_FONT, SLIDE_H, SLIDE_W, charsPerLine, fitsBox, layoutSlide, textRows, type SlideData } from "./deck.js";
import type { DeckTheme } from "./templates.js";

/**
 * Slayd turlari tizimi.
 *
 * AI faqat shu turlardan foydalanadi. Har bir shablon har bir tur uchun maydonlar (placeholder)
 * boʻyicha limitlarga ega: belgilar, qatorlar, bandlar soni va minimal shrift. Limitlar shablonning
 * haqiqiy maketidan (matn qutisining oʻlchami va shrifti) hisoblanadi va admin tahrirlay oladi.
 */
export const SLIDE_TYPES = ["title", "content", "two_column", "table", "quote", "conclusion", "thanks"] as const;
export type SlideType = (typeof SLIDE_TYPES)[number];

/** Shablon faollashishi uchun majburiy turlar. */
export const REQUIRED_SLIDE_TYPES: readonly SlideType[] = ["title", "content", "conclusion"];

/** AI tanlay oladigan turlar (titul va rahmat slaydlarini kod yasaydi; yakunni oxirgi slayd sifatida kod belgilaydi). */
export const BODY_SLIDE_TYPES: readonly SlideType[] = ["content", "two_column", "table", "quote"];

export const SLIDE_TYPE_LABELS: Record<SlideType, string> = {
  title: "Titul",
  content: "Sarlavha + bandlar",
  two_column: "Ikki ustun",
  table: "Jadval",
  quote: "Iqtibos",
  conclusion: "Xulosa",
  thanks: "Rahmat",
};

export const isSlideType = (value: unknown): value is SlideType => typeof value === "string" && (SLIDE_TYPES as readonly string[]).includes(value);

/** line: bitta matn; list: ustma-ust bandlar; row: yonma-yon ustun nomlari; cells: jadval kataklari */
export type FieldKind = "line" | "list" | "row" | "cells";

export interface FieldSpec {
  name: string;
  kind: FieldKind;
  required: boolean;
  label: string;
}

/** Har bir turning maydonlari ({{title}}, {{bullets}}, {{left}}… ga mos). */
export const SLIDE_FIELDS: Record<SlideType, FieldSpec[]> = {
  title: [
    { name: "title", kind: "line", required: true, label: "Sarlavha" },
    { name: "subtitle", kind: "line", required: false, label: "Taglavha" },
  ],
  content: [
    { name: "title", kind: "line", required: true, label: "Sarlavha" },
    { name: "bullets", kind: "list", required: true, label: "Bandlar" },
  ],
  two_column: [
    { name: "title", kind: "line", required: true, label: "Sarlavha" },
    { name: "left", kind: "list", required: true, label: "Chap ustun" },
    { name: "right", kind: "list", required: true, label: "Oʻng ustun" },
  ],
  table: [
    { name: "title", kind: "line", required: true, label: "Sarlavha" },
    { name: "heads", kind: "row", required: true, label: "Ustun nomlari" },
    { name: "rows", kind: "cells", required: true, label: "Jadval qatorlari" },
  ],
  quote: [
    { name: "quote", kind: "line", required: true, label: "Iqtibos" },
    { name: "author", kind: "line", required: true, label: "Muallif" },
  ],
  conclusion: [
    { name: "title", kind: "line", required: true, label: "Sarlavha" },
    { name: "bullets", kind: "list", required: true, label: "Bandlar" },
  ],
  thanks: [
    { name: "title", kind: "line", required: true, label: "Sarlavha" },
    { name: "subtitle", kind: "line", required: false, label: "Taglavha" },
  ],
};

/** Bitta maydon limiti (bazada JSON sifatida saqlanadi, admin tahrirlaydi). */
export interface PlaceholderLimit {
  /** Bitta qator/band/katakning eng koʻp belgisi */
  maxChars: number;
  /** Maydon egallaydigan eng koʻp qator (list uchun jami, jadvalda bitta katak uchun) */
  maxLines: number;
  /** Eng koʻp band (jadvalda: qatorlar soni; ustun nomlarida: ustunlar soni) */
  maxItems: number;
  minItems: number;
  /** Shu shriftdan kichik boʻlmaydi */
  minFontSize: number;
  /** Sigʻim hisoblangan shrift (pt) va quti oʻlchami (duym): tekshiruv shundan foydalanadi */
  fontSize: number;
  width: number;
  height: number;
  bullet?: boolean;
}

export type TypePlaceholders = Record<string, PlaceholderLimit>;
export type AllPlaceholders = Partial<Record<SlideType, TypePlaceholders>>;

// ---------- sigʻim hisobi ----------

interface Design {
  /** Sigʻim hisoblanadigan eng katta shrift; quti tor boʻlsa target ga yetguncha kichraytiriladi */
  font: number;
  /** Bitta band uchun kamida shuncha belgi sigʻishi kerak */
  target: number;
  /** Bitta band eng koʻpi bilan nechta qator */
  itemLines: number;
  maxItems?: number;
  minItems?: number;
}

const DESIGN: Record<string, Design> = {
  "title.title": { font: 36, target: 50, itemLines: 3 },
  "title.subtitle": { font: 22, target: 40, itemLines: 2 },
  "content.title": { font: 28, target: 50, itemLines: 2 },
  "content.bullets": { font: 18, target: 120, itemLines: 3, maxItems: 6, minItems: 3 },
  "two_column.title": { font: 28, target: 50, itemLines: 2 },
  "two_column.left": { font: 16, target: 70, itemLines: 3, maxItems: 5, minItems: 2 },
  "two_column.right": { font: 16, target: 70, itemLines: 3, maxItems: 5, minItems: 2 },
  "table.title": { font: 28, target: 50, itemLines: 2 },
  "table.heads": { font: 18, target: 24, itemLines: 2, maxItems: 3, minItems: 2 },
  "table.rows": { font: 16, target: 40, itemLines: 2, maxItems: 5, minItems: 2 },
  "quote.quote": { font: 30, target: 160, itemLines: 5 },
  "quote.author": { font: 20, target: 40, itemLines: 1 },
  "conclusion.title": { font: 28, target: 40, itemLines: 2 },
  "conclusion.bullets": { font: 18, target: 120, itemLines: 3, maxItems: 6, minItems: 2 },
  "thanks.title": { font: 40, target: 30, itemLines: 2 },
  "thanks.subtitle": { font: 20, target: 50, itemLines: 2 },
};

interface Probe {
  w: number;
  h: number;
  bullet: boolean;
}

const TAG = "§";

/** Maketni sinov matnlari bilan chizib, har bir maydonning qutisini topadi: limitlar haqiqiy geometriyadan. */
function probeBoxes(type: SlideType, theme: DeckTheme): Record<string, Probe> {
  const s = (name: string) => `${TAG}${name}`;
  const base = { bullets: [] as string[] };
  const slide: SlideData =
    type === "title"
      ? { layout: "title", title: s("title"), subtitle: s("subtitle"), bullets: [s("meta")] }
      : type === "content"
        ? { layout: "bullets", title: s("title"), bullets: [s("bullets")] }
        : type === "two_column"
          ? { ...base, layout: "twoColumns", title: s("title"), left: [s("left")], right: [s("right")] }
          : type === "table"
            ? { ...base, layout: "comparison", title: s("title"), table: { heads: [s("h0"), s("h1"), s("h2")], rows: Array.from({ length: 5 }, (_, r) => [0, 1, 2].map((c) => s(`c${r}${c}`))) } }
            : type === "quote"
              ? { layout: "quote", title: s("author"), subtitle: s("author"), bullets: [s("quote")] }
              : type === "conclusion"
                ? { layout: "conclusion", title: s("title"), bullets: [s("bullets")] }
                : { ...base, layout: "thanks", title: s("title"), subtitle: s("subtitle") };
  const found: Record<string, Probe[]> = {};
  for (const el of layoutSlide(slide, theme, 1).elements) {
    if (el.kind !== "text") continue;
    const first = el.lines[0] ?? "";
    if (!first.startsWith(TAG)) continue;
    const name = first.slice(TAG.length);
    const key = /^h\d$/.test(name) ? "heads" : /^c\d\d$/.test(name) ? "rows" : name;
    (found[key] ??= []).push({ w: el.w, h: el.h, bullet: Boolean(el.bullet) });
  }
  // Bir nechta quti boʻlsa (jadval kataklari): eng kichigi — eng xavfsizi.
  return Object.fromEntries(Object.entries(found).map(([k, list]) => [k, list.reduce((a, b) => (b.w * b.h < a.w * a.h ? b : a))]));
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(n)));

function limitFor(spec: FieldSpec, type: SlideType, box: Probe): PlaceholderLimit {
  const d = DESIGN[`${type}.${spec.name}`]!;
  // Quti tor boʻlsa shrift kichraytiriladi, lekin matn kamida "target" belgi sigʻadigan boʻlsin.
  const geometry = (font: number) => {
    const lines = Math.min(d.itemLines, Math.max(1, Math.floor(((box.h - 0.1) * 72) / (font * 1.22))));
    return { lines, chars: Math.floor(charsPerLine(box.w, font, box.bullet) * lines * 0.9) };
  };
  let font = d.font;
  while (font > MIN_FONT + 2 && geometry(font).chars < d.target) font -= 1;
  const { lines, chars } = geometry(font);
  const maxChars = Math.max(8, chars);
  const common = { minFontSize: MIN_FONT, fontSize: font, width: round2(box.w), height: round2(box.h), ...(box.bullet ? { bullet: true } : {}) };
  if (spec.kind === "line") return { maxChars, maxLines: lines, maxItems: 1, minItems: spec.required ? 1 : 0, ...common };
  if (spec.kind === "row" || spec.kind === "cells") return { maxChars, maxLines: lines, maxItems: d.maxItems ?? 5, minItems: d.minItems ?? 1, ...common };
  const cap = d.maxItems ?? 6;
  const lineH = font * 1.22;
  const maxLines = Math.max(1, Math.floor(((box.h - 0.1) * 72 - (cap - 1) * font * 0.4) / lineH));
  return { maxChars, maxLines, maxItems: Math.min(cap, maxLines), minItems: d.minItems ?? 1, ...common };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Shablon dizayni uchun bitta turning standart limitlari. */
export function defaultTypePlaceholders(type: SlideType, theme: DeckTheme): TypePlaceholders {
  const boxes = probeBoxes(type, theme);
  const out: TypePlaceholders = {};
  for (const spec of SLIDE_FIELDS[type]) {
    const box = boxes[spec.name] ?? { w: SLIDE_W - 2, h: SLIDE_H / 3, bullet: spec.kind === "list" };
    out[spec.name] = limitFor(spec, type, box);
  }
  return out;
}

/** Barcha 7 tur uchun standart limitlar. */
export function defaultPlaceholders(theme: DeckTheme): Required<AllPlaceholders> {
  return Object.fromEntries(SLIDE_TYPES.map((type) => [type, defaultTypePlaceholders(type, theme)])) as Required<AllPlaceholders>;
}

/** Admin kiritgan (yoki bazadan kelgan) limitni xavfsiz chegaralarga keltiradi; notoʻgʻri boʻlsa standartga qaytadi. */
export function sanitizeLimit(input: unknown, fallback: PlaceholderLimit): PlaceholderLimit {
  const v = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const int = (key: string, min: number, max: number, dflt: number) => (typeof v[key] === "number" && Number.isFinite(v[key]) ? clamp(v[key], min, max) : dflt);
  const maxItems = int("maxItems", 1, 20, fallback.maxItems);
  return {
    ...fallback,
    maxChars: int("maxChars", 1, 2000, fallback.maxChars),
    maxLines: int("maxLines", 1, 40, fallback.maxLines),
    maxItems,
    minItems: Math.min(int("minItems", 0, 20, fallback.minItems), maxItems),
    minFontSize: int("minFontSize", MIN_FONT, 60, fallback.minFontSize),
  };
}

/** Bazadagi JSON ni tur boʻyicha tekshiradi: yetishmagan maydonlar standartdan toʻldiriladi. */
export function readTypePlaceholders(type: SlideType, stored: unknown, theme: DeckTheme): TypePlaceholders {
  const defaults = defaultTypePlaceholders(type, theme);
  const source = (stored && typeof stored === "object" ? stored : {}) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(defaults).map(([name, dflt]) => [name, sanitizeLimit(source[name], dflt)]));
}

// ---------- tekshiruv ----------

/** AI (yoki kod) hosil qilgan slayd: turga qarab maydonlar toʻldiriladi. */
export interface SlideDraft {
  type: SlideType;
  title?: string;
  subtitle?: string;
  bullets?: string[];
  left?: string[];
  right?: string[];
  heads?: string[];
  rows?: string[][];
  quote?: string;
  author?: string;
  notes?: string;
}

export type IssueCode = "empty" | "too_long" | "too_many" | "too_few" | "too_many_lines" | "leftover" | "cyrillic" | "columns" | "unknown_type";

export interface Issue {
  field: string;
  code: IssueCode;
  /** Inglizcha: AI ga qayta soʻrovda koʻrsatiladi */
  message: string;
}

const LEFTOVER = /\{\{|\}\}|\{%|%\}/;
const CYRILLIC = /[Ѐ-ӿ]/;
export const hasCyrillic = (text: string): boolean => CYRILLIC.test(text);
export const hasLeftover = (text: string): boolean => LEFTOVER.test(text);

const text = (v: unknown): string => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(text).filter(Boolean) : []);

function cellsOf(draft: SlideDraft): string[][] {
  return (draft.rows ?? []).map((row) => (Array.isArray(row) ? row.map(text) : []));
}

function fieldValues(draft: SlideDraft, name: string): string[] {
  switch (name) {
    case "bullets":
      return list(draft.bullets);
    case "left":
      return list(draft.left);
    case "right":
      return list(draft.right);
    case "heads":
      return list(draft.heads);
    case "rows":
      return cellsOf(draft).flat();
    default: {
      const v = text((draft as unknown as Record<string, unknown>)[name]);
      return v ? [v] : [];
    }
  }
}

const rowsOf = (items: string[], limit: PlaceholderLimit) => textRows(items, limit.width, limit.fontSize, limit.bullet);

/**
 * Slaydni limitlar bilan solishtiradi. Boʻsh majburiy maydon, limitdan oshgan matn, {{...}} qoldigʻi
 * va (latin tilida) kirill harflari xato hisoblanadi.
 */
export function validateDraft(draft: SlideDraft, placeholders: TypePlaceholders, options: { latin?: boolean } = {}): Issue[] {
  const issues: Issue[] = [];
  const add = (field: string, code: IssueCode, message: string) => issues.push({ field, code, message });
  for (const spec of SLIDE_FIELDS[draft.type]) {
    const limit = placeholders[spec.name];
    if (!limit) continue;
    const items = fieldValues(draft, spec.name);
    if (items.length === 0) {
      if (spec.required) add(spec.name, "empty", `"${spec.name}" is empty but required`);
      continue;
    }
    for (const [i, item] of items.entries()) {
      if (hasLeftover(item)) add(spec.name, "leftover", `"${spec.name}" contains template markers like {{ }}`);
      if (options.latin && hasCyrillic(item)) add(spec.name, "cyrillic", `"${spec.name}" contains Cyrillic letters; write only in the requested script`);
      if (item.length > limit.maxChars) add(spec.name, "too_long", `"${spec.name}"${spec.kind === "line" ? "" : `[${i}]`} has ${item.length} characters, the maximum is ${limit.maxChars}`);
    }
    if (spec.kind === "row") {
      if (items.length > limit.maxItems) add(spec.name, "too_many", `"${spec.name}" has ${items.length} items, the maximum is ${limit.maxItems}`);
      if (items.length < limit.minItems) add(spec.name, "too_few", `"${spec.name}" has ${items.length} items, at least ${limit.minItems} are needed`);
      if (items.some((item) => textRows([item], limit.width, limit.fontSize) > limit.maxLines)) add(spec.name, "too_many_lines", `a heading needs more than ${limit.maxLines} lines`);
      continue;
    }
    if (spec.kind === "cells") {
      const rows = cellsOf(draft);
      const cols = (draft.heads ?? []).length;
      if (rows.length > limit.maxItems) add(spec.name, "too_many", `"rows" has ${rows.length} rows, the maximum is ${limit.maxItems}`);
      if (rows.length < limit.minItems) add(spec.name, "too_few", `"rows" has ${rows.length} rows, at least ${limit.minItems} are needed`);
      if (rows.some((row) => row.length !== cols || row.some((c) => !c))) add(spec.name, "columns", `every row must have exactly ${cols} non-empty cells (one per heading)`);
      if (items.some((cell) => textRows([cell], limit.width, limit.fontSize) > limit.maxLines)) add(spec.name, "too_many_lines", `a table cell needs more than ${limit.maxLines} lines`);
      continue;
    }
    if (items.length > limit.maxItems) add(spec.name, "too_many", `"${spec.name}" has ${items.length} items, the maximum is ${limit.maxItems}`);
    if (items.length < limit.minItems) add(spec.name, "too_few", `"${spec.name}" has ${items.length} items, at least ${limit.minItems} are needed`);
    const lines = rowsOf(items, limit);
    if (lines > limit.maxLines) add(spec.name, "too_many_lines", `"${spec.name}" needs ${lines} lines, the maximum is ${limit.maxLines}`);
  }
  return issues;
}

/** Faqat qayta soʻrab boʻlmaydigan (boʻsh majburiy maydon) xatolar. */
export const hasEmptyRequired = (issues: Issue[]): boolean => issues.some((i) => i.code === "empty");

// ---------- avtomatik tuzatish ----------

/** Soʻz chegarasida qisqartiradi; oxirida osilib qolgan tinish belgilari olib tashlanadi. */
export function truncateWords(value: string, max: number): string {
  const s = value.trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max + 1);
  const space = cut.lastIndexOf(" ");
  const head = (space >= Math.floor(max * 0.5) ? cut.slice(0, space) : s.slice(0, max)).trim();
  return head.replace(/[\s,;:\-–—(«"]+$/u, "") || s.slice(0, max).trim();
}

export const stripMarkers = (s: string) => s.replace(/\{\{[^}]*\}\}?|\{%[^%]*%\}?|\{\{|\}\}|\{%|%\}/g, "").replace(/\s+/g, " ").trim();

function fixItems(items: string[], limit: PlaceholderLimit, minKeep: number): string[] {
  let out = items.map((s) => truncateWords(stripMarkers(s), limit.maxChars)).filter(Boolean).slice(0, limit.maxItems);
  const widest = () => out.reduce((best, s, i) => (s.length > (out[best]?.length ?? 0) ? i : best), 0);
  // Jami qatorlar sigʻmasa: eng uzun bandni qisqartiramiz; sigʻmasa oxirgi bandni olib tashlaymiz.
  for (let guard = 0; guard < 400 && out.length > 0 && rowsOf(out, limit) > limit.maxLines; guard++) {
    const i = widest();
    const next = truncateWords(out[i]!, Math.floor(out[i]!.length * 0.85));
    if (next.length < out[i]!.length && next.length > 6) out[i] = next;
    else if (out.length > Math.max(1, minKeep)) out = out.slice(0, -1);
    else out[i] = out[i]!.slice(0, Math.max(1, Math.floor(out[i]!.length * 0.8)));
  }
  // Oxirgi kafolat: matn minimal shriftda ham qutiga sigʻsin.
  for (let guard = 0; guard < 60 && out.length > 0 && !fitsBox(out, limit.width, limit.height, limit.minFontSize, limit.bullet); guard++) {
    const i = widest();
    const next = truncateWords(out[i]!, Math.floor(out[i]!.length * 0.85));
    if (next.length < out[i]!.length && next.length > 3) out[i] = next;
    else if (out.length > 1) out = out.slice(0, -1);
    else break;
  }
  return out;
}

/**
 * Limitdan oshgan matnni qisqartiradi (soʻz chegarasida), ortiqcha bandlarni olib tashlaydi va
 * {{...}} qoldigʻini oʻchiradi. Boʻsh majburiy maydonni tuzata olmaydi: u validateDraft da qoladi.
 */
export function fixDraft(draft: SlideDraft, placeholders: TypePlaceholders): SlideDraft {
  const out: SlideDraft = { type: draft.type };
  if (draft.notes !== undefined) out.notes = draft.notes;
  for (const spec of SLIDE_FIELDS[draft.type]) {
    const limit = placeholders[spec.name];
    if (!limit) continue;
    const name = spec.name;
    if (spec.kind === "line") {
      const [first] = fixItems([text((draft as unknown as Record<string, unknown>)[name])].filter(Boolean), { ...limit, maxItems: 1 }, 1);
      if (first) (out as unknown as Record<string, unknown>)[name] = first;
    } else if (spec.kind === "list") {
      const items = fixItems(fieldValues(draft, name), limit, limit.minItems);
      if (items.length) (out as unknown as Record<string, unknown>)[name] = items;
    } else if (spec.kind === "row") {
      const cell = { ...limit, maxItems: 1 };
      const items = fieldValues(draft, name)
        .slice(0, limit.maxItems)
        .map((item) => fixItems([item], cell, 1)[0] ?? "");
      if (items.length && items.every(Boolean)) (out as unknown as Record<string, unknown>)[name] = items;
    }
  }
  if (draft.type === "table") {
    const heads = out.heads ?? [];
    const limit = placeholders.rows;
    if (limit && heads.length) {
      const cellLimit: PlaceholderLimit = { ...limit, maxItems: 1, maxLines: limit.maxLines };
      out.rows = cellsOf(draft)
        .slice(0, limit.maxItems)
        .map((row) => heads.map((_, c) => fixItems([row[c] ?? ""].filter(Boolean), cellLimit, 1)[0] ?? ""))
        .filter((row) => row.every(Boolean));
    }
  }
  return out;
}

// ---------- SlideData ga aylantirish ----------

/** Tekshirilgan slayd → chizish uchun SlideData. */
export function draftToSlide(draft: SlideDraft): SlideData {
  const bullets = list(draft.bullets);
  const notes = draft.notes ? { notes: draft.notes } : {};
  switch (draft.type) {
    case "title":
      return { layout: "title", title: text(draft.title), subtitle: text(draft.subtitle) || undefined, bullets, ...notes };
    case "thanks":
      return { layout: "thanks", title: text(draft.title), subtitle: text(draft.subtitle) || undefined, bullets: [], ...notes };
    case "content":
      return { layout: "bullets", title: text(draft.title), bullets, ...notes };
    case "conclusion":
      return { layout: "conclusion", title: text(draft.title), bullets, ...notes };
    case "two_column": {
      const left = list(draft.left);
      const right = list(draft.right);
      return { layout: "twoColumns", title: text(draft.title), bullets: [...left, ...right], left, right, ...notes };
    }
    case "table":
      return { layout: "comparison", title: text(draft.title), bullets: [], table: { heads: list(draft.heads), rows: cellsOf(draft) }, ...notes };
    case "quote":
      return { layout: "quote", title: text(draft.author), subtitle: text(draft.author), bullets: [text(draft.quote)], ...notes };
  }
}

/** Eski/yangi maket → tur (statistika uchun). */
export function typeOfLayout(layout: SlideData["layout"]): SlideType {
  switch (layout) {
    case "title":
      return "title";
    case "thanks":
      return "thanks";
    case "conclusion":
      return "conclusion";
    case "twoColumns":
      return "two_column";
    case "comparison":
      return "table";
    case "quote":
      return "quote";
    default:
      return "content";
  }
}

/** Admin "Sinov" va koʻrish uchun: har bir tur uchun namuna slayd (limitlarga sigʻadi). */
export const SAMPLE_DRAFTS: Record<SlideType, SlideDraft> = {
  title: { type: "title", title: "Orol dengizi: kecha va bugun", subtitle: "Ekologiya fanidan taqdimot", bullets: ["Tayyorladi: A. Karimova"] },
  content: {
    type: "content",
    title: "Muammoning asosiy sabablari",
    bullets: ["Daryo suvlarining sugʻorishga haddan ortiq koʻp olinishi", "Sugʻorish tizimidagi katta yoʻqotishlar", "Iqlim oʻzgarishi va yogʻingarchilikning kamayishi"],
  },
  two_column: {
    type: "two_column",
    title: "Oqibatlar va yechimlar",
    left: ["Suv sathining keskin pasayishi", "Tuproq shoʻrlanishi va changlanish"],
    right: ["Suvni tejaydigan sugʻorish usullari", "Xalqaro hamkorlik loyihalari"],
  },
  table: {
    type: "table",
    title: "Sugʻorish usullarini taqqoslash",
    heads: ["Usul", "Afzalligi", "Kamchiligi"],
    rows: [
      ["Ariqlar", "Oddiy va arzon", "Suv koʻp isrof boʻladi"],
      ["Yomgʻirlatish", "Suv teng taqsimlanadi", "Uskuna qimmat"],
      ["Tomchilatib", "Suvni 50% gacha tejaydi", "Parvarish talab qiladi"],
    ],
  },
  quote: { type: "quote", quote: "Suv — hayot manbai, uni asrash har birimizning burchimiz.", author: "Xalq maqoli" },
  conclusion: {
    type: "conclusion",
    title: "Xulosa",
    bullets: ["Muammo kompleks yondashuvni talab qiladi", "Suvni tejash — eng samarali yechim", "Hamkorlik natijani tezlashtiradi"],
  },
  thanks: { type: "thanks", title: "Eʼtiboringiz uchun rahmat!", subtitle: "Orol dengizi: kecha va bugun" },
};

// ---------- shablon kategoriyalari va admin DTO ----------

export const TEMPLATE_CATEGORIES = ["business", "education", "science", "minimal", "creative"] as const;
export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];

export const TEMPLATE_CATEGORY_LABELS: Record<TemplateCategory, { uz: string; ru: string; en: string }> = {
  business: { uz: "Biznes", ru: "Бизнес", en: "Business" },
  education: { uz: "Taʼlim", ru: "Образование", en: "Education" },
  science: { uz: "Ilm-fan", ru: "Наука", en: "Science" },
  minimal: { uz: "Minimal", ru: "Минимализм", en: "Minimal" },
  creative: { uz: "Ijodiy", ru: "Креатив", en: "Creative" },
};

export const isTemplateCategory = (value: unknown): value is TemplateCategory => typeof value === "string" && (TEMPLATE_CATEGORIES as readonly string[]).includes(value);

/** Admin shablon tahlilidagi bitta namuna slayd (qisqartirilgan). */
export interface AdminSlideAnalysis {
  index: number;
  summary: string;
  markers: string[];
  hasTable: boolean;
  guess: SlideType | null;
  shapes: { text: string; w: number | null; h: number | null; size: number }[];
}

export interface AdminTemplateLayout {
  slideType: SlideType;
  slideIndex: number;
  placeholders: TypePlaceholders;
}

/** Admin: bitta shablonning toʻliq maʼlumoti (koʻrish, tahrirlash). */
export interface AdminTemplateDetailDto {
  slides: AdminSlideAnalysis[];
  layouts: AdminTemplateLayout[];
  /** Standart (qayta hisoblangan) limitlar: "Tiklash" tugmasi uchun */
  defaults: Record<SlideType, TypePlaceholders>;
  /** Faollashtirish uchun yetishmayotgan majburiy turlar */
  missingRequired: SlideType[];
  /** Koʻrish uchun: shablon dizayni */
  theme: DeckTheme | null;
}
