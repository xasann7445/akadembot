import { readFileSync } from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import pptxModule from "pptxgenjs";
import { isTypedDeck, renderDeckSlide, type AnyDeck, type DeckElement, type SlideData } from "@akadembot/shared";
import { mathPng, texToSvg } from "./math.js";

// Kutubxona tiplari CommonJS shaklida yozilgan, ish vaqtida esa ESM yuklanadi.
type PptxClass = typeof pptxModule.default;
type Pptx = InstanceType<PptxClass>;
type Slide = ReturnType<Pptx["addSlide"]>;
const PptxGenJS = ((pptxModule as unknown as { default?: PptxClass }).default ?? pptxModule) as unknown as PptxClass;

const assetCache = new Map<string, string>();

/** Admin yuklagan shablonlar: FILES_DIR/templates (havola: "@<id>/<fayl>" → <id>/assets/<fayl>). */
let uploadedRoot: string | null = null;
export const setUploadedTemplatesRoot = (root: string) => {
  uploadedRoot = root;
};

function assetData(asset: string): string | null {
  const cached = assetCache.get(asset);
  if (cached) return cached;
  // Faqat admin yuklagan shablon rasmlari ("@<id>/<fayl>"); avvalgi ichki shablonlar rasmi endi yoʻq.
  const m = /^@([A-Za-z0-9]+)\/([\w.-]+)$/.exec(asset);
  if (!m || !uploadedRoot) return null;
  const base = path.resolve(uploadedRoot);
  const file = path.resolve(base, m[1]!, "assets", m[2]!);
  if (!file.startsWith(base + path.sep)) return null;
  try {
    const type = file.endsWith(".png") ? "png" : "jpeg";
    const data = `image/${type};base64,${readFileSync(file).toString("base64")}`;
    assetCache.set(asset, data);
    return data;
  } catch {
    return null;
  }
}

/** SVG (koʻrish) uchun: bezak rasmi data: URL koʻrinishida. */
export const assetDataUrl = (asset: string): string | null => {
  const data = assetData(asset);
  return data ? `data:${data}` : null;
};

export interface SlideImage {
  data: Buffer;
  type: "png" | "jpeg";
}

/** PNG yoki JPEG piksel oʻlchami; oʻqib boʻlmasa null. */
export function imageSize(buf: Buffer): { w: number; h: number } | null {
  if (buf.length >= 24 && buf.readUInt32BE(0) === 0x89504e47) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) return null;
    const marker = buf[i + 1]!;
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      const h = buf.readUInt16BE(i + 5);
      const w = buf.readUInt16BE(i + 7);
      return w > 0 && h > 0 ? { w, h } : null;
    }
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return null;
}

/** Formula rasmi (PNG), chizishdan oldin yasaladi: kalit — tex|rang|kenglik. */
type MathPngs = Map<string, string>;
const mathKey = (el: { tex: string; color: string; w: number }) => `${el.tex}|${el.color}|${el.w.toFixed(2)}`;

/**
 * Rangli bullet: pptxgenjs bullet rangini bermaydi. Har rangga xususiy belgi (U+E000…) beriladi, fayl yozilgach
 * u `<a:buClr>` + oddiy "•" ga almashtiriladi (PowerPoint da tahrirlanadigan haqiqiy bullet qoladi).
 */
type BulletCodes = Map<string, string>;
const bulletCode = (codes: BulletCodes, color: string) => {
  if (!codes.has(color)) codes.set(color, (0xe000 + codes.size).toString(16).toUpperCase());
  return codes.get(color)!;
};

async function colorBullets(file: Buffer, codes: BulletCodes): Promise<Buffer> {
  if (codes.size === 0) return file;
  const zip = await JSZip.loadAsync(file);
  for (const name of Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))) {
    let xml = await zip.file(name)!.async("string");
    for (const [color, code] of codes) xml = xml.split(`<a:buSzPct val="100000"/><a:buChar char="&#x${code};"/>`).join(`<a:buClr><a:srgbClr val="${color}"/></a:buClr><a:buSzPct val="100000"/><a:buChar char="&#x2022;"/>`);
    zip.file(name, xml);
  }
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

type TextEl = Extract<DeckElement, { kind: "text" }>;

/** Matn boʻlaklari: oddiy matnda har band bitta boʻlak; rich matnda har boʻlak oʻz rang/qalin/kursiv/oʻlchami bilan. */
function textRuns(el: TextEl, codes: BulletCodes) {
  const bullet = el.bullet ? { bullet: { indent: Math.round(el.size * 1.1), ...(el.bulletColor ? { characterCode: bulletCode(codes, el.bulletColor) } : {}) } } : {};
  if (!el.runs?.length) {
    return el.lines.map((line, i) => ({
      text: line,
      options: { ...bullet, breakLine: i < el.lines.length - 1, paraSpaceAfter: i < el.lines.length - 1 ? Math.round(el.size * 0.4) : 0 },
    }));
  }
  // yangi band belgisi — yangi band: oldingi boʻlak breakLine bilan yopiladi
  const out: { text: string; options: Record<string, unknown> }[] = [];
  for (const run of el.runs) {
    run.t.split("\n").forEach((chunk, ci) => {
      if (ci > 0 && out.length) out[out.length - 1]!.options.breakLine = true;
      if (!chunk) return;
      out.push({
        text: chunk,
        options: {
          ...bullet,
          paraSpaceAfter: Math.round(el.size * 0.4),
          ...(run.c ? { color: run.c } : {}),
          ...(run.b !== undefined ? { bold: run.b } : {}),
          ...(run.i !== undefined ? { italic: run.i } : {}),
          ...(run.u ? { underline: { style: "sng" } } : {}),
          ...(run.s ? { fontSize: run.s } : {}),
        },
      });
    });
  }
  return out as unknown as Parameters<Slide["addText"]>[0];
}

function draw(pptx: Pptx, slide: Slide, el: DeckElement, image: SlideImage | undefined, math: MathPngs, codes: BulletCodes) {
  const box = { x: el.x, y: el.y, w: el.w, h: el.h, ...(el.rot ? { rotate: el.rot } : {}) };
  switch (el.kind) {
    case "rect":
    case "ellipse": {
      const shape = el.kind === "ellipse" ? pptx.ShapeType.ellipse : el.radius ? pptx.ShapeType.roundRect : pptx.ShapeType.rect;
      slide.addShape(shape, {
        ...box,
        fill: { color: el.fill, transparency: el.transparency ?? 0 },
        line: el.stroke ? { color: el.stroke.color, width: el.stroke.width } : { type: "none" },
        ...(el.radius && el.kind === "rect" ? { rectRadius: Math.min(el.radius, Math.min(el.w, el.h) / 2) } : {}),
      });
      break;
    }
    case "line":
      slide.addShape(pptx.ShapeType.line, {
        ...box,
        ...(el.flipV ? { flipV: true } : {}),
        line: {
          color: el.color,
          width: el.width,
          ...(el.dash ? { dashType: "dash" as const } : {}),
          ...(el.arrow === "end" || el.arrow === "both" ? { endArrowType: "triangle" as const } : {}),
          ...(el.arrow === "start" || el.arrow === "both" ? { beginArrowType: "triangle" as const } : {}),
        },
      });
      break;
    case "poly":
      slide.addShape("custGeom" as Parameters<Slide["addShape"]>[0], {
        ...box,
        fill: { color: el.fill, transparency: el.transparency ?? 0 },
        line: { type: "none" },
        points: [...el.points.map(([px, py]) => ({ x: px * el.w, y: py * el.h })), { close: true as const }],
      });
      break;
    case "math": {
      const data = math.get(mathKey(el));
      if (data) slide.addImage({ ...box, data });
      break;
    }
    case "chart": {
      const c = el.chart;
      const common = {
        ...box,
        chartColors: c.colors,
        catAxisLabelColor: c.text,
        valAxisLabelColor: c.text,
        catAxisLabelFontFace: c.font,
        valAxisLabelFontFace: c.font,
        catAxisLabelFontSize: c.size - 1,
        valAxisLabelFontSize: c.size - 2,
        dataLabelColor: c.text,
        dataLabelFontFace: c.font,
        dataLabelFontSize: c.size - 1,
        valGridLine: { color: c.grid, size: 0.5 },
        catGridLine: { style: "none" as const },
        showValue: true,
        showLegend: false,
      };
      const data = [{ name: c.unit ?? "", labels: c.labels, values: c.values }];
      if (c.type === "pie") {
        slide.addChart(pptx.ChartType.pie, data, { ...common, showValue: false, showPercent: true, showLegend: true, legendPos: "r", legendColor: c.text, legendFontFace: c.font, legendFontSize: c.size, dataLabelColor: "FFFFFF", dataLabelPosition: "ctr" });
      } else if (c.type === "line") {
        slide.addChart(pptx.ChartType.line, data, { ...common, lineSize: 3, lineDataSymbol: "circle", lineDataSymbolSize: 8, dataLabelPosition: "t" });
      } else {
        slide.addChart(pptx.ChartType.bar, data, { ...common, barDir: "col", barGapWidthPct: 60, dataLabelPosition: "outEnd" });
      }
      break;
    }
    case "image":
      if (image) {
        const data = `image/${image.type};base64,${image.data.toString("base64")}`;
        const size = imageSize(image.data);
        if (!size) slide.addImage({ ...box, data });
        else {
          // Rasm qutini toʻldiradi (cover): nisbati buzilmaydi, ortiqchasi markazdan kesiladi.
          const scale = Math.max(el.w / size.w, el.h / size.h);
          const w = size.w * scale;
          const h = size.h * scale;
          slide.addImage({ x: el.x, y: el.y, w, h, data, sizing: { type: "crop", x: (w - el.w) / 2, y: (h - el.h) / 2, w: el.w, h: el.h } });
        }
      }
      break;
    case "picture": {
      const data = assetData(el.asset);
      if (data) slide.addImage({ ...box, data });
      break;
    }
    case "text":
      slide.addText(
        textRuns(el, codes),
        {
          ...box,
          fontSize: el.size,
          fontFace: el.font,
          color: el.color,
          bold: el.bold ?? false,
          italic: el.italic ?? false,
          ...(el.underline ? { underline: { style: "sng" as const } } : {}),
          align: el.align ?? "left",
          valign: el.valign ?? "top",
          margin: 2,
          fit: "shrink",
        },
      );
      break;
  }
}

/** Brauzer preview bilan bir xil maketdan .pptx yasaydi (eski va yangi taqdimotlar). */
export async function buildPptx(deck: AnyDeck, images: Map<number, SlideImage> = new Map()): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.title = deck.title;
  pptx.company = "AkademBot";

  const layouts = deck.slides.map((_, index) => renderDeckSlide(deck, index));
  // Formulalar oldindan PNG qilinadi (chizish sinxron).
  const math: MathPngs = new Map();
  if (isTypedDeck(deck)) {
    for (const layout of layouts) {
      for (const el of layout.elements) {
        if (el.kind !== "math" || math.has(mathKey(el))) continue;
        const img = deck.math?.[el.tex] ?? texToSvg(el.tex);
        if (img) math.set(mathKey(el), `image/png;base64,${(await mathPng(img, el.color, el.w)).toString("base64")}`);
      }
    }
  }

  const codes: BulletCodes = new Map();
  layouts.forEach((layout, index) => {
    const slide = pptx.addSlide();
    slide.background = { color: layout.background };
    for (const element of layout.elements) draw(pptx, slide, element, images.get(index), math, codes);
    const notes = isTypedDeck(deck) ? deck.slides[index]!.notes : (deck.slides[index] as SlideData).notes;
    if (notes) slide.addNotes(notes);
  });

  return colorBullets((await pptx.write({ outputType: "nodebuffer" })) as Buffer, codes);
}
