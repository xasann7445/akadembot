import type { DeckTheme } from "./templates.js";


/**
 * Slayd maketlari. Natija — joylashtirilgan shakllar roʻyxati: server undan
 * .pptx yasaydi, brauzer esa aynan shu roʻyxatni preview qilib chizadi.
 * Oʻlchamlar duymda (13.333 × 7.5), shrift punktda.
 */
export const SLIDE_W = 13.333;
export const SLIDE_H = 7.5;

export const DECK_LAYOUTS = [
  "title",
  "agenda",
  "bullets",
  "imageText",
  "twoColumns",
  "stats",
  "conclusion",
  "thanks",
  "timeline",
  "comparison",
  "quote",
  "process",
] as const;
export type DeckLayout = (typeof DECK_LAYOUTS)[number];

/** Faqat Premium darajada ishlatiladigan qoʻshimcha slayd turlari. */
export const PREMIUM_LAYOUTS = ["timeline", "comparison", "quote", "process"] as const;
export interface SlideData {
  layout: DeckLayout;
  title: string;
  subtitle?: string;
  bullets: string[];
  stats?: { value: string; label: string }[];
  /** Vaqt chizigʻi va jarayon bosqichlari */
  steps?: { head: string; text: string }[];
  /** Taqqoslash jadvali: sarlavhalar va qatorlar */
  table?: { heads: string[]; rows: string[][] };
  imageQuery?: string;
  /** Saqlangan rasm fayli nomi */
  image?: string | null;
  notes?: string;
}

export interface DeckData {
  title: string;
  theme: string;
  /** Admin yuklagan shablon: dizayn shu yerda saqlanadi (kodda yoʻq) */
  themeData?: DeckTheme;
  slides: SlideData[];
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Shape {
  fill: string;
  transparency?: number;
  radius?: number;
}

export type DeckElement =
  | (Box & Shape & { kind: "rect" })
  | (Box & Shape & { kind: "ellipse" })
  | (Box & {
      kind: "text";
      lines: string[];
      size: number;
      color: string;
      font: string;
      bold?: boolean;
      bullet?: boolean;
      align?: "left" | "center" | "right";
      valign?: "top" | "middle" | "bottom";
    })
  | (Box & { kind: "image" })
  /** Premium shablon bezagi: assets/premium/<asset> fayli */
  | (Box & { kind: "picture"; asset: string });

/** Premium shablonning bitta turi (titul, kontent, yakun) uchun ranglar va bezaklar. */
export interface PremiumRole {
  bg: string;
  surface: string;
  title: string;
  text: string;
  accent: string;
  accent2: string;
  onAccent: string;
  /** Fon va bezaklar, pastdan yuqoriga */
  deco: DeckElement[];
  /** Fon rasmi matnni oʻqib boʻlmaydigan qilsa: kontent ostiga yarim shaffof panel */
  panel?: { color: string; transparency: number };
  /** Sarlavha qutisi (shablondagi joyi) */
  titleBox: Box & { align: "left" | "center" | "right" };
}

export interface PremiumDesign {
  cover: PremiumRole;
  content: PremiumRole;
  closing: PremiumRole;
}

export interface SlideLayout {
  background: string;
  elements: DeckElement[];
}

/** Matn qutiga sigʻadigan eng katta shriftni taxminan topadi. */
export function fitSize(lines: string[], w: number, h: number, max: number, min: number, bullet = false): number {
  for (let size = max; size > min; size -= 1) {
    const perLine = Math.max(1, Math.floor(((w - (bullet ? 0.4 : 0.1)) * 72) / (size * 0.52)));
    const rows = lines.reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / perLine)), 0);
    const height = (rows * size * 1.22 + (lines.length - 1) * size * 0.4) / 72;
    if (height <= h - 0.1) return size;
  }
  return min;
}

type TextOptions = Partial<Extract<DeckElement, { kind: "text" }>>;

function builder(theme: DeckTheme) {
  const elements: DeckElement[] = [];
  const shape = (kind: "rect" | "ellipse", x: number, y: number, w: number, h: number, fill: string, extra?: { transparency?: number; radius?: number }) =>
    elements.push({ kind, x, y, w, h, fill, ...extra });
  const text = (lines: string[], x: number, y: number, w: number, h: number, max: number, min: number, extra: TextOptions = {}) => {
    const clean = lines.filter(Boolean);
    if (clean.length === 0) return;
    elements.push({
      kind: "text",
      x,
      y,
      w,
      h,
      lines: clean,
      size: fitSize(clean, w, h, max, min, extra.bullet),
      color: theme.text,
      font: theme.bodyFont,
      ...extra,
    });
  };
  return { elements, shape, text };
}

type Builder = ReturnType<typeof builder>;

function decorate({ shape }: Builder, t: DeckTheme) {
  switch (t.decor) {
    case "premium":
      break;
    case "bar":
      shape("rect", 0, 0, 0.22, SLIDE_H, t.accent);
      shape("rect", 0.22, 0.65, 0.12, 0.85, t.accent2);
      break;
    case "band":
      shape("rect", 0, 0, SLIDE_W, 0.2, t.accent);
      shape("rect", 0, SLIDE_H - 0.12, SLIDE_W, 0.12, t.accent2);
      break;
    case "circles":
      shape("ellipse", 11.4, -1.3, 3.2, 3.2, t.accent, { transparency: 70 });
      shape("ellipse", -1.1, 6.1, 2.6, 2.6, t.accent2, { transparency: 75 });
      break;
    case "frame":
      shape("rect", 0.25, 0.25, SLIDE_W - 0.5, 0.04, t.accent2);
      shape("rect", 0.25, SLIDE_H - 0.29, SLIDE_W - 0.5, 0.04, t.accent2);
      shape("rect", 0.25, 0.25, 0.04, SLIDE_H - 0.5, t.accent2);
      shape("rect", SLIDE_W - 0.29, 0.25, 0.04, SLIDE_H - 0.5, t.accent2);
      break;
    case "corner":
      shape("rect", SLIDE_W - 2.2, 0, 2.2, 0.14, t.accent);
      shape("rect", SLIDE_W - 0.14, 0, 0.14, 1.4, t.accent);
      shape("rect", 0, SLIDE_H - 0.14, 2.2, 0.14, t.accent2);
      break;
    case "split":
      shape("rect", SLIDE_W - 1.1, 0, 1.1, 0.55, t.accent);
      shape("rect", 0, SLIDE_H - 0.18, SLIDE_W, 0.18, t.accent);
      break;
    case "stripes":
      shape("rect", 0.7, 0.25, 0.9, 0.09, t.accent);
      shape("rect", 1.7, 0.25, 0.45, 0.09, t.accent2);
      shape("rect", SLIDE_W - 2, SLIDE_H - 0.3, 1.3, 0.09, t.accent);
      break;
    case "dots":
      for (let row = 0; row < 3; row++)
        for (let col = 0; col < 6; col++) shape("ellipse", 11.35 + col * 0.26, 0.3 + row * 0.26, 0.07, 0.07, t.accent2);
      break;
  }
}

const heading = (b: Builder, t: DeckTheme, title: string, box?: PremiumRole["titleBox"]) => {
  if (!box) {
    b.text([title], 0.75, 0.5, 10.4, 1.15, 34, 22, { color: t.title, font: t.headFont, bold: true, valign: "middle" });
    b.shape("rect", 0.78, 1.72, 1.1, 0.07, t.accent);
    return;
  }
  // Premium: sarlavha shablondagi joyi va tekislashi bilan, lekin kontent zonasiga tushmaydi.
  const x = Math.min(Math.max(box.x, 0.5), 3);
  const w = Math.min(Math.max(box.w, 5), SLIDE_W - x - 0.5);
  const y = Math.min(Math.max(box.y, 0.3), 0.7);
  const h = Math.min(Math.max(box.h, 0.8), 1.7 - y);
  b.text([title], x, y, w, h, 34, 20, { color: t.title, font: t.headFont, bold: true, valign: "middle", align: box.align });
  const barW = 1.1;
  const barX = box.align === "center" ? x + (w - barW) / 2 : box.align === "right" ? x + w - barW : x + 0.03;
  b.shape("rect", barX, y + h + 0.04, barW, 0.07, t.accent);
};

function bulletList(b: Builder, lines: string[], x: number, y: number, w: number, h: number, max = 22) {
  b.text(lines, x, y, w, h, max, 11, { bullet: true, valign: "top" });
}

function card(b: Builder, t: DeckTheme, x: number, y: number, w: number, h: number) {
  b.shape("rect", x, y, w, h, t.surface, { radius: 0.12 });
  b.shape("rect", x, y, w, 0.09, t.accent);
}

/** index: slaydning tartib raqami (0 dan), rasm tomonini almashtirish uchun ham ishlatiladi. */
export function layoutSlide(slide: SlideData, baseTheme: DeckTheme, index: number): SlideLayout {
  const premium = baseTheme.premium;
  const role = premium ? (slide.layout === "title" ? premium.cover : slide.layout === "thanks" ? premium.closing : premium.content) : undefined;
  // Premium: har bir tur (titul, kontent, yakun) oʻz ranglari bilan chiziladi.
  const t: DeckTheme = role ? { ...baseTheme, bg: role.bg, surface: role.surface, title: role.title, text: role.text, accent: role.accent, accent2: role.accent2, onAccent: role.onAccent } : baseTheme;
  const b = builder(t);
  const bullets = slide.bullets;
  const head = (title: string) => heading(b, t, title, premium && role === premium.content ? premium.content.titleBox : undefined);
  const deco = () => {
    if (!role) return;
    b.elements.push(...role.deco);
    if (role.panel && role === premium?.content) b.shape("rect", 0.45, 0.3, SLIDE_W - 0.9, SLIDE_H - 0.6, role.panel.color, { transparency: role.panel.transparency, radius: 0.15 });
  };

  if (slide.layout === "thanks" && role && premium) {
    deco();
    const box = premium.closing.titleBox;
    b.text([slide.title], box.x, box.y, box.w, box.h, 54, 26, { color: t.title, font: t.headFont, bold: true, align: box.align, valign: "bottom" });
    b.text([slide.subtitle ?? ""], box.x, box.y + box.h + 0.1, box.w, 0.9, 22, 14, { color: t.text, align: box.align });
    return { background: t.bg, elements: b.elements };
  }

  if (slide.layout === "title" && role && premium) {
    deco();
    const box = premium.cover.titleBox;
    b.text([slide.title], box.x, box.y, box.w, box.h, 56, 24, { color: t.title, font: t.headFont, bold: true, align: box.align, valign: "middle" });
    b.text([slide.subtitle ?? ""], box.x, box.y + box.h + 0.1, box.w, 0.8, 24, 14, { color: t.text, align: box.align });
    b.text(bullets.slice(0, 3), box.x, 6.0, box.w, 0.95, 16, 11, { color: t.text, align: box.align, valign: "bottom" });
    return { background: t.bg, elements: b.elements };
  }

  if (slide.layout === "thanks") {
    b.shape("ellipse", -2, -2.5, 6, 6, t.onAccent, { transparency: 88 });
    b.shape("ellipse", 9.8, 4.2, 5.4, 5.4, t.accent2, { transparency: 60 });
    b.text([slide.title], 1.2, 2.1, 10.9, 2.2, 50, 28, { color: t.onAccent, font: t.headFont, bold: true, align: "center", valign: "bottom" });
    b.shape("rect", 6.1, 4.55, 1.15, 0.08, t.accent2);
    b.text([slide.subtitle ?? ""], 1.6, 4.85, 10.1, 1.1, 20, 14, { color: t.onAccent, align: "center" });
    return { background: t.accent, elements: b.elements };
  }

  deco();
  decorate(b, t);

  switch (slide.layout) {
    case "title": {
      b.shape("rect", 9.4, 0.9, 3.2, 5.7, t.accent, { radius: 0.2 });
      b.shape("ellipse", 10.15, 2.05, 1.7, 1.7, t.accent2);
      b.shape("ellipse", 10.9, 3.5, 2.2, 2.2, t.onAccent, { transparency: 80 });
      b.text([slide.title], 0.8, 1.1, 8.1, 2.9, 46, 24, { color: t.title, font: t.headFont, bold: true, valign: "bottom" });
      b.shape("rect", 0.83, 4.25, 1.6, 0.09, t.accent);
      b.text([slide.subtitle ?? ""], 0.8, 4.5, 8.1, 0.9, 22, 14);
      bulletsAsMeta(b, bullets);
      break;
    }
    case "agenda": {
      head(slide.title);
      const items = bullets.slice(0, 8);
      const columns = items.length > 4 ? 2 : 1;
      const perColumn = Math.ceil(items.length / columns);
      const width = columns === 2 ? 5.75 : 11.8;
      const rowH = Math.min(1.15, 4.9 / Math.max(1, perColumn));
      items.forEach((item, i) => {
        const x = 0.75 + Math.floor(i / perColumn) * 6.05;
        const y = 2.15 + (i % perColumn) * rowH;
        b.shape("rect", x, y, width, rowH - 0.16, t.surface, { radius: 0.1 });
        b.shape("rect", x, y, 0.75, rowH - 0.16, t.accent, { radius: 0.1 });
        b.text([String(i + 1)], x, y, 0.75, rowH - 0.16, 22, 14, { color: t.onAccent, bold: true, align: "center", valign: "middle" });
        b.text([item], x + 0.9, y, width - 1, rowH - 0.16, 20, 11, { valign: "middle" });
      });
      break;
    }
    case "imageText": {
      head(slide.title);
      const imageLeft = index % 2 === 0;
      const imageX = imageLeft ? 0.75 : 7.35;
      b.elements.push({ kind: "image", x: imageX, y: 2.1, w: 5.25, h: 4.7 });
      bulletList(b, bullets, imageLeft ? 6.35 : 0.75, 2.1, 6.25, 4.7);
      break;
    }
    case "twoColumns": {
      head(slide.title);
      const half = Math.ceil(bullets.length / 2);
      [bullets.slice(0, half), bullets.slice(half)].forEach((column, i) => {
        const x = 0.75 + i * 6.05;
        card(b, t, x, 2.1, 5.75, 4.7);
        bulletList(b, column, x + 0.2, 2.45, 5.35, 4.15, 20);
      });
      break;
    }
    case "stats": {
      head(slide.title);
      const stats = (slide.stats ?? []).slice(0, 4);
      const gap = 0.3;
      const width = (11.85 - gap * (stats.length - 1)) / Math.max(1, stats.length);
      stats.forEach((stat, i) => {
        const x = 0.75 + i * (width + gap);
        card(b, t, x, 2.15, width, 2.75);
        b.text([stat.value], x + 0.1, 2.35, width - 0.2, 1.3, 48, 20, { color: t.accent, font: t.headFont, bold: true, align: "center", valign: "bottom" });
        b.text([stat.label], x + 0.15, 3.75, width - 0.3, 1.0, 17, 11, { align: "center" });
      });
      bulletList(b, bullets, 0.75, 5.15, 11.85, 1.75, 18);
      break;
    }
    case "timeline": {
      head(slide.title);
      const steps = (slide.steps ?? []).slice(0, 6);
      const n = Math.max(1, steps.length);
      const width = 11.85 / n;
      b.shape("rect", 0.75, 3.86, 11.85, 0.07, t.accent);
      steps.forEach((step, i) => {
        const x = 0.75 + i * width;
        b.shape("ellipse", x + width / 2 - 0.19, 3.7, 0.38, 0.38, i % 2 ? t.accent2 : t.accent);
        b.text([step.head], x + 0.05, 2.2, width - 0.1, 1.35, 30, 14, { color: t.accent, font: t.headFont, bold: true, align: "center", valign: "bottom" });
        b.text([step.text], x + 0.1, 4.35, width - 0.2, 2.4, 17, 10, { align: "center" });
      });
      break;
    }
    case "process": {
      head(slide.title);
      const steps = (slide.steps ?? []).slice(0, 5);
      const n = Math.max(1, steps.length);
      const gap = 0.25;
      const width = (11.85 - gap * (n - 1)) / n;
      steps.forEach((step, i) => {
        const x = 0.75 + i * (width + gap);
        card(b, t, x, 2.2, width, 4.55);
        b.shape("ellipse", x + width / 2 - 0.4, 2.5, 0.8, 0.8, t.accent);
        b.text([String(i + 1)], x + width / 2 - 0.4, 2.5, 0.8, 0.8, 26, 14, { color: t.onAccent, font: t.headFont, bold: true, align: "center", valign: "middle" });
        b.text([step.head], x + 0.15, 3.45, width - 0.3, 0.95, 22, 12, { color: t.title, font: t.headFont, bold: true, align: "center", valign: "middle" });
        b.text([step.text], x + 0.15, 4.45, width - 0.3, 2.2, 16, 10, { align: "center" });
      });
      break;
    }
    case "comparison": {
      head(slide.title);
      const heads = (slide.table?.heads ?? []).slice(0, 3);
      const rows = (slide.table?.rows ?? []).slice(0, 5);
      const cols = Math.max(1, heads.length);
      const colW = 11.85 / cols;
      b.shape("rect", 0.75, 2.1, 11.85, 0.75, t.accent, { radius: 0.1 });
      heads.forEach((h, c) => b.text([h], 0.75 + c * colW + 0.1, 2.1, colW - 0.2, 0.75, 20, 12, { color: t.onAccent, font: t.headFont, bold: true, align: "center", valign: "middle" }));
      const rowH = (6.8 - 2.95) / Math.max(1, rows.length);
      rows.forEach((row, r) => {
        const y = 2.95 + r * rowH;
        b.shape("rect", 0.75, y, 11.85, rowH - 0.08, r % 2 ? t.bg : t.surface, { radius: 0.06 });
        for (let c = 0; c < cols; c++) {
          b.text([row[c] ?? ""], 0.75 + c * colW + 0.12, y, colW - 0.24, rowH - 0.08, 17, 10, { align: c === 0 && cols > 1 ? "left" : "center", valign: "middle", bold: c === 0 && cols > 1 });
        }
      });
      break;
    }
    case "quote": {
      b.shape("rect", 0.75, 2.2, 0.1, 4.4, t.accent);
      b.text(["“"], 1.1, 1.55, 2, 1.7, 110, 60, { color: t.accent, font: t.headFont, bold: true });
      b.text([bullets[0] ?? slide.title], 1.2, 2.9, 7.2, 2.9, 32, 16, { color: t.title, font: t.headFont, valign: "middle" });
      b.text([slide.subtitle ?? ""], 1.2, 5.95, 7.2, 0.7, 20, 12, { color: t.accent, bold: true });
      b.elements.push({ kind: "image", x: 8.85, y: 1.9, w: 3.75, h: 4.9 });
      break;
    }
    case "conclusion": {
      head(slide.title);
      b.shape("rect", 0.75, 2.1, 11.85, 4.7, t.surface, { radius: 0.15 });
      b.shape("rect", 0.75, 2.1, 0.14, 4.7, t.accent);
      bulletList(b, bullets, 1.15, 2.4, 11.2, 4.2);
      break;
    }
    default: {
      head(slide.title);
      bulletList(b, bullets, 0.75, 2.15, 11.85, 4.65, 24);
    }
  }

  if (slide.layout !== "title") {
    b.text([String(index + 1)], 12.25, 6.85, 0.75, 0.4, 12, 10, { align: "right", valign: "middle" });
  }
  return { background: t.bg, elements: b.elements };
}

function bulletsAsMeta(b: Builder, lines: string[]) {
  b.text(lines.slice(0, 3), 0.8, 5.55, 8.1, 1.25, 16, 11, { valign: "bottom" });
}

/** Shablon tanlashda koʻrsatiladigan 3 ta namuna slayd. */
export const SAMPLE_SLIDES: SlideData[] = [
  { layout: "title", title: "Orol dengizi: kecha va bugun", subtitle: "Ekologiya fanidan taqdimot", bullets: ["Tayyorladi: A. Karimova"] },
  {
    layout: "imageText",
    title: "Muammoning sabablari",
    bullets: ["Daryo suvlarining koʻp olinishi", "Sugʻorish tizimidagi yoʻqotishlar", "Iqlim oʻzgarishi taʼsiri"],
  },
  {
    layout: "stats",
    title: "Asosiy raqamlar",
    bullets: ["Namuna maʼlumotlari"],
    stats: [
      { value: "2", label: "yirik daryo" },
      { value: "60+", label: "yillik jarayon" },
      { value: "3", label: "yechim yoʻnalishi" },
    ],
  },
];
