import { applyColors } from "./colors.js";
import { MIN_FONT, SLIDE_H, SLIDE_W, layoutSlide, type DeckData, type DeckElement, type SlideData, type SlideLayout } from "../deck.js";
import { DEFAULT_SAFE, clampSafe, deckFont, findDeckTheme, type DeckTheme, type SafeArea } from "../templates.js";
import { contrast, contrastOn, distance, isHex, mix, readableOn, saturation, toHsl, visibleOn } from "./color.js";
import { checkField, type Field, type FieldIssue } from "./fields.js";
import { Kit, areaOf, type MathSize, type Palette } from "./kit.js";
import { applyOverrides, type DeckOverrides, type ElementOverride } from "./overrides.js";
import { SLIDE_DEFS, isSlideKind, type SlideKind, type SlideValues } from "./registry.js";

/** Yangi tizimdagi slayd: tur va maʼlumot (AI yozadi, kod tekshiradi). */
export interface TypedSlide {
  kind: SlideKind;
  data: SlideValues;
  notes?: string;
}

/** Formula rasmi: server MathJax bilan yasaydi, brauzer va pptx shu SVG dan foydalanadi. */
export interface MathImage extends MathSize {
  svg: string;
}

/** Yangi taqdimot formati (version: 2). Eski taqdimotlar DeckData koʻrinishida qoladi. */
export interface TypedDeck {
  version: 2;
  title: string;
  theme: string;
  themeData?: DeckTheme;
  slides: TypedSlide[];
  /** Foydalanuvchi tahriri: { slayd: { elementId: override } } */
  overrides?: DeckOverrides;
  math?: Record<string, MathImage>;
}

export type AnyDeck = DeckData | TypedDeck;

export const isTypedDeck = (deck: unknown): deck is TypedDeck => Boolean(deck && typeof deck === "object" && (deck as { version?: unknown }).version === 2);

export const deckTheme = (deck: AnyDeck): DeckTheme => deck.themeData ?? findDeckTheme(deck.theme);

// ---------- dizayn ----------

/** Kontent ortidagi panel: faqat admin yoqsa (fon juda rang-barang boʻlganda). Rangi fonga qarab. */
export function panelFor(theme: DeckTheme): { color: string; transparency: number } | undefined {
  if (!theme.design?.panel) return undefined;
  const imported = theme.premium?.content.panel;
  if (imported) return imported;
  const bg = theme.premium?.content.bg ?? theme.bg;
  return contrast("FFFFFF", bg) < 2 ? { color: "FFFFFF", transparency: 12 } : { color: mix(bg, "000000", 0.55), transparency: 8 };
}

/** Fon bezaklaridagi yorqin ranglar (urgʻu ranglari avtomatik olinadi). */
function decoColors(theme: DeckTheme): string[] {
  const deco = [...(theme.premium?.content.deco ?? []), ...(theme.premium?.cover.deco ?? [])];
  const fills = deco.flatMap((e) => ("fill" in e && typeof e.fill === "string" && isHex(e.fill) ? [e.fill.toUpperCase()] : []));
  return [...new Set([...(theme.palette ?? []), ...fills])].filter((c) => isHex(c) && saturation(c) > 0.35);
}

/**
 * Fondan avtomatik urgʻu ranglari (import / «Qayta hisoblash» da bir marta): toʻyingan nomzodlar (kulrang/qora emas),
 * har biri fonga nisbatan WCAG kontrasti ≥4.5 boʻlguncha qoraytiriladi (tus saqlanadi); tuslari ≥30° (taxminan 40°) farq qiladi
 * yoki yorqinligi sezilarli farq qiladi.
 */
export function autoAccentsFor(theme: DeckTheme): string[] {
  const bg = theme.premium?.content.bg ?? theme.bg;
  const raw = [theme.accent, theme.accent2, ...decoColors(theme)].filter(isHex).map((c) => c.toUpperCase());
  const strong = [...new Set(raw)].filter((c) => saturation(c) >= 0.3);
  const pool = strong.length ? strong : [...new Set(raw)].filter((c) => saturation(c) >= 0.15);
  const out: string[] = [];
  for (const c of pool.sort((a, b) => saturation(b) - saturation(a))) {
    const v = contrastOn(c, bg, 4.5);
    if (saturation(v) < 0.25) continue;
    const [h, , l] = toHsl(v);
    const apart = out.every((o) => {
      const [oh, , ol] = toHsl(o);
      const dh = Math.min(Math.abs(h - oh), 360 - Math.abs(h - oh));
      return dh >= 30 || Math.abs(l - ol) >= 0.18;
    });
    if (apart && !out.includes(v)) out.push(v);
    if (out.length >= 3) break;
  }
  return out;
}

/** Titul/rahmat yoki kontent slaydi ranglari; admin bergan matn, sarlavha va urgʻu ranglari ustun. */
export function paletteFor(theme: DeckTheme, cover: boolean): Palette {
  const role = theme.premium ? (cover ? theme.premium.cover : theme.premium.content) : undefined;
  const base = role ?? theme;
  const design = theme.design ?? {};
  // Panel (admin yoqqan boʻlsa) ustida matn panel rangida oʻqiladi; aks holda fonning oʻzida.
  const panel = cover ? undefined : panelFor(theme);
  const bg = panel ? panel.color : base.bg;
  const fit = (c: string) => (contrast(c, bg) < 3 ? readableOn(bg) : c);
  const title = isHex(design.title) ? design.title.toUpperCase() : fit(base.title);
  // Import panel ustidagi matn rangini tanlagan boʻlishi mumkin: fonda koʻrinmasa, oʻqiladigan rang olinadi.
  const text = isHex(design.text) ? design.text.toUpperCase() : fit(contrast(base.text, bg) < 1.5 && contrast(title, bg) >= 3 ? title : base.text);
  // 2–3 urgʻu rangi: admin bergani; qolgani avtomatik — shablon ranglari va fon bezaklaridan,
  // rangli (toʻyingan) ranglar kulrang/qoradan oldin; bir-biridan farqli va fonda koʻrinadigan.
  const auto = [base.accent, base.accent2, ...decoColors(theme)].filter(isHex).map((c) => c.toUpperCase());
  const ranked = [...auto.filter((c) => saturation(c) >= 0.3), ...auto.filter((c) => saturation(c) < 0.3)];
  const accents: string[] = [];
  const add = (c: string | undefined, force = false) => {
    if (!c || !isHex(c) || accents.length >= 3) return;
    const v = visibleOn(c.toUpperCase(), bg);
    if (force || accents.every((a) => distance(a, v) > 90)) accents.push(v);
  };
  add(design.accent, true);
  add(design.accent2, true);
  add(design.accent3, true);
  // Import paytida hisoblangan (kontrastli, farqli) urgʻu ranglari boʻlsa shular; eski shablonlarda avvalgi hisob
  for (const c of theme.autoAccents?.length ? theme.autoAccents : ranked) add(c);
  const accent = accents[0] ?? visibleOn(base.accent, bg);
  const accent2 = accents[1] ?? visibleOn(base.accent2, bg);
  return {
    bg,
    surface: base.surface,
    title,
    text,
    accent,
    accent2,
    onAccent: readableOn(accent),
    muted: mix(text, bg, 0.3),
    line: mix(text, bg, 0.65),
    accents,
  };
}

/**
 * Shablon fonida katta ichki karta/ramka (rasm yoki shakl) boʻlsa, matn uning ichida turadi.
 * Slaydning 45% dan koʻprogʻini egallagan, lekin chetgacha yetmagan eng katta bezak shunday hisoblanadi.
 */
/** Fon ramkasi (slaydning katta qismini egallagan rasm/toʻrtburchak) ichidagi hudud. */
export function frameSafe(deco: readonly DeckElement[] | undefined): SafeArea | undefined {
  const frames = (deco ?? [])
    .filter((e) => (e.kind === "picture" || e.kind === "rect") && e.w * e.h >= SLIDE_W * SLIDE_H * 0.45)
    .filter((e) => e.x > 0.15 || e.y > 0.15 || e.x + e.w < SLIDE_W - 0.15 || e.y + e.h < SLIDE_H - 0.15)
    .sort((a, b) => b.w * b.h - a.w * a.h);
  const f = frames[0];
  if (!f) return undefined;
  const x = Math.max(0, f.x) + 0.3;
  const y = Math.max(0, f.y) + 0.15;
  const w = Math.min(SLIDE_W, f.x + f.w) - 0.3 - x;
  const h = Math.min(SLIDE_H, f.y + f.h) - 0.15 - y;
  return { x: (x / SLIDE_W) * 100, y: (y / SLIDE_H) * 100, w: (w / SLIDE_W) * 100, h: (h / SLIDE_H) * 100 };
}

/**
 * Chetdagi mayda bezaklar (nuqta, belgi, chiziq): standart hudud ulardan nariga suriladi,
 * matn ularning ustiga tushmasin. Bezak boʻlmasa undefined.
 */
export function edgeSafe(deco: readonly DeckElement[] | undefined): SafeArea | undefined {
  let left = (DEFAULT_SAFE.x / 100) * SLIDE_W;
  let top = (DEFAULT_SAFE.y / 100) * SLIDE_H;
  let right = left + (DEFAULT_SAFE.w / 100) * SLIDE_W;
  let bottom = top + (DEFAULT_SAFE.h / 100) * SLIDE_H;
  const start = [left, top, right, bottom].join();
  for (const e of deco ?? []) {
    if (e.kind === "text" || e.w * e.h >= SLIDE_W * SLIDE_H * 0.06) continue;
    if (e.y + e.h <= SLIDE_H * 0.22) top = Math.max(top, e.y + e.h + 0.12);
    else if (e.y >= SLIDE_H * 0.78) bottom = Math.min(bottom, e.y - 0.12);
    else if (e.x + e.w <= SLIDE_W * 0.2) left = Math.max(left, e.x + e.w + 0.15);
    else if (e.x >= SLIDE_W * 0.8) right = Math.min(right, e.x - 0.15);
  }
  if ([left, top, right, bottom].join() === start) return undefined;
  return { x: (left / SLIDE_W) * 100, y: (top / SLIDE_H) * 100, w: ((right - left) / SLIDE_W) * 100, h: ((bottom - top) / SLIDE_H) * 100 };
}

/** Avtomatik hudud: ramka ichi, aks holda chetdagi bezaklardan nari. */
export const autoSafe = (deco: readonly DeckElement[] | undefined): SafeArea | undefined => frameSafe(deco) ?? edgeSafe(deco);

/** Admin bergan hudud; boʻlmasa fon ramkasidan avtomatik; boʻlmasa standart. */
export function safeFor(theme: DeckTheme, cover: boolean): SafeArea {
  const given = cover ? (theme.design?.coverSafe ?? theme.design?.safe) : theme.design?.safe;
  // Admin bergan hudud aynan shunday ishlatiladi (kattalashtirilmaydi).
  if (given) return clampSafe(given, DEFAULT_SAFE, { w: 1, h: 1 });
  const role = cover ? theme.premium?.cover : theme.premium?.content;
  return clampSafe(autoSafe(role?.deco) ?? DEFAULT_SAFE, DEFAULT_SAFE);
}

/** Sarlavha va matn shrifti: admin tanlagani yoki shablonniki — har doim oʻzbek/kirill harflari toʻliq shrift. */
export function fontsFor(theme: DeckTheme): { head: string; body: string } {
  const head = deckFont(theme.design?.headFont ?? theme.headFont);
  return { head, body: deckFont(theme.design?.bodyFont ?? theme.bodyFont, head === "Ink Free" ? "Calibri" : head) };
}

export interface TypedLayout extends SlideLayout {
  /** Minimal shriftda ham sigʻmagan matnlar (limitlarni sozlash va testlar uchun) */
  warnings: string[];
}

/** Element id: rol (yoki tur) + karta raqami; takrorlansa tartib raqami. Matn oʻzgarsa ham id oʻzgarmaydi. */
function assignIds(elements: DeckElement[]): void {
  const seen = new Map<string, number>();
  for (const e of elements) {
    const base = `${e.role ?? e.kind}${e.item ? `-${e.item}` : ""}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    e.id = n ? `${base}~${n}` : base;
  }
}

/** Bitta slaydni joylashtiradi: fon va bezaklar shablondan, matn xavfsiz hudud ichida. */
/** Ogohlantirish belgisi: tur shu shablonda oʻchirilgan, slayd oddiy roʻyxat koʻrinishida */
export const KIND_OFF = "kind-off";
const KEEP_KINDS: readonly string[] = ["title", "plan", "summary", "thanks", "bullets"];

export function renderTypedSlide(slideIn: TypedSlide, theme: DeckTheme, index: number, math: Record<string, MathSize> = {}, overrides?: Record<string, ElementOverride>): TypedLayout {
  // Shablon bu turni oʻchirgan (admin): slayd oddiy roʻyxatga oʻtadi. Majburiy turlar hech qachon oʻtmaydi.
  const off = isSlideKind(slideIn.kind) && !KEEP_KINDS.includes(slideIn.kind) && Array.isArray(theme.design?.disabledTypes) && theme.design!.disabledTypes!.includes(slideIn.kind);
  let slide = slideIn;
  if (off) {
    const l = SLIDE_DEFS[slideIn.kind].toList(slideIn.data);
    slide = { kind: "bullets", data: { title: l.title, bullets: l.bullets }, ...(slideIn.notes ? { notes: slideIn.notes } : {}) };
  }
  const def = SLIDE_DEFS[isSlideKind(slide.kind) ? slide.kind : "bullets"];
  const cover = Boolean(def.cover);
  const p = paletteFor(theme, cover);
  const role = theme.premium ? (cover ? theme.premium.cover : theme.premium.content) : undefined;
  const area = areaOf(safeFor(theme, cover));
  // Mayda bezaklar (kontent foni): sarlavha ulardan chetlab oʻtadi.
  const obstacles = cover ? [] : (role?.deco ?? []).filter((e) => e.kind !== "text" && e.w * e.h < SLIDE_W * SLIDE_H * 0.05);
  const fonts = fontsFor(theme);
  const kit = new Kit(p, { ...fonts, mono: "Consolas" }, area, (tex) => math[tex], obstacles);
  // Shablon bezaklari: nusxa + barqaror id (decor-N, N — maketdagi tartib); katta fon rasmi tahrirlanmaydi.
  // Admin sozlamalari (yashirish, surish, oʻlcham, aylantirish) shu yerda qoʻllanadi; yoʻq boʻlsa avvalgidek.
  const deco: DeckElement[] = (role?.deco ?? []).map((e, i) => ((e.w * e.h) / (SLIDE_W * SLIDE_H) >= 0.7 ? e : { ...e, id: `decor-${i}` }));
  applyOverrides(deco, theme.design?.decor?.[cover ? "cover" : "content"]);
  const elements: DeckElement[] = [...deco];
  const panel = cover ? undefined : panelFor(theme);
  if (panel) elements.push({ kind: "rect", x: area.x - 0.2, y: area.y - 0.15, w: area.w + 0.4, h: area.h + 0.3, fill: panel.color, transparency: panel.transparency, radius: 0.15 });
  // Titul va «Rahmat»: matn xavfsiz hudud ichida markazda (shablondagi sarlavha joyi ishlatilmaydi).
  def.render(slide.data, kit, {});
  kit.finish();
  // Admin bergan element ranglari (titul va kontent alohida)
  applyColors(kit.elements, theme.design?.colors?.[cover ? "cover" : "content"]);
  // Sahifa raqami hudud ostida; fon ramkasi boʻlsa yoki joy qolmasa chizilmaydi (ramka chizigʻi ustiga tushmasin).
  const framed = !theme.design?.safe && frameSafe(theme.premium?.content.deco) !== undefined;
  if (!cover && !framed && SLIDE_H - (area.y + area.h) >= 0.33) kit.text([String(index + 1)], { x: area.x + area.w - 0.8, y: area.y + area.h - 0.02, w: 0.8, h: 0.32 }, { max: 11, min: 9, color: p.muted, align: "right", valign: "top", label: "page" });
  const all = [...elements, ...kit.elements];
  // Id: panel va slaydning oʻz elementlari; shablon bezagi (deco) idsiz va tahrirlanmaydi.
  assignIds(all.filter((e) => !deco.includes(e)));
  // Tartib: tur layout i -> shablon (admin) override lari -> foydalanuvchi override lari
  applyOverrides(all, theme.design?.elements?.[slide.kind]);
  applyOverrides(all, overrides);
  return { background: role?.bg ?? theme.bg, elements: all, warnings: off ? [KIND_OFF, ...kit.warnings] : kit.warnings };
}

/** Eski yoki yangi taqdimotning bitta slaydi. */
export function renderDeckSlide(deck: AnyDeck, index: number): SlideLayout {
  const theme = deckTheme(deck);
  if (isTypedDeck(deck)) return renderTypedSlide(deck.slides[index]!, theme, index, deck.math ?? {}, deck.overrides?.[String(index)]);
  return layoutSlide(deck.slides[index] as SlideData, theme, index);
}

/** Shablon almashtirilganda hududga sigʻmagan matnli slaydlar: slayd tartibi (0 dan) va sigʻmagan matn yorliqlari. */
export function deckWarnings(deck: AnyDeck): { index: number; warnings: string[] }[] {
  if (!isTypedDeck(deck)) return [];
  const theme = deckTheme(deck);
  const out: { index: number; warnings: string[] }[] = [];
  deck.slides.forEach((slide, index) => {
    const { warnings } = renderTypedSlide(slide, theme, index, deck.math ?? {});
    if (warnings.length) out.push({ index, warnings: [...new Set(warnings)] });
  });
  return out;
}

/** Slayd sarlavhasi (roʻyxat va brauzer uchun). */
export function slideTitle(deck: AnyDeck, index: number): string {
  if (!isTypedDeck(deck)) return (deck.slides[index] as SlideData | undefined)?.title ?? "";
  const s = deck.slides[index];
  if (!s) return "";
  const d = s.data;
  return String(d.title ?? d.question ?? d.author ?? SLIDE_DEFS[s.kind]?.label ?? "");
}

// ---------- tekshiruv ----------

export interface SlideCheck {
  value: SlideValues;
  issues: FieldIssue[];
}

const LEFTOVER = /\{\{|\}\}|\{%|%\}/;
const CYRILLIC = /[Ѐ-ӿ]/;

const TECH = new Set(["formula", "symbol", "math", "code", "language"]);
const proseOf = (v: unknown, key = ""): string[] =>
  TECH.has(key) ? [] : typeof v === "string" ? [v] : Array.isArray(v) ? v.flatMap((x) => proseOf(x)) : v && typeof v === "object" ? Object.entries(v).flatMap(([k, x]) => proseOf(x, k)) : [];

/** Slayd maʼlumotini registry boʻyicha tekshiradi: limitlar, tuzilma, {{...}} qoldigʻi, yozuv (lotin/kirill). */
export function checkSlide(kind: SlideKind, data: unknown, options: { latin?: boolean; fields?: Record<string, Field> } = {}): SlideCheck {
  const def = SLIDE_DEFS[kind];
  // Shablonga xos (kichraytirilgan) limitlar berilishi mumkin: fieldsOf(kind, limits)
  const r = checkField({ kind: "object", fields: options.fields ?? def.fields }, data);
  const value = (r.value ?? {}) as SlideValues;
  const issues = [...r.issues];
  if (r.issues.every((i) => i.code !== "missing" && i.code !== "type")) issues.push(...(def.check?.(value) ?? []));
  // LaTeX va kod maydonlarida {{ }} va lotin belgilar tabiiy: ular tekshirilmaydi.
  const texts = proseOf(value);
  if (texts.some((t) => LEFTOVER.test(t))) issues.push({ path: "(text)", code: "type", message: "contains template markers like {{ }}" });
  // Formula va kod lotincha boʻladi: ular kirillga tekshirilmaydi.
  if (options.latin && texts.some((t) => CYRILLIC.test(t))) issues.push({ path: "(text)", code: "type", message: "contains Cyrillic letters; write only in the requested Latin script" });
  return { value, issues };
}

/** Shrift chegarasi (testlar uchun): matn bundan kichraymaydi. */
export const TYPED_MIN_FONT = MIN_FONT;
