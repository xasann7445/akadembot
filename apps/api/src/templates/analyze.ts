import path from "node:path";
import type JSZip from "jszip";
import type { SlideType } from "@akadembot/shared";
import { ImportError, LIMITS, child, kids, parseXml, readEntry, type Node } from "./import.js";

/**
 * Yuklangan .pptx tahlili: har bir namuna slayddagi matn qutilari, {{...}} belgilar (placeholder)
 * va slayd turi haqidagi taxmin. Faqat matn va oʻlchamlar oʻqiladi (rasmlar tegilmaydi).
 */
export interface ShapeInfo {
  text: string;
  /** Duym (13.333 kenglikka keltirilgan); shablondan meros boʻlsa null */
  w: number | null;
  h: number | null;
  /** Birinchi matn boʻlagining shrifti (pt) */
  size: number;
}

export interface SlideAnalysis {
  index: number;
  shapes: ShapeInfo[];
  /** {{title}}, {{bullets}} … (kichik harfda, takrorsiz) */
  markers: string[];
  hasTable: boolean;
  /** Qisqa matn: admin slaydni taniy olishi uchun */
  summary: string;
  guess: SlideType | null;
}

export interface Analysis {
  slides: SlideAnalysis[];
  /** Tur → namuna slayd (taxmin) */
  guesses: Partial<Record<SlideType, number>>;
  /** Dizayn olingan namuna slaydlar (import natijasi) */
  picked?: { cover: number; content: number; closing: number };
}

const MARKER = /\{\{\s*([\w.-]+)\s*\}\}/g;
const EMU = 914400;

const CONCLUSION_WORDS = /xulosa|вывод|заключени|итог|conclusion|summary|results/i;
const THANKS_WORDS = /rahmat|raxmat|спасибо|благодар|thank|e[’ʼ']tibor/i;

/** Paragraf matni: oraliq boʻlaklar (run) va maydonlar birlashtiriladi, shuning uchun "{{" + "title" + "}}" ham topiladi. */
function paragraphText(p: Node): string {
  let out = "";
  for (const n of p.children) {
    if (n.name === "r" || n.name === "fld") out += child(n, "t")?.text ?? "";
    else if (n.name === "br") out += " ";
  }
  return out.replace(/\s+/g, " ").trim();
}

function collect(tree: Node, scale: number, out: ShapeInfo[], flags: { table: boolean }) {
  for (const n of tree.children) {
    if (n.name === "grpSp") collect(n, scale, out, flags);
    else if (n.name === "graphicFrame") {
      if (findDeep(n, "tbl")) flags.table = true;
    } else if (n.name === "sp") {
      const txBody = child(n, "txBody");
      if (!txBody) continue;
      const text = kids(txBody, "p").map(paragraphText).filter(Boolean).join("\n");
      if (!text) continue;
      const xfrm = child(child(n, "spPr"), "xfrm");
      const ext = child(xfrm, "ext");
      const cx = Number(ext?.attrs.cx);
      const cy = Number(ext?.attrs.cy);
      const run = kids(txBody, "p")
        .flatMap((p) => kids(p, "r"))
        .find((r) => child(r, "t")?.text.trim());
      const sz = Number(child(run, "rPr")?.attrs.sz);
      out.push({
        text,
        w: cx > 0 ? round((cx / EMU) * scale) : null,
        h: cy > 0 ? round((cy / EMU) * scale) : null,
        size: sz > 0 ? sz / 100 : 18,
      });
    }
  }
}

function findDeep(n: Node, name: string): Node | undefined {
  for (const c of n.children) {
    if (c.name === name) return c;
    const deep = findDeep(c, name);
    if (deep) return deep;
  }
  return undefined;
}

const round = (n: number) => Math.round(n * 100) / 100;

/** Belgilar va matndan slayd turini taxmin qiladi (aniq belgi boʻlmasa joylashuv va soʻzlardan). */
function guessType(slide: Omit<SlideAnalysis, "guess">, count: number): SlideType | null {
  const m = new Set(slide.markers);
  const has = (...names: string[]) => names.some((x) => m.has(x));
  const text = slide.shapes.map((s) => s.text).join(" ");
  const last = slide.index === count - 1 && count > 2;
  if (has("quote", "author")) return "quote";
  if (has("left", "right")) return "two_column";
  if (slide.hasTable || slide.markers.some((x) => /^(head|heads|col|cols|cell|cells|row|rows|table)/.test(x))) return "table";
  if (has("bullets", "items", "list")) return CONCLUSION_WORDS.test(text.replace(MARKER, "")) ? "conclusion" : "content";
  if (m.size > 0) return slide.index === 0 ? "title" : last || THANKS_WORDS.test(text) ? "thanks" : "title";
  // Belgisiz: odatiy tartib va soʻzlardan.
  if (slide.index === 0) return "title";
  if (last || THANKS_WORDS.test(text)) return "thanks";
  if (CONCLUSION_WORDS.test(text)) return "conclusion";
  const columns = slide.shapes.filter((s) => s.w !== null && s.w > 3 && s.w < 7 && s.size <= 28);
  if (columns.length >= 2) return "two_column";
  if (/^["“«„]/.test(slide.shapes[0]?.text ?? "")) return "quote";
  return null;
}

export async function analyzePptx(zip: JSZip): Promise<Analysis> {
  const pres = parseXml(await readEntry(zip, "ppt/presentation.xml", LIMITS.maxXml, "string"));
  const cx = Number(child(pres, "sldSz")?.attrs.cx) || 12192000;
  const scale = 13.333 / (cx / EMU);
  const rels = parseXml(await readEntry(zip, "ppt/_rels/presentation.xml.rels", LIMITS.maxXml, "string"));
  const target = new Map(kids(rels, "Relationship").map((r) => [r.attrs.Id!, r.attrs.Target!]));
  const order = kids(child(pres, "sldIdLst"), "sldId")
    .map((s) => target.get(s.attrs["r:id"]!))
    .filter(Boolean) as string[];
  if (order.length > 200) throw new ImportError("zip_bomb", "slaydlar juda koʻp");

  const slides: SlideAnalysis[] = [];
  for (const [index, t] of order.entries()) {
    const file = path.posix.normalize(path.posix.join("ppt", t));
    const xml = parseXml(await readEntry(zip, file, LIMITS.maxXml, "string"));
    const shapes: ShapeInfo[] = [];
    const flags = { table: false };
    const tree = child(child(xml, "cSld"), "spTree");
    if (tree) collect(tree, scale, shapes, flags);
    const markers = [...new Set([...shapes.map((s) => s.text).join("\n").matchAll(MARKER)].map((x) => x[1]!.toLowerCase()))];
    const summary = shapes
      .map((s) => s.text.replace(/\s+/g, " "))
      .join(" · ")
      .slice(0, 140);
    const base = { index, shapes: shapes.slice(0, 40), markers, hasTable: flags.table, summary };
    slides.push({ ...base, guess: guessType(base, order.length) });
  }

  const guesses: Analysis["guesses"] = {};
  for (const s of slides) if (s.guess && guesses[s.guess] === undefined) guesses[s.guess] = s.index;
  return { slides, guesses };
}
