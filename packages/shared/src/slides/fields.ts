/**
 * Slayd maydonlari tavsifi (kichik DSL). Bitta tavsifdan uchta narsa olinadi:
 *  - tekshiruv (AI javobi; shared paketda zod yoʻq, chunki u brauzerga ham ketadi),
 *  - AI ga yoziladigan qisqa limitlar ("title: text ≤ 60"),
 *  - maksimal uzunlikdagi namuna (maketni eng uzun matn bilan sinash uchun),
 * hamda limitdan oshgan matnni soʻz/gap chegarasida qisqartirish.
 */
export type Field =
  | { kind: "text"; max: number; optional?: boolean; hint?: string; multiline?: number }
  | { kind: "number"; min?: number; max?: number; optional?: boolean; hint?: string }
  | { kind: "bool"; hint?: string }
  | { kind: "index"; max: number; hint?: string }
  | { kind: "list"; min: number; max: number; of: Field; hint?: string; optional?: boolean }
  | { kind: "object"; fields: Record<string, Field>; optional?: boolean; hint?: string };

export const text = (max: number, extra: { optional?: boolean; hint?: string; multiline?: number } = {}): Field => ({ kind: "text", max, ...extra });
export const num = (extra: { min?: number; max?: number; optional?: boolean; hint?: string } = {}): Field => ({ kind: "number", ...extra });
export const bool = (hint?: string): Field => ({ kind: "bool", ...(hint ? { hint } : {}) });
export const index = (max: number, hint?: string): Field => ({ kind: "index", max, ...(hint ? { hint } : {}) });
export const list = (min: number, max: number, of: Field, extra: { hint?: string; optional?: boolean } = {}): Field => ({ kind: "list", min, max, of, ...extra });
export const obj = (fields: Record<string, Field>, extra: { optional?: boolean; hint?: string } = {}): Field => ({ kind: "object", fields, ...extra });

/** Boʻsh joylarni yigʻadi; koʻp qatorli matnda (kod) qator boshidagi boʻshliqlar saqlanadi. */
export const cleanText = (value: string, multiline = false): string =>
  multiline
    ? value
        .replace(/\r\n?/g, "\n")
        .replace(/\t/g, "  ")
        .split("\n")
        .map((l) => l.replace(/\s+$/, ""))
        .join("\n")
        .replace(/^\n+|\n+$/g, "")
    : value.replace(/\s+/g, " ").trim();

/** Tekshiruv xatosi: path — "items[2].text"; length — limitdan oshgan matn (qisqartirib tuzatsa boʻladi). */
export interface FieldIssue {
  path: string;
  message: string;
  /** too_long: faqat uzunlik (qisqartirish yetarli); qolganlari tuzilma xatosi */
  code: "too_long" | "too_many" | "too_few" | "missing" | "type";
}

const isBlank = (v: unknown) => v === undefined || v === null || (typeof v === "string" && !v.trim());

/**
 * Qiymatni maydon tavsifi boʻyicha tekshiradi va normallashtiradi (matn tozalanadi, ortiqcha kalitlar
 * tashlanadi, "12" kabi raqamli matn songa aylanadi). Xatolar yoʻl bilan qaytadi.
 */
export function checkField(field: Field, value: unknown, path = ""): { value: unknown; issues: FieldIssue[] } {
  const issues: FieldIssue[] = [];
  const at = (p: string) => (path ? `${path}${p.startsWith("[") ? "" : "."}${p}` : p.replace(/^\./, ""));
  const fail = (code: FieldIssue["code"], message: string) => issues.push({ path: path || "(root)", code, message });
  switch (field.kind) {
    case "text": {
      if (isBlank(value)) {
        if (!field.optional) fail("missing", "is empty but required");
        return { value: undefined, issues };
      }
      if (typeof value !== "string" && typeof value !== "number") {
        fail("type", "must be a string");
        return { value: undefined, issues };
      }
      const clean = cleanText(String(value), Boolean(field.multiline));
      if (clean.length > field.max) fail("too_long", `has ${clean.length} characters, the maximum is ${field.max}`);
      if (field.multiline && clean.split("\n").length > field.multiline) fail("too_long", `has ${clean.split("\n").length} lines, the maximum is ${field.multiline}`);
      return { value: clean, issues };
    }
    case "number": {
      if (isBlank(value)) {
        if (!field.optional) fail("missing", "is required");
        return { value: undefined, issues };
      }
      const n = typeof value === "number" ? value : typeof value === "string" ? Number(value.replace(/\s/g, "").replace(",", ".")) : NaN;
      if (!Number.isFinite(n)) {
        fail("type", "must be a number");
        return { value: undefined, issues };
      }
      if (field.min !== undefined && n < field.min) fail("type", `must be ≥ ${field.min}`);
      if (field.max !== undefined && n > field.max) fail("type", `must be ≤ ${field.max}`);
      return { value: n, issues };
    }
    case "bool": {
      if (typeof value === "boolean") return { value, issues };
      if (value === "true" || value === "false") return { value: value === "true", issues };
      fail("type", "must be true or false");
      return { value: undefined, issues };
    }
    case "index": {
      const n = typeof value === "string" ? Number(value) : value;
      if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > field.max) {
        fail("type", `must be an integer from 0 to ${field.max}`);
        return { value: undefined, issues };
      }
      return { value: n, issues };
    }
    case "list": {
      if (value === undefined || value === null) {
        if (field.optional) return { value: [], issues };
        fail("missing", "is required");
        return { value: [], issues };
      }
      if (!Array.isArray(value)) {
        fail("type", "must be an array");
        return { value: [], issues };
      }
      // Boʻsh bandlar (masalan, "") jimgina tashlanadi.
      const items = value.filter((v) => !isBlank(v));
      const out: unknown[] = [];
      items.forEach((item, i) => {
        const r = checkField(field.of, item, `${path}[${i}]`);
        out.push(r.value);
        issues.push(...r.issues);
      });
      const minimum = field.optional && items.length === 0 ? 0 : field.min;
      if (items.length < minimum) fail("too_few", `has ${items.length} items, at least ${field.min} are needed`);
      if (items.length > field.max) fail("too_many", `has ${items.length} items, the maximum is ${field.max}`);
      return { value: out, issues };
    }
    case "object": {
      if (value === undefined || value === null) {
        if (field.optional) return { value: undefined, issues };
        fail("missing", "is required");
        return { value: undefined, issues };
      }
      if (typeof value !== "object" || Array.isArray(value)) {
        fail("type", "must be an object");
        return { value: undefined, issues };
      }
      const src = value as Record<string, unknown>;
      const out: Record<string, unknown> = {};
      for (const [key, f] of Object.entries(field.fields)) {
        const r = checkField(f, src[key], at(key));
        if (r.value !== undefined) out[key] = r.value;
        issues.push(...r.issues);
      }
      return { value: out, issues };
    }
  }
}

/** AI uchun ixcham tavsif: {"title": "text ≤ 60", "items": "3-5 × {head: text ≤ 30}"} */
export function describe(field: Field): string {
  const hint = (h?: string) => (h ? ` (${h})` : "");
  switch (field.kind) {
    case "text":
      return `${field.multiline ? `text, up to ${field.multiline} lines, ` : "text "}≤ ${field.max} chars${field.optional ? ", optional" : ""}${hint(field.hint)}`;
    case "number":
      return `number${field.min !== undefined ? ` ≥ ${field.min}` : ""}${field.max !== undefined ? ` ≤ ${field.max}` : ""}${field.optional ? ", optional" : ""}${hint(field.hint)}`;
    case "bool":
      return `true|false${hint(field.hint)}`;
    case "index":
      return `integer 0-${field.max}${hint(field.hint)}`;
    case "list":
      return `${field.min === field.max ? `exactly ${field.min}` : `${field.min}-${field.max}`} × ${describe(field.of)}${field.optional ? ", optional" : ""}${hint(field.hint)}`;
    case "object":
      return `{ ${Object.entries(field.fields)
        .map(([k, f]) => `${k}: ${describe(f)}`)
        .join("; ")} }${field.optional ? " optional" : ""}${hint(field.hint)}`;
  }
}

/** Maydon limitini kichraytiradi: matn uzunligi va bandlar soni (eng kami saqlanadi). Qisqa maydonlar (sana, javob) 12 belgidan kam qilinmaydi. */
export function scaleField(f: Field, s: number): Field {
  if (s >= 1) return f;
  switch (f.kind) {
    case "text":
      return { ...f, max: Math.max(Math.min(f.max, 12), Math.round(f.max * s)) };
    case "list":
      return { ...f, max: Math.max(f.min, Math.round(f.max * Math.sqrt(s))), of: scaleField(f.of, s) };
    case "object":
      return { ...f, fields: Object.fromEntries(Object.entries(f.fields).map(([k, v]) => [k, scaleField(v, s)])) };
    default:
      return f;
  }
}

// ---------- maksimal namuna ----------

const WORDS =
  "taʼlim jarayoni oʻquvchilar mustaqil fikrlash koʻnikmasi muhim omil hisoblanadi zamonaviy usullar natijani sezilarli oshiradi tajriba asosida xulosa chiqarish bilimni mustahkamlaydi tabiat jamiyat va inson oʻrtasidagi bogʻliqlik chuqur oʻrganiladi".split(
    " ",
  );

/** Aynan `len` belgili, soʻzlardan iborat matn (oxirida nuqta). */
export function filler(len: number, seed = 0): string {
  let out = "";
  let i = seed;
  while (out.length < len) {
    const w = WORDS[i++ % WORDS.length]!;
    out = out ? `${out} ${w}` : w[0]!.toUpperCase() + w.slice(1);
  }
  out = out.slice(0, len);
  // Oxirgi soʻz yarim qolmasin: uzunlikni saqlab, oxirini toʻldiramiz.
  return out.length > 2 ? `${out.slice(0, -1).trimEnd().padEnd(len - 1, "a")}.` : out;
}

/** Maydonning eng uzun (eng koʻp bandli) namunasi: maketni sinash uchun. */
export function maxSample(field: Field, seed = 0): unknown {
  switch (field.kind) {
    case "text":
      if (field.multiline) {
        const width = Math.floor(field.max / field.multiline);
        return Array.from({ length: field.multiline }, (_, i) => `${"  ".repeat(i % 3)}x${i} = compute(value_${i}) + offset`.padEnd(width - 1, "_").slice(0, width - 1)).join("\n");
      }
      return filler(field.max, seed);
    case "number":
      return field.max ?? 9999;
    case "bool":
      return seed % 2 === 0;
    case "index":
      return field.max;
    case "list":
      return Array.from({ length: field.max }, (_, i) => maxSample(field.of, seed + i * 3));
    case "object":
      return Object.fromEntries(Object.entries(field.fields).map(([k, f], i) => [k, maxSample(f, seed + i)]));
  }
}

// ---------- qisqartirish ----------

const DANGLING = /[\s,;:\-–—(«"“]+$/u;
/** Gap oxirida qoladigan yordamchi soʻzlar: ularda kesilgan matn chala koʻrinadi. */
const WEAK_END = /\s(va|hamda|yoki|ham|bilan|uchun|esa|ammo|lekin|и|или|а|но|с|для|в|на|and|or|the|of|to|with|for|a|an)$/iu;

/**
 * Matnni `max` belgigacha qisqartiradi: soʻz yoki gap oʻrtasidan kesmaydi.
 * Avval gap chegarasi (nuqta, savol, undov) qidiriladi; boʻlmasa soʻz chegarasi.
 */
export function shorten(value: string, max: number): string {
  const s = value.trim();
  if (s.length <= max) return s;
  const head = s.slice(0, max + 1);
  const sentence = Math.max(head.lastIndexOf(". "), head.lastIndexOf("! "), head.lastIndexOf("? "), head.lastIndexOf("; "));
  if (sentence >= max * 0.5) return head.slice(0, sentence + 1).replace(/;$/, ".").trim();
  const space = head.lastIndexOf(" ");
  if (space <= 0) return s.slice(0, max).trim();
  let out = head.slice(0, space).replace(DANGLING, "").trim();
  for (let i = 0; i < 3 && WEAK_END.test(out); i++) out = out.replace(WEAK_END, "").replace(DANGLING, "").trim();
  return out || head.slice(0, space).trim();
}

/** Koʻp qatorli matn (kod): qatorlar soni va uzunligi (qator kesilmaydi, ortiqchasi tashlanadi). */
function shortenLines(value: string, max: number, lines: number): string {
  const rows = value.split("\n").slice(0, lines);
  const width = Math.floor(max / lines) + 20;
  const out: string[] = [];
  let total = 0;
  for (const row of rows) {
    if (row.length > width || total + row.length + 1 > max) break;
    out.push(row);
    total += row.length + 1;
  }
  return out.join("\n");
}

/**
 * Qiymatni maydon limitlariga moslaydi: uzun matn qisqartiriladi, ortiqcha bandlar tashlanadi.
 * Yetishmayotgan majburiy narsani toʻldira olmaydi: natija baribir zod dan oʻtmasligi mumkin.
 */
export function clampValue(field: Field, value: unknown): unknown {
  switch (field.kind) {
    case "text": {
      if (typeof value !== "string") return value;
      const clean = cleanText(value, Boolean(field.multiline));
      return field.multiline ? shortenLines(clean, field.max, field.multiline) : shorten(clean, field.max);
    }
    case "number":
      return typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value)) ? Number(value) : value;
    case "list":
      return Array.isArray(value)
        ? value
            .map((v) => clampValue(field.of, v))
            .filter((v) => !(typeof v === "string" && !v.trim()))
            .slice(0, field.max)
        : value;
    case "object":
      if (!value || typeof value !== "object") return value;
      return Object.fromEntries(Object.entries(field.fields).map(([k, f]) => [k, clampValue(f, (value as Record<string, unknown>)[k])]));
    default:
      return value;
  }
}

/** Barcha matnlar (tekshiruv: kirill harfi, {{...}} qoldigʻi). */
export function textsOf(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(textsOf);
  if (value && typeof value === "object") return Object.values(value).flatMap(textsOf);
  return [];
}
