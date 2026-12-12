/**
 * Shablon importi kutubxonasi: .pptx (bufer) → { theme JSON, bezak rasmlari, 3 ta preview }.
 *
 * Admin paneldagi yuklash shu funksiyani ishlatadi; natija FILES_DIR/templates/<id>/ da.
 * Har bir .pptx dan (XML) fon, rasm va shakllar, ranglar, shriftlar va sarlavha joylari ajratib olinadi.
 * Bir vaqtda faqat bitta import ishlaydi (navbat), har biriga vaqt chegarasi bor.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import sharp, { type Sharp } from "sharp";
import { XMLParser } from "fast-xml-parser";
import { PREVIEW_KINDS, autoAccentsFor, SAMPLE_DATA, SLIDE_H, SLIDE_W, layoutToSvg, renderTypedSlide, type DeckElement, type DeckTheme, type PremiumDesign, type PremiumRole } from "@akadembot/shared";
import { mapFont } from "./fonts.js";

/** Import chegaralari (xavfsizlik). */
export const LIMITS = {
  maxBytes: 60 * 1024 * 1024,
  maxUnpacked: 300 * 1024 * 1024,
  maxFiles: 3000,
  maxXml: 20 * 1024 * 1024,
  maxMedia: 30 * 1024 * 1024,
  timeoutMs: 5 * 60 * 1000,
};

export class ImportError extends Error {
  constructor(public code: string, message?: string) {
    super(message ?? code);
  }
}

/** Joriy import holati (navbat tufayli bir vaqtda bitta). */
interface Run {
  sldW: number;
  sldH: number;
  assetsDir: string;
  assetRef: (file: string) => string;
  used: Map<string, string>;
  files: Map<string, string>;
  deadline: number;
}
let run: Run;
const tick = () => {
  if (run && Date.now() > run.deadline) throw new ImportError("import_timeout");
};

const EMU = 914400;
const PPI = 100;
const MAX_PX = 1600;

// ---------- XML ----------

export interface Node {
  name: string;
  attrs: Record<string, string>;
  children: Node[];
  text: string;
}

const parser = new XMLParser({ preserveOrder: true, ignoreAttributes: false, attributeNamePrefix: "", textNodeName: "#text", parseAttributeValue: false, trimValues: false, processEntities: false });

function toNode(item: Record<string, unknown>): Node | null {
  const name = Object.keys(item).find((k) => k !== ":@" && k !== "#text");
  if (!name) return null;
  const attrs = (item[":@"] as Record<string, string> | undefined) ?? {};
  const raw = item[name] as Record<string, unknown>[];
  const children: Node[] = [];
  let text = "";
  for (const child of raw) {
    if ("#text" in child) text += String(child["#text"]);
    else {
      const n = toNode(child);
      if (n) children.push(n);
    }
  }
  return { name: name.replace(/^[A-Za-z0-9]+:/, ""), attrs, children, text };
}

/** XML xavfsiz oʻqiladi: DOCTYPE/ENTITY (tashqi va ichki obyektlar) rad etiladi, entity ochilmaydi. */
export const parseXml = (xml: string): Node => {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new ImportError("unsafe_xml", "XML da DOCTYPE/ENTITY mumkin emas");
  return parseXmlSafe(xml);
};
const parseXmlSafe = (xml: string): Node => toNode(parser.parse(xml).find((i: Record<string, unknown>) => !("?xml" in i)) as Record<string, unknown>)!;
export const child = (n: Node | undefined, name: string) => n?.children.find((c) => c.name === name);
export const kids = (n: Node | undefined, name: string) => n?.children.filter((c) => c.name === name) ?? [];
export const find = (n: Node | undefined, name: string): Node | undefined => {
  if (!n) return undefined;
  for (const c of n.children) {
    if (c.name === name) return c;
    const deep = find(c, name);
    if (deep) return deep;
  }
  return undefined;
};
const num = (v: string | undefined, d = 0) => (v === undefined || Number.isNaN(Number(v)) ? d : Number(v));

// ---------- ranglar ----------

const hex = (v: string) => v.toUpperCase();
const lum = (h: string) => {
  const c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};
const mix = (a: string, b: string, t: number) =>
  [0, 2, 4].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("").toUpperCase();
const sat = (h: string) => {
  const c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const mx = Math.max(...c);
  const mn = Math.min(...c);
  return mx === 0 ? 0 : (mx - mn) / mx;
};
const dist = (a: string, b: string) => [0, 2, 4].reduce((s, i) => s + Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)), 0);

interface Paint {
  color: string;
  alpha: number;
}

function colorOf(n: Node | undefined, theme: Record<string, string>): Paint | null {
  const c = n?.children.find((k) => ["srgbClr", "schemeClr", "prstClr", "sysClr"].includes(k.name));
  if (!c) return null;
  let color: string | undefined;
  if (c.name === "srgbClr") color = c.attrs.val;
  else if (c.name === "prstClr") color = c.attrs.val === "white" ? "FFFFFF" : "000000";
  else if (c.name === "sysClr") color = c.attrs.lastClr ?? "000000";
  else {
    const alias: Record<string, string> = { tx1: "dk1", bg1: "lt1", tx2: "dk2", bg2: "lt2" };
    color = theme[alias[c.attrs.val ?? ""] ?? c.attrs.val ?? ""];
  }
  if (!color || !/^[0-9A-Fa-f]{6}$/.test(color)) return null;
  const alpha = child(c, "alpha") ? num(child(c, "alpha")!.attrs.val, 100000) / 100000 : 1;
  return { color: hex(color), alpha };
}

// ---------- slayd elementlari ----------

interface Xf {
  x: number;
  y: number;
  w: number;
  h: number;
  flipH: boolean;
  flipV: boolean;
  rot: number;
}

interface Affine {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
}

type Fill =
  | { kind: "solid"; color: string; alpha: number }
  | { kind: "grad"; stops: { pos: number; color: string }[]; angle: number }
  | { kind: "blip"; rid: string; crop: { l: number; t: number; r: number; b: number } }
  | { kind: "none" };

interface Raw {
  xf: Xf; // duymda, slayd koordinatalarida
  fill: Fill;
  geom: { type: "rect" | "ellipse" | "path"; paths?: PathSpec[] };
  stroke?: { color: string; w: number };
  text?: { text: string; size: number; color: string; font: string; bold: boolean; align: "left" | "center" | "right" };
  isPic: boolean;
}

interface PathSpec {
  w: number;
  h: number;
  d: string[];
}

function readXf(spPr: Node | undefined, af: Affine): Xf | null {
  const xfrm = child(spPr, "xfrm");
  const off = child(xfrm, "off");
  const ext = child(xfrm, "ext");
  if (!xfrm || !off || !ext) return null;
  const x = num(off.attrs.x);
  const y = num(off.attrs.y);
  const w = num(ext.attrs.cx);
  const h = num(ext.attrs.cy);
  return {
    x: (x * af.sx + af.tx) / EMU,
    y: (y * af.sy + af.ty) / EMU,
    w: (w * af.sx) / EMU,
    h: (h * af.sy) / EMU,
    flipH: xfrm.attrs.flipH === "true" || xfrm.attrs.flipH === "1",
    flipV: xfrm.attrs.flipV === "true" || xfrm.attrs.flipV === "1",
    rot: num(xfrm.attrs.rot) / 60000,
  };
}

function readFill(spPr: Node | undefined, theme: Record<string, string>): Fill {
  if (!spPr) return { kind: "none" };
  const solid = child(spPr, "solidFill");
  if (solid) {
    const c = colorOf(solid, theme);
    return c ? { kind: "solid", color: c.color, alpha: c.alpha } : { kind: "none" };
  }
  const grad = child(spPr, "gradFill");
  if (grad) {
    const stops = kids(child(grad, "gsLst"), "gs")
      .map((gs) => ({ pos: num(gs.attrs.pos) / 100000, color: colorOf(gs, theme)?.color ?? "" }))
      .filter((s) => s.color);
    const ang = num(child(grad, "lin")?.attrs.ang) / 60000;
    if (stops.length >= 2) return { kind: "grad", stops, angle: ang };
    if (stops.length === 1) return { kind: "solid", color: stops[0]!.color, alpha: 1 };
  }
  const blip = child(spPr, "blipFill");
  if (blip) return blipFill(blip);
  return { kind: "none" };
}

function blipFill(blip: Node): Fill {
  const rid = child(blip, "blip")?.attrs["r:embed"];
  if (!rid) return { kind: "none" };
  const src = child(blip, "srcRect")?.attrs ?? {};
  return { kind: "blip", rid, crop: { l: num(src.l) / 100000, t: num(src.t) / 100000, r: num(src.r) / 100000, b: num(src.b) / 100000 } };
}

function readGeom(spPr: Node | undefined): Raw["geom"] {
  const cust = child(spPr, "custGeom");
  if (cust) {
    const paths: PathSpec[] = [];
    for (const p of kids(child(cust, "pathLst"), "path")) {
      if (p.attrs.fill === "none" && p.attrs.stroke !== "false") continue;
      const w = num(p.attrs.w) || 1;
      const h = num(p.attrs.h) || 1;
      const d: string[] = [];
      let cx = 0;
      let cy = 0;
      const pt = (n: Node | undefined) => [num(n?.attrs.x), num(n?.attrs.y)] as const;
      for (const cmd of p.children) {
        const pts = kids(cmd, "pt").map((n) => pt(n));
        if (cmd.name === "moveTo" && pts[0]) {
          [cx, cy] = pts[0];
          d.push(`M${cx} ${cy}`);
        } else if (cmd.name === "lnTo" && pts[0]) {
          [cx, cy] = pts[0];
          d.push(`L${cx} ${cy}`);
        } else if (cmd.name === "cubicBezTo" && pts.length === 3) {
          d.push(`C${pts.map((q) => q.join(" ")).join(" ")}`);
          [cx, cy] = pts[2]!;
        } else if (cmd.name === "quadBezTo" && pts.length === 2) {
          d.push(`Q${pts.map((q) => q.join(" ")).join(" ")}`);
          [cx, cy] = pts[1]!;
        } else if (cmd.name === "arcTo") {
          const wR = num(cmd.attrs.wR);
          const hR = num(cmd.attrs.hR);
          const st = (num(cmd.attrs.stAng) / 60000) * (Math.PI / 180);
          const sw = (num(cmd.attrs.swAng) / 60000) * (Math.PI / 180);
          if (wR > 0 && hR > 0) {
            const t1 = Math.atan2(Math.sin(st) * wR, Math.cos(st) * hR);
            const t2 = Math.atan2(Math.sin(st + sw) * wR, Math.cos(st + sw) * hR);
            const ox = cx - wR * Math.cos(t1);
            const oy = cy - hR * Math.sin(t1);
            const ex = ox + wR * Math.cos(t2);
            const ey = oy + hR * Math.sin(t2);
            d.push(`A${wR} ${hR} 0 ${Math.abs(sw) > Math.PI ? 1 : 0} ${sw > 0 ? 1 : 0} ${ex} ${ey}`);
            cx = ex;
            cy = ey;
          }
        } else if (cmd.name === "close") d.push("Z");
      }
      if (d.length) paths.push({ w, h, d });
    }
    if (paths.length) return { type: "path", paths };
  }
  const prst = child(spPr, "prstGeom")?.attrs.prst ?? "rect";
  return { type: prst === "ellipse" ? "ellipse" : "rect" };
}

function readText(txBody: Node | undefined, theme: Record<string, string>): Raw["text"] | undefined {
  if (!txBody) return undefined;
  let text = "";
  let style: { size: number; color: string; font: string; bold: boolean } | null = null;
  let align: "left" | "center" | "right" = "left";
  for (const p of kids(txBody, "p")) {
    const algn = child(p, "pPr")?.attrs.algn;
    let line = "";
    for (const r of kids(p, "r")) {
      const t = child(r, "t")?.text ?? "";
      if (!t.trim() && !line) continue;
      line += t;
      if (!style && t.trim()) {
        const rPr = child(r, "rPr");
        style = {
          size: num(rPr?.attrs.sz, 1800) / 100,
          color: colorOf(child(rPr, "solidFill"), theme)?.color ?? "000000",
          font: child(rPr, "latin")?.attrs.typeface ?? "",
          bold: rPr?.attrs.b === "true" || rPr?.attrs.b === "1",
        };
        align = algn === "ctr" ? "center" : algn === "r" ? "right" : "left";
      }
    }
    text += (text && line ? " " : "") + line.trim();
  }
  if (!text.trim() || !style) return undefined;
  return { text: text.trim(), align, ...style };
}

interface Ctx {
  theme: Record<string, string>;
}

function walk(tree: Node, af: Affine, ctx: Ctx, out: Raw[]) {
  for (const n of tree.children) {
    if (n.name === "grpSp") {
      const xfrm = child(child(n, "grpSpPr"), "xfrm");
      const off = child(xfrm, "off");
      const ext = child(xfrm, "ext");
      const choff = child(xfrm, "chOff");
      const chext = child(xfrm, "chExt");
      if (off && ext && choff && chext && num(chext.attrs.cx) && num(chext.attrs.cy)) {
        const kx = num(ext.attrs.cx) / num(chext.attrs.cx);
        const ky = num(ext.attrs.cy) / num(chext.attrs.cy);
        const inner: Affine = {
          sx: af.sx * kx,
          sy: af.sy * ky,
          tx: af.sx * (num(off.attrs.x) - num(choff.attrs.x) * kx) + af.tx,
          ty: af.sy * (num(off.attrs.y) - num(choff.attrs.y) * ky) + af.ty,
        };
        walk(n, inner, ctx, out);
      } else walk(n, af, ctx, out);
    } else if (n.name === "sp" || n.name === "pic") {
      const spPr = child(n, "spPr");
      const xf = readXf(spPr, af);
      if (!xf || xf.w <= 0 || xf.h <= 0) continue;
      const isPic = n.name === "pic";
      let fill: Fill = isPic ? blipFill(child(n, "blipFill")!) : readFill(spPr, ctx.theme);
      if (isPic && !child(n, "blipFill")) fill = { kind: "none" };
      const ln = child(spPr, "ln");
      const lc = ln && child(ln, "solidFill") ? colorOf(child(ln, "solidFill"), ctx.theme) : null;
      out.push({
        xf,
        fill,
        geom: readGeom(spPr),
        stroke: lc && num(ln?.attrs.w) > 0 ? { color: lc.color, w: num(ln?.attrs.w) / EMU } : undefined,
        text: readText(child(n, "txBody"), ctx.theme),
        isPic,
      });
    }
  }
}

// ---------- rasterlash ----------


interface Rel {
  [rid: string]: string;
}

async function rasterize(raw: Raw, zip: JSZip, rels: Rel, slideNo: number, index: number): Promise<DeckElement | null> {
  const k = SLIDE_W / (run.sldW / EMU);
  const { xf } = raw;
  const box = { x: xf.x * k, y: xf.y * k, w: xf.w * k, h: xf.h * k };
  if (box.x >= SLIDE_W || box.y >= SLIDE_H || box.x + box.w <= 0 || box.y + box.h <= 0) return null;

  // Oddiy bir xil rang: rasmsiz shakl.
  const plain = raw.fill.kind === "solid" && !raw.stroke && raw.geom.type !== "path";
  if (plain && raw.fill.kind === "solid") {
    return { kind: raw.geom.type === "ellipse" ? "ellipse" : "rect", ...box, fill: raw.fill.color, ...(raw.fill.alpha < 1 ? { transparency: Math.round((1 - raw.fill.alpha) * 100) } : {}) } as DeckElement;
  }
  if (raw.fill.kind === "none" && !raw.stroke) return null;

  const pxW = Math.max(4, Math.min(MAX_PX, Math.round(xf.w * k * PPI)));
  const pxH = Math.max(4, Math.min(MAX_PX, Math.round(xf.h * k * PPI)));
  const swap = Math.round(xf.rot) % 180 !== 0 && Math.abs(Math.round(xf.rot) % 90) === 0;
  const W = swap ? pxH : pxW;
  const H = swap ? pxW : pxH;

  let img: Sharp;
  let hasAlpha = false;
  if (raw.fill.kind === "blip") {
    const target = rels[raw.fill.rid];
    if (!target) return null;
    if (!zip.file(target)) return null;
    let base = sharp(await readEntry(zip, target, LIMITS.maxMedia, "nodebuffer"), { failOn: "none" });
    const meta = await base.metadata();
    const c = raw.fill.crop;
    if (meta.width && meta.height && (c.l || c.t || c.r || c.b)) {
      const left = Math.round(meta.width * c.l);
      const top = Math.round(meta.height * c.t);
      const width = Math.max(1, meta.width - left - Math.round(meta.width * c.r));
      const height = Math.max(1, meta.height - top - Math.round(meta.height * c.b));
      base = sharp(await base.extract({ left, top, width, height }).toBuffer());
    }
    img = base.resize(W, H, { fit: "fill" }).ensureAlpha();
    hasAlpha = Boolean(meta.hasAlpha);
  } else {
    const fillSvg = svgFill(raw.fill);
    img = sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs>${fillSvg.defs}</defs><rect width="${W}" height="${H}" fill="${fillSvg.paint}" fill-opacity="${fillSvg.opacity}"/></svg>`));
    hasAlpha = true;
  }

  // Shakl (yoki chiziq) niqobi.
  if (raw.geom.type === "path" || raw.geom.type === "ellipse" || raw.stroke) {
    const shape = shapeSvg(raw, W, H);
    if (raw.fill.kind === "blip" || raw.fill.kind === "solid" || raw.fill.kind === "grad") {
      const mask = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${shape.fillOnly}</svg>`)).png().toBuffer();
      img = sharp(await img.png().toBuffer()).composite([{ input: mask, blend: "dest-in" }]);
      hasAlpha = true;
    }
    if (shape.stroke) {
      const base = await img.png().toBuffer();
      const line = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${shape.stroke}</svg>`)).png().toBuffer();
      img = sharp(base).composite([{ input: line }]);
      hasAlpha = true;
    }
  }

  if (xf.flipH) img = sharp(await img.png().toBuffer()).flop();
  if (xf.flipV) img = sharp(await img.png().toBuffer()).flip();
  if (swap) img = sharp(await img.png().toBuffer()).rotate(((Math.round(xf.rot) % 360) + 360) % 360);

  // Slayddan chiqib ketgan qismi kesiladi.
  let outBox = box;
  const png = await img.png().toBuffer();
  const vis = {
    x: Math.max(0, box.x),
    y: Math.max(0, box.y),
    r: Math.min(SLIDE_W, box.x + box.w),
    b: Math.min(SLIDE_H, box.y + box.h),
  };
  let pipeline = sharp(png);
  if (vis.x !== box.x || vis.y !== box.y || vis.r !== box.x + box.w || vis.b !== box.y + box.h) {
    const left = Math.round(((vis.x - box.x) / box.w) * pxW);
    const top = Math.round(((vis.y - box.y) / box.h) * pxH);
    const width = Math.max(1, Math.min(pxW - left, Math.round(((vis.r - vis.x) / box.w) * pxW)));
    const height = Math.max(1, Math.min(pxH - top, Math.round(((vis.b - vis.y) / box.h) * pxH)));
    pipeline = pipeline.extract({ left, top, width, height });
    outBox = { x: vis.x, y: vis.y, w: vis.r - vis.x, h: vis.b - vis.y };
  }

  // Shaffof piksel yoʻq boʻlsa JPEG (kichikroq), boʻlmasa PNG.
  const stats = await sharp(png).stats();
  const opaque = !hasAlpha || (stats.channels[3]?.min ?? 255) >= 250;
  const buf = opaque ? await pipeline.flatten({ background: "#ffffff" }).jpeg({ quality: 80, mozjpeg: true }).toBuffer() : await pipeline.png({ palette: true, quality: 85, compressionLevel: 9 }).toBuffer();
  const key = `${buf.length}:${buf.subarray(0, 64).toString("hex")}:${buf.subarray(-32).toString("hex")}`;
  let name = run.used.get(key);
  if (!name) {
    name = `s${slideNo}-${index}.${opaque ? "jpg" : "png"}`;
    mkdirSync(run.assetsDir, { recursive: true });
    writeFileSync(path.join(run.assetsDir, name), buf);
    run.used.set(key, name);
    run.files.set(run.assetRef(name), path.join(run.assetsDir, name));
  }
  return { kind: "picture", ...outBox, asset: run.assetRef(name) };
}

function svgFill(fill: Fill): { defs: string; paint: string; opacity: number } {
  if (fill.kind === "solid") return { defs: "", paint: `#${fill.color}`, opacity: fill.alpha };
  if (fill.kind === "grad") {
    const a = (fill.angle * Math.PI) / 180;
    const x2 = 0.5 + Math.cos(a) / 2;
    const y2 = 0.5 + Math.sin(a) / 2;
    const stops = fill.stops.map((s) => `<stop offset="${s.pos}" stop-color="#${s.color}"/>`).join("");
    return { defs: `<linearGradient id="g" x1="${1 - x2}" y1="${1 - y2}" x2="${x2}" y2="${y2}">${stops}</linearGradient>`, paint: "url(#g)", opacity: 1 };
  }
  return { defs: "", paint: "none", opacity: 1 };
}

function shapeSvg(raw: Raw, W: number, H: number): { fillOnly: string; stroke: string } {
  let d = "";
  if (raw.geom.type === "path" && raw.geom.paths) {
    for (const p of raw.geom.paths) {
      const sx = W / p.w;
      const sy = H / p.h;
      // Koordinatalar ikkita-ikkita masshtablanadi: harflarni saqlab, sonlarni oʻzgartiramiz.
      d += p.d
        .map((cmd) => {
          const op = cmd[0]!;
          const nums = cmd.slice(1).trim().split(/\s+/).filter(Boolean).map(Number);
          if (op === "Z") return "Z";
          if (op === "A") return `A${nums[0]! * sx} ${nums[1]! * sy} 0 ${nums[3]} ${nums[4]} ${nums[5]! * sx} ${nums[6]! * sy}`;
          return op + nums.map((v, i) => (i % 2 === 0 ? v * sx : v * sy)).join(" ");
        })
        .join(" ");
    }
  } else if (raw.geom.type === "ellipse") {
    d = `M0 ${H / 2}A${W / 2} ${H / 2} 0 1 0 ${W} ${H / 2}A${W / 2} ${H / 2} 0 1 0 0 ${H / 2}Z`;
  } else d = `M0 0H${W}V${H}H0Z`;
  return {
    fillOnly: `<path d="${d}" fill="#000"/>`,
    stroke: raw.stroke ? `<path d="${d}" fill="none" stroke="#${raw.stroke.color}" stroke-width="${Math.max(1, raw.stroke.w * PPI * (SLIDE_W / (run.sldW / EMU)))}"/>` : "",
  };
}

// ---------- bitta shablon ----------


export const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "shablon";



interface SlideInfo {
  bg: { color: string; image?: DeckElement | null };
  raws: Raw[];
  deco: DeckElement[];
  /** Fon rasmi (deco ichida birinchi) */
  bgDeco?: DeckElement;
  /** Fon shu faylning oʻzida berilgan (maket uchun: masterdan meros emas) */
  ownBg?: boolean;
}

async function readSlide(zip: JSZip, slidePath: string, theme: Record<string, string>, no: number, masterBg: string): Promise<SlideInfo> {
  const xml = parseXml(await readEntry(zip, slidePath, LIMITS.maxXml, "string"));
  // Slayd, maket (slideLayout) va master uchun bir xil: rels fayli shu papkaning _rels ichida.
  const folder = path.posix.dirname(slidePath);
  const relPath = `${folder}/_rels/${path.posix.basename(slidePath)}.rels`;
  const rels: Rel = {};
  const relFile = zip.file(relPath);
  if (relFile) {
    for (const r of kids(parseXml(await readEntry(zip, relPath, LIMITS.maxXml, "string")), "Relationship")) {
      if (r.attrs.Target && r.attrs.TargetMode !== "External") rels[r.attrs.Id!] = path.posix.normalize(path.posix.join(folder, r.attrs.Target));
    }
  }
  const cSld = child(xml, "cSld")!;
  const bgPr = child(child(cSld, "bg"), "bgPr");
  let bgColor = masterBg;
  const bgFill = readFill(bgPr, theme);
  let bgImage: Raw | null = null;
  if (bgFill.kind === "solid") bgColor = bgFill.color;
  else if (bgFill.kind === "grad") bgColor = bgFill.stops[0]!.color;
  else if (bgFill.kind === "blip") {
    bgImage = { xf: { x: 0, y: 0, w: run.sldW / EMU, h: run.sldH / EMU, flipH: false, flipV: false, rot: 0 }, fill: bgFill, geom: { type: "rect" }, isPic: true };
  }
  const raws: Raw[] = [];
  walk(child(cSld, "spTree")!, { sx: 1, sy: 1, tx: 0, ty: 0 }, { theme }, raws);
  const ordered = bgImage ? [bgImage, ...raws] : raws;
  const deco: DeckElement[] = [];
  let bgDeco: DeckElement | undefined;
  let i = 0;
  for (const raw of ordered) {
    // Matnli quti: faqat fon/chizigʻi boʻlsa shakli olinadi.
    const shape = raw.text ? { ...raw, text: undefined } : raw;
    if (raw.text && raw.fill.kind === "none" && !raw.stroke) continue;
    try {
      tick();
      const el = await rasterize(shape, zip, rels, no, i++);
      if (el) deco.push(el);
      if (el && raw === bgImage) bgDeco = el;
    } catch (error) {
      if (error instanceof ImportError) throw error;
      // Bitta shaklni oʻqib boʻlmasa, qolganlari davom etadi.
      console.warn(`  ! slayd ${no}: shakl oʻtkazib yuborildi (${(error as Error).message})`);
    }
  }
  return { bg: { color: bgColor }, raws, deco, ...(bgDeco ? { bgDeco } : {}), ownBg: Boolean(bgPr) || Boolean(child(child(cSld, "bg"), "bgRef")) };
}

/** Maket: nomi yoki turi boʻyicha ("title" — titul, "content" — kontent). */
interface LayoutFile {
  path: string;
  name: string;
  type: string;
  showMaster: boolean;
}

async function listLayouts(zip: JSZip): Promise<LayoutFile[]> {
  const out: LayoutFile[] = [];
  const files = Object.keys(zip.files).filter((f) => /^ppt\/slideLayouts\/slideLayout\d+\.xml$/.test(f));
  files.sort((a, b) => Number(a.match(/(\d+)\.xml$/)![1]) - Number(b.match(/(\d+)\.xml$/)![1]));
  for (const f of files.slice(0, 60)) {
    tick();
    const xml = parseXml(await readEntry(zip, f, LIMITS.maxXml, "string"));
    out.push({ path: f, name: (child(xml, "cSld")?.attrs.name ?? "").trim().toLowerCase(), type: xml.attrs.type ?? "", showMaster: xml.attrs.showMasterSp !== "0" });
  }
  return out;
}

/** Titul va kontent maketlari: avval nomi ("title", "content"), keyin PowerPoint turi (title, obj). */
export function pickLayouts(layouts: LayoutFile[]): { cover: LayoutFile; content: LayoutFile } | null {
  const byName = (n: string) => layouts.find((l) => l.name === n);
  const cover = byName("title") ?? layouts.find((l) => l.type === "title");
  const content = byName("content") ?? layouts.find((l) => l.type === "obj") ?? layouts.find((l) => l.type === "tx");
  return cover && content && cover !== content ? { cover, content } : null;
}

/** Maketning master fayli (rels orqali; topilmasa 1-master). */
async function masterOf(zip: JSZip, layoutPath: string): Promise<string | null> {
  const relPath = `ppt/slideLayouts/_rels/${path.posix.basename(layoutPath)}.rels`;
  if (zip.file(relPath)) {
    const rel = kids(parseXml(await readEntry(zip, relPath, LIMITS.maxXml, "string")), "Relationship").find((r) => r.attrs.Type?.endsWith("/slideMaster"));
    if (rel?.attrs.Target) {
      const target = path.posix.normalize(path.posix.join("ppt/slideLayouts", rel.attrs.Target));
      if (zip.file(target)) return target;
    }
  }
  return zip.file("ppt/slideMasters/slideMaster1.xml") ? "ppt/slideMasters/slideMaster1.xml" : null;
}

/** Maket koʻrinishi: fon (maketniki yoki masterdan), master bezaklari (yashirilmagan boʻlsa) va maket bezaklari. */
function layoutLook(layout: SlideInfo, master: SlideInfo | null, showMaster: boolean): SlideInfo {
  const own = layout.ownBg || !master;
  const bgDeco = own ? layout.bgDeco : master!.bgDeco;
  const masterShapes = master && showMaster ? master.deco.filter((e) => e !== master.bgDeco) : [];
  const layoutShapes = layout.deco.filter((e) => e !== layout.bgDeco);
  return {
    bg: { color: own ? layout.bg.color : master!.bg.color },
    raws: [...layout.raws, ...(master && showMaster ? master.raws : [])],
    deco: [...(bgDeco ? [bgDeco] : []), ...masterShapes, ...layoutShapes],
    ...(bgDeco ? { bgDeco } : {}),
  };
}

/** Maketda dizayn bormi: fon rangi oq emas yoki bezak bor (Canva maketlari odatda boʻsh). */
const designed = (info: SlideInfo) => info.deco.length > 0 || info.bg.color !== "FFFFFF";


type Region = { x: number; y: number; r: number; b: number };

const overlapArea = (e: DeckElement, zone: Region) => {
  const w = Math.max(0, Math.min(e.x + e.w, zone.r) - Math.max(e.x, zone.x));
  const h = Math.max(0, Math.min(e.y + e.h, zone.b) - Math.max(e.y, zone.y));
  return w * h;
};

/** Rasmning oʻrtacha rangi va "bandligi" (rang tarqoqligi): bandlari ustiga yozuv oʻqilmaydi. */
async function imageLook(asset: string): Promise<{ color: string; busy: boolean }> {
  const st = await sharp(run.files.get(asset)!).removeAlpha().stats();
  const [r, g, b] = st.channels.map((c) => Math.round(c.mean));
  const spread = st.channels.reduce((s, c) => s + c.stdev, 0) / st.channels.length;
  return { color: [r, g, b].map((v) => v!.toString(16).padStart(2, "0")).join("").toUpperCase(), busy: spread > 22 };
}

/**
 * Fon bezaklarining yorqin ranglari (urgʻu ranglari avtomatik shulardan olinadi): rasmlarning toʻyingan piksellari
 * va rangli shakllar, egallagan maydoni boʻyicha. Bir-biriga yaqin ranglar birlashadi; 5 tagacha.
 */
export async function decoPalette(deco: DeckElement[], fileOf: (asset: string) => string | undefined): Promise<string[]> {
  const weight = new Map<string, number>();
  const addColor = (r: number, g: number, b: number, wt: number) => {
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (max < 60 || max > 250 || (max - min) / max < 0.35) return;
    const key = [r, g, b].map((v) => Math.min(255, Math.round(v / 32) * 32 + 16).toString(16).padStart(2, "0")).join("").toUpperCase();
    weight.set(key, (weight.get(key) ?? 0) + wt);
  };
  for (const e of deco) {
    if (e.kind === "picture" && e.asset) {
      const file = fileOf(e.asset);
      if (!file) continue;
      tick();
      const { data, info } = await sharp(file).resize(24, 24, { fit: "inside" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const px = (e.w * e.h) / (info.width * info.height);
      for (let i = 0; i < data.length; i += 4) if (data[i + 3]! > 200) addColor(data[i]!, data[i + 1]!, data[i + 2]!, px);
    } else if ("fill" in e && typeof e.fill === "string" && /^[0-9A-F]{6}$/i.test(e.fill)) {
      const [r, g, b] = [0, 2, 4].map((i) => parseInt(e.fill!.slice(i, i + 2), 16));
      addColor(r!, g!, b!, e.w * e.h);
    }
  }
  const out: string[] = [];
  for (const [c] of [...weight.entries()].sort((a, b) => b[1] - a[1])) {
    if (out.every((o) => dist(o, c) > 110)) out.push(c);
    if (out.length === 5) break;
  }
  return out;
}

/** Yozuv turadigan joyning haqiqiy foni: ustidagi yirik shakl yoki rasm rangi. */
async function effectiveBg(bg: string, deco: DeckElement[], region: Region): Promise<{ color: string; busy: boolean }> {
  let cur = bg;
  let busy = false;
  const area = (region.r - region.x) * (region.b - region.y);
  for (const e of deco) {
    if (overlapArea(e, region) / area < 0.6) continue;
    if (e.kind === "rect" && !((e.transparency ?? 0) > 50)) {
      cur = e.fill;
      busy = false;
    } else if (e.kind === "picture") {
      const look = await imageLook(e.asset);
      cur = look.color;
      busy = look.busy;
    }
  }
  return { color: cur, busy };
}

const overlap = (e: DeckElement, zone: Region) => {
  const w = Math.max(0, Math.min(e.x + e.w, zone.r) - Math.max(e.x, zone.x));
  const h = Math.max(0, Math.min(e.y + e.h, zone.b) - Math.max(e.y, zone.y));
  return (w * h) / Math.max(0.0001, e.w * e.h);
};
const ZONE = { x: 0.6, y: 1.95, r: 12.75, b: 6.95 };
const isBackground = (e: DeckElement) => (e.w * e.h) / (SLIDE_W * SLIDE_H) >= 0.7;

function pickColors(info: SlideInfo, k: number, bg: string) {
  const texts = info.raws.filter((r) => r.text).map((r) => r.text!);
  const biggest = [...texts].sort((a, b) => b.size - a.size)[0];
  let title = biggest?.color ?? "111111";
  const small = texts.filter((t) => t !== biggest);
  let text = small.sort((a, b) => b.text.length - a.text.length)[0]?.color ?? title;
  if (contrast(title, bg) < 3.5) title = lum(bg) > 0.4 ? "111111" : "FFFFFF";
  if (contrast(text, bg) < 4.5) text = lum(bg) > 0.4 ? "222222" : "F2F2F2";
  const solids = info.raws
    .filter((r) => r.fill.kind === "solid" && !r.text)
    .map((r) => (r.fill as Extract<Fill, { kind: "solid" }>).color)
    .filter((c) => dist(c, bg) > 60);
  const candidates = [...solids, ...texts.map((t) => t.color)].filter((c) => dist(c, bg) > 60 && dist(c, title) > 40);
  const byFreq = [...new Set(candidates)].sort((a, b) => sat(b) - sat(a) || candidates.filter((c) => c === b).length - candidates.filter((c) => c === a).length);
  let accent = byFreq[0] ?? (contrast(title, bg) >= 3.2 ? title : "444444");
  if (contrast(accent, bg) < 1.6) accent = title;
  const accent2 = byFreq.find((c) => dist(c, accent) > 80) ?? mix(accent, lum(bg) > 0.5 ? "FFFFFF" : "000000", 0.35);
  const surface = lum(bg) > 0.5 ? (lum(bg) > 0.92 ? mix(bg, "888888", 0.08) : "FFFFFF") : mix(bg, "FFFFFF", 0.1);
  const onAccent = lum(accent) > 0.45 ? "111111" : "FFFFFF";
  void k;
  return { bg, surface, title, text, accent, accent2, onAccent };
}

/** Sarlavha qutisini bezaklar bilan toʻqnashmaydigan eng keng boʻsh oraliqqa qisqartiradi. */
function freeHeading(box: PremiumRole["titleBox"], deco: DeckElement[]): PremiumRole["titleBox"] {
  const y0 = Math.min(Math.max(box.y, 0.3), 0.7);
  const y1 = Math.min(y0 + Math.max(box.h, 0.8), 1.7);
  const blocks = deco
    .filter((e) => !isBackground(e) && e.y < y1 && e.y + e.h > y0)
    .map((e) => [Math.max(0, e.x - 0.25), Math.min(SLIDE_W, e.x + e.w + 0.25)] as const)
    .sort((a, b) => a[0] - b[0]);
  let best: [number, number] = [0.5, SLIDE_W - 0.5];
  let cursor = 0.5;
  let widest = 0;
  const gaps: [number, number][] = [];
  for (const [l, r] of blocks) {
    if (l > cursor) gaps.push([cursor, l]);
    cursor = Math.max(cursor, r);
  }
  if (cursor < SLIDE_W - 0.5) gaps.push([cursor, SLIDE_W - 0.5]);
  for (const g of gaps) if (g[1] - g[0] > widest) [widest, best] = [g[1] - g[0], g];
  if (widest < 5) return box;
  const x = Math.max(box.x, best[0]);
  const r = Math.min(box.x + box.w, best[1]);
  return r - x >= 5 ? { ...box, x: Math.round(x * 100) / 100, w: Math.round((r - x) * 100) / 100 } : { ...box, x: Math.round(best[0] * 100) / 100, w: Math.round((best[1] - best[0]) * 100) / 100 };
}

function titleBox(info: SlideInfo, k: number, mode: "top" | "big"): PremiumRole["titleBox"] {
  const withText = info.raws.filter((r) => r.text);
  let pick = [...withText].sort((a, b) => b.text!.size - a.text!.size)[0];
  if (mode === "top") {
    const top = withText.filter((r) => r.xf.y * k < 2.4 && r.text!.text.length < 90).sort((a, b) => b.text!.size - a.text!.size)[0];
    pick = top ?? pick;
  }
  if (!pick) return { x: 0.75, y: 0.5, w: 10.4, h: 1.15, align: "left" };
  const r4 = (v: number) => Math.round(v * 100) / 100;
  const x = Math.max(0, pick.xf.x * k);
  const y = Math.max(0, pick.xf.y * k);
  return { x: r4(x), y: r4(y), w: r4(Math.min(SLIDE_W - x, pick.xf.w * k)), h: r4(Math.min(SLIDE_H - y, pick.xf.h * k)), align: pick.text!.align };
}

export interface ImportOptions {
  /** .pptx fayl mazmuni */
  pptx: Buffer;
  id: string;
  name: { uz: string; ru: string; en: string };
  /** Bezak rasmlari yoziladigan papka */
  assetsDir: string;
  /** Previewlar yoziladigan papka (preview-1..3.jpg) */
  previewDir: string;
  /** Rasm fayl nomi → theme dagi `asset` havolasi */
  assetRef: (file: string) => string;
  /** Preview fayl raqami (1..3) → URL */
  previewUrl: (n: number) => string;
  /** Fon olinadigan slaydlar (0 dan); berilmasa titul = 1-slayd, kontent = 2-slayd */
  roles?: Partial<Pick<PickedRoles, "cover" | "content">>;
}

/** Titul, kontent va yakun dizayni qaysi namuna slayddan olingani (0 dan). */
export interface PickedRoles {
  cover: number;
  content: number;
  closing: number;
  /** Fon qayerdan olindi: "title"/"content" maketlaridan yoki namuna slaydlardan */
  source?: "layouts" | "slides";
  /** source = layouts: titul va kontent maketlari nomi */
  layouts?: [string, string];
}

export interface ImportResult {
  theme: DeckTheme;
  picked: PickedRoles;
}

/** .pptx ni ochadi va xavfsizligini tekshiradi (ZIP, hajm, fayllar soni, nomlar). */
export async function openPptx(buf: Buffer): Promise<JSZip> {
  if (buf.length > LIMITS.maxBytes) throw new ImportError("file_too_large");
  if (buf.length < 4 || buf[0] !== 0x50 || buf[1] !== 0x4b) throw new ImportError("not_pptx", "ZIP emas");
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buf);
  } catch {
    throw new ImportError("not_pptx", "ZIP buzuq");
  }
  const entries = Object.values(zip.files);
  if (entries.length > LIMITS.maxFiles) throw new ImportError("zip_bomb", "fayllar soni juda koʻp");
  let total = 0;
  for (const entry of entries) {
    // Ochilgan hajm ZIP katalogidagi eʼlon qilingan oʻlcham boʻyicha tekshiriladi (ochmasdan).
    const size = (entry as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0;
    total += size;
    if (total > LIMITS.maxUnpacked) throw new ImportError("zip_bomb", "ochilgan hajm juda katta");
    if (/(^|\/)\.\.(\/|$)/.test(entry.name) || entry.name.startsWith("/") || entry.name.includes("\\")) throw new ImportError("not_pptx", "xavfli fayl nomi");
  }
  if (!zip.file("ppt/presentation.xml")) throw new ImportError("not_pptx", "ppt/presentation.xml yoʻq");
  return zip;
}

/** ZIP ichidagi faylni oʻqiydi: eʼlon qilingan va haqiqiy hajm chegaradan oshmasin. */
export async function readEntry(zip: JSZip, name: string, max: number, as: "string"): Promise<string>;
export async function readEntry(zip: JSZip, name: string, max: number, as: "nodebuffer"): Promise<Buffer>;
export async function readEntry(zip: JSZip, name: string, max: number, as: "string" | "nodebuffer"): Promise<string | Buffer> {
  const file = zip.file(name);
  if (!file) throw new ImportError("not_pptx", `${name} yoʻq`);
  const declared = (file as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0;
  if (declared > max) throw new ImportError("zip_bomb", `${name} juda katta`);
  const data = await file.async("nodebuffer");
  if (data.length > max) throw new ImportError("zip_bomb", `${name} juda katta`);
  return as === "string" ? data.toString("utf8") : data;
}

let chain: Promise<unknown> = Promise.resolve();

/** Navbat: bir vaqtda faqat bitta import; 5 daqiqa chegarasi. */
export function importTemplate(options: ImportOptions): Promise<ImportResult> {
  const task = chain.then(() => runImport(options));
  chain = task.catch(() => undefined);
  return task;
}

async function runImport(options: ImportOptions): Promise<ImportResult> {
  run = { sldW: 0, sldH: 0, assetsDir: options.assetsDir, assetRef: options.assetRef, used: new Map(), files: new Map(), deadline: Date.now() + LIMITS.timeoutMs };
  const zip = await openPptx(options.pptx);
  rmSync(options.assetsDir, { recursive: true, force: true });
  rmSync(options.previewDir, { recursive: true, force: true });
  mkdirSync(options.assetsDir, { recursive: true });
  mkdirSync(options.previewDir, { recursive: true });
  const { theme, picked } = await importCore(zip, options);
  for (const n of [0, 1, 2]) {
    tick();
    writeFileSync(path.join(options.previewDir, `preview-${n + 1}.jpg`), await preview(theme, n));
  }
  return { theme, picked };
}

async function importCore(zip: JSZip, options: ImportOptions): Promise<ImportResult> {
  const { id } = options;
  const pres = parseXml(await readEntry(zip, "ppt/presentation.xml", LIMITS.maxXml, "string"));
  const sz = child(pres, "sldSz");
  run.sldW = num(sz?.attrs.cx, 12192000);
  run.sldH = num(sz?.attrs.cy, 6858000);
  if (run.sldW < 1_000_000 || run.sldH < 1_000_000) throw new ImportError("not_pptx", "slayd oʻlchami notoʻgʻri");
  const k = SLIDE_W / (run.sldW / EMU);

  // Tema ranglari
  const theme: Record<string, string> = {};
  const themeFile = zip.file("ppt/theme/theme1.xml");
  if (themeFile) {
    const scheme = find(parseXml(await readEntry(zip, "ppt/theme/theme1.xml", LIMITS.maxXml, "string")), "clrScheme");
    for (const c of scheme?.children ?? []) {
      const v = c.children[0]?.attrs.val ?? c.children[0]?.attrs.lastClr;
      if (v && /^[0-9A-Fa-f]{6}$/.test(v)) theme[c.name] = hex(v);
    }
  }
  let masterBg = "FFFFFF";
  const master = zip.file("ppt/slideMasters/slideMaster1.xml");
  if (master) {
    const bg = readFill(child(child(child(parseXml(await readEntry(zip, "ppt/slideMasters/slideMaster1.xml", LIMITS.maxXml, "string")), "cSld"), "bg"), "bgPr"), theme);
    if (bg.kind === "solid") masterBg = bg.color;
  }

  // Slaydlar tartibi
  const presRels = parseXml(await readEntry(zip, "ppt/_rels/presentation.xml.rels", LIMITS.maxXml, "string"));
  const target = new Map(kids(presRels, "Relationship").map((r) => [r.attrs.Id!, r.attrs.Target!]));
  const order = kids(child(pres, "sldIdLst"), "sldId").map((s) => target.get(s.attrs["r:id"]!)).filter(Boolean) as string[];
  const slidePaths = order.map((t) => path.posix.normalize(path.posix.join("ppt", t)));
  if (slidePaths.length < 2) throw new ImportError("too_few_slides", "kamida 2 slayd kerak");
  if (slidePaths.length > 200) throw new ImportError("zip_bomb", "slaydlar juda koʻp");

  const infos: SlideInfo[] = [];
  for (const [i, sp] of slidePaths.entries()) {
    tick();
    infos.push(await readSlide(zip, sp, theme, i + 1, masterBg));
  }

  // Rollar: shablon faqat fon beradi. Avval "title" va "content" maketlari (slideLayout) olinadi;
  // maket boʻlmasa yoki boʻsh boʻlsa (Canva fayli) titul = 1-slayd, kontent = 2-slayd.
  // Admin fon slaydini qoʻlda tanlasa, shu slaydlar ishlatiladi. Rahmat slaydi titul fonida chiziladi.
  const manual = options.roles?.cover !== undefined || options.roles?.content !== undefined;
  let fromLayouts: { cover: SlideInfo; content: SlideInfo; names: [string, string] } | null = null;
  const layouts = manual ? null : pickLayouts(await listLayouts(zip));
  if (layouts) {
    const masters = new Map<string, SlideInfo>();
    const look = async (l: LayoutFile, no: number) => {
      const mp = await masterOf(zip, l.path);
      if (mp && !masters.has(mp)) masters.set(mp, await readSlide(zip, mp, theme, 900 + masters.size, "FFFFFF"));
      const master = mp ? masters.get(mp)! : null;
      return layoutLook(await readSlide(zip, l.path, theme, no, master?.bg.color ?? masterBg), master, l.showMaster);
    };
    const cover = await look(layouts.cover, 801);
    const content = await look(layouts.content, 802);
    if (designed(cover) || designed(content)) fromLayouts = { cover, content, names: [layouts.cover.name || layouts.cover.type, layouts.content.name || layouts.content.type] };
  }
  const chosen = (index: number | undefined, auto: SlideInfo) => (index !== undefined && infos[index] ? infos[index]! : auto);
  const coverInfo = fromLayouts?.cover ?? chosen(options.roles?.cover, infos[0]!);
  const contentInfo = fromLayouts?.content ?? chosen(options.roles?.content, infos[1]!);
  const closingInfo = coverInfo;
  const picked: PickedRoles = fromLayouts
    ? { cover: 0, content: 1, closing: 0, source: "layouts", layouts: fromLayouts.names }
    : { cover: infos.indexOf(coverInfo), content: infos.indexOf(contentInfo), closing: infos.indexOf(closingInfo), source: "slides" };

  const role = async (info: SlideInfo, mode: "top" | "big", clip: boolean): Promise<PremiumRole> => {
    const deco = info.deco.filter((e) => !clip || isBackground(e) || overlap(e, ZONE) < 0.2);
    let box = titleBox(info, k, mode);
    if (clip) box = freeHeading(box, deco);
    const region: Region = clip ? ZONE : { x: box.x, y: box.y, r: box.x + box.w, b: box.y + box.h + 1 };
    const eff = await effectiveBg(info.bg.color, deco, region);
    // Band rasm ustida oʻqiladigan panel (kontent slaydlari).
    let panel: PremiumRole["panel"];
    let textBg = eff.color;
    if (clip && eff.busy) {
      const light = lum(eff.color) > 0.35;
      panel = { color: light ? "FFFFFF" : mix(eff.color, "000000", 0.55), transparency: light ? 12 : 8 };
      textBg = panel.color;
    }
    const colors = pickColors(info, k, textBg);
    return { ...colors, bg: info.bg.color, ...(panel ? { panel } : {}), deco, titleBox: box };
  };
  const design: PremiumDesign = {
    cover: await role(coverInfo, "big", false),
    content: await role(contentInfo, "top", true),
    closing: await role(closingInfo, "big", false),
  };

  // Shriftlar
  const fontsOf = (info: SlideInfo) => info.raws.filter((r) => r.text?.font).map((r) => r.text!);
  const headOriginal = [...fontsOf(coverInfo)].sort((a, b) => b.size - a.size)[0]?.font ?? "";
  const headFont = mapFont(headOriginal, "head");
  const bodyCount = new Map<string, number>();
  for (const t of fontsOf(contentInfo).filter((t) => t.size < 40)) bodyCount.set(mapFont(t.font, "body"), (bodyCount.get(mapFont(t.font, "body")) ?? 0) + t.text.length);
  const bodyFont = [...bodyCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? headFont;

  const palette = await decoPalette([...design.content.deco, ...design.cover.deco], (asset) => run.files.get(asset));
  const result: DeckTheme = {
    id,
    name: options.name,
    bg: design.content.bg,
    surface: design.content.surface,
    title: design.content.title,
    text: design.content.text,
    accent: design.content.accent,
    accent2: design.content.accent2,
    onAccent: design.content.onAccent,
    headFont,
    bodyFont,
    decor: "premium",
    premium: design,
    ...(palette.length ? { palette } : {}),
    previews: [1, 2, 3].map((n) => options.previewUrl(n)),
  };
  const autoAccents = autoAccentsFor(result);
  if (autoAccents.length) result.autoAccents = autoAccents;
  return { theme: result, picked };
}

// ---------- preview ----------

/** Shablon tanlash rasmi: yangi maketdagi namuna slayd (titul, kartalar, taqqoslash). */
async function preview(theme: DeckTheme, slideIndex: number): Promise<Buffer> {
  const kind = PREVIEW_KINDS[slideIndex]!;
  const layout = renderTypedSlide({ kind, data: SAMPLE_DATA[kind] }, theme, slideIndex);
  const svg = layoutToSvg(layout, {
    scale: 96,
    asset: (asset) => {
      const file = run.files.get(asset);
      if (!file) return null;
      return `data:image/${asset.endsWith(".png") ? "png" : "jpeg"};base64,${readFileSync(file).toString("base64")}`;
    },
  });
  return sharp(Buffer.from(svg)).resize(640, 360).jpeg({ quality: 78 }).toBuffer();
}
