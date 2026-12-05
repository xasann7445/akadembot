import type { DeckTheme } from "./templates.js";

/**
 * Slayd maketlari. Natija — joylashtirilgan shakllar roʻyxati: server undan
 * .pptx yasaydi, brauzer esa aynan shu roʻyxatni preview qilib chizadi.
 * Oʻlchamlar duymda (13.333 × 7.5), shrift punktda.
 */
export const SLIDE_W = 13.333;
export const SLIDE_H = 7.5;

export const DECK_LAYOUTS = ["title", "agenda", "bullets", "imageText", "twoColumns", "stats", "conclusion", "thanks"] as const;
export type DeckLayout = (typeof DECK_LAYOUTS)[number];

export interface SlideData {
  layout: DeckLayout;
  title: string;
  subtitle?: string;
  bullets: string[];
  stats?: { value: string; label: string }[];
  imageQuery?: string;
  /** Saqlangan rasm fayli nomi */
  image?: string | null;
  notes?: string;
}

export interface DeckData {
  title: string;
  theme: string;
  slides: SlideData[];
}

interface Box {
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
  | (Box & { kind: "image" });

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

const heading = (b: Builder, t: DeckTheme, title: string) => {
  b.text([title], 0.75, 0.5, 10.4, 1.15, 34, 22, { color: t.title, font: t.headFont, bold: true, valign: "middle" });
  b.shape("rect", 0.78, 1.72, 1.1, 0.07, t.accent);
};

function bulletList(b: Builder, lines: string[], x: number, y: number, w: number, h: number, max = 22) {
  b.text(lines, x, y, w, h, max, 11, { bullet: true, valign: "top" });
}

function card(b: Builder, t: DeckTheme, x: number, y: number, w: number, h: number) {
  b.shape("rect", x, y, w, h, t.surface, { radius: 0.12 });
  b.shape("rect", x, y, w, 0.09, t.accent);
}

/** index: slaydning tartib raqami (0 dan), rasm tomonini almashtirish uchun ham ishlatiladi. */
export function layoutSlide(slide: SlideData, theme: DeckTheme, index: number): SlideLayout {
  const b = builder(theme);
  const t = theme;
  const bullets = slide.bullets;

  if (slide.layout === "thanks") {
    b.shape("ellipse", -2, -2.5, 6, 6, t.onAccent, { transparency: 88 });
    b.shape("ellipse", 9.8, 4.2, 5.4, 5.4, t.accent2, { transparency: 60 });
    b.text([slide.title], 1.2, 2.1, 10.9, 2.2, 50, 28, { color: t.onAccent, font: t.headFont, bold: true, align: "center", valign: "bottom" });
    b.shape("rect", 6.1, 4.55, 1.15, 0.08, t.accent2);
    b.text([slide.subtitle ?? ""], 1.6, 4.85, 10.1, 1.1, 20, 14, { color: t.onAccent, align: "center" });
    return { background: t.accent, elements: b.elements };
  }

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
      heading(b, t, slide.title);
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
      heading(b, t, slide.title);
      const imageLeft = index % 2 === 0;
      const imageX = imageLeft ? 0.75 : 7.35;
      b.elements.push({ kind: "image", x: imageX, y: 2.1, w: 5.25, h: 4.7 });
      bulletList(b, bullets, imageLeft ? 6.35 : 0.75, 2.1, 6.25, 4.7);
      break;
    }
    case "twoColumns": {
      heading(b, t, slide.title);
      const half = Math.ceil(bullets.length / 2);
      [bullets.slice(0, half), bullets.slice(half)].forEach((column, i) => {
        const x = 0.75 + i * 6.05;
        card(b, t, x, 2.1, 5.75, 4.7);
        bulletList(b, column, x + 0.2, 2.45, 5.35, 4.15, 20);
      });
      break;
    }
    case "stats": {
      heading(b, t, slide.title);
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
    case "conclusion": {
      heading(b, t, slide.title);
      b.shape("rect", 0.75, 2.1, 11.85, 4.7, t.surface, { radius: 0.15 });
      b.shape("rect", 0.75, 2.1, 0.14, 4.7, t.accent);
      bulletList(b, bullets, 1.15, 2.4, 11.2, 4.2);
      break;
    }
    default: {
      heading(b, t, slide.title);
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
