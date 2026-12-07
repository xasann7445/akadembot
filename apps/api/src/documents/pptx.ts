import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pptxModule from "pptxgenjs";
import { findDeckTheme, layoutSlide, type DeckData, type DeckElement } from "@akadembot/shared";

// Kutubxona tiplari CommonJS shaklida yozilgan, ish vaqtida esa ESM yuklanadi.
type PptxClass = typeof pptxModule.default;
type Pptx = InstanceType<PptxClass>;
type Slide = ReturnType<Pptx["addSlide"]>;
const PptxGenJS = ((pptxModule as unknown as { default?: PptxClass }).default ?? pptxModule) as unknown as PptxClass;

/** Premium shablon bezaklari: apps/api/assets/premium/<shablon>/<fayl> */
export const PREMIUM_ASSETS = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "assets", "premium");
const assetCache = new Map<string, string>();

/** Admin yuklagan shablonlar: FILES_DIR/templates (havola: "@<id>/<fayl>" → <id>/assets/<fayl>). */
let uploadedRoot: string | null = null;
export const setUploadedTemplatesRoot = (root: string) => {
  uploadedRoot = root;
};

function assetData(asset: string): string | null {
  const cached = assetCache.get(asset);
  if (cached) return cached;
  let file: string;
  if (asset.startsWith("@")) {
    const m = /^@([A-Za-z0-9]+)\/([\w.-]+)$/.exec(asset);
    if (!m || !uploadedRoot) return null;
    const base = path.resolve(uploadedRoot);
    file = path.resolve(base, m[1]!, "assets", m[2]!);
    if (!file.startsWith(base + path.sep)) return null;
  } else {
    file = path.resolve(PREMIUM_ASSETS, asset);
    // Faqat assets/premium ichidagi fayl oʻqiladi.
    if (!file.startsWith(PREMIUM_ASSETS + path.sep)) return null;
  }
  try {
    const type = file.endsWith(".png") ? "png" : "jpeg";
    const data = `image/${type};base64,${readFileSync(file).toString("base64")}`;
    assetCache.set(asset, data);
    return data;
  } catch {
    return null;
  }
}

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

function draw(pptx: Pptx, slide: Slide, el: DeckElement, image?: SlideImage) {
  const box = { x: el.x, y: el.y, w: el.w, h: el.h };
  switch (el.kind) {
    case "rect":
    case "ellipse": {
      const shape = el.kind === "ellipse" ? pptx.ShapeType.ellipse : el.radius ? pptx.ShapeType.roundRect : pptx.ShapeType.rect;
      slide.addShape(shape, {
        ...box,
        fill: { color: el.fill, transparency: el.transparency ?? 0 },
        line: { type: "none" },
        ...(el.radius && el.kind === "rect" ? { rectRadius: el.radius } : {}),
      });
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
        el.lines.map((line, i) => ({
          text: line,
          options: {
            ...(el.bullet ? { bullet: { indent: Math.round(el.size * 1.1) } } : {}),
            breakLine: i < el.lines.length - 1,
            paraSpaceAfter: i < el.lines.length - 1 ? Math.round(el.size * 0.4) : 0,
          },
        })),
        {
          ...box,
          fontSize: el.size,
          fontFace: el.font,
          color: el.color,
          bold: el.bold ?? false,
          align: el.align ?? "left",
          valign: el.valign ?? "top",
          margin: 2,
          fit: "shrink",
        },
      );
      break;
  }
}

/** Brauzer preview bilan bir xil maketdan .pptx yasaydi. */
export async function buildPptx(deck: DeckData, images: Map<number, SlideImage> = new Map()): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.title = deck.title;
  pptx.company = "AkademBot";
  const theme = deck.themeData ?? findDeckTheme(deck.theme);

  deck.slides.forEach((data, index) => {
    const slide = pptx.addSlide();
    const layout = layoutSlide(data, theme, index);
    slide.background = { color: layout.background };
    for (const element of layout.elements) draw(pptx, slide, element, images.get(index));
    if (data.notes) slide.addNotes(data.notes);
  });

  return (await pptx.write({ outputType: "nodebuffer" })) as Buffer;
}
