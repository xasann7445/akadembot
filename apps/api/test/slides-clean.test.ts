import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import {
  FALLBACK_THEME,
  FONT_NAMES,
  SAMPLE_DATA,
  SLIDE_KINDS,
  deckFont,
  fontsFor,
  paletteFor,
  panelFor,
  renderTypedSlide,
  sampleSlides,
  type DeckElement,
  type DeckTheme,
  type TypedDeck,
} from "@akadembot/shared";
import { attachMath } from "../src/documents/math.js";
import { buildPptx } from "../src/documents/pptx.js";

/** Rang-barang fonli import qilingan shablon (panel bilan) */
const busy: DeckTheme = {
  ...FALLBACK_THEME,
  id: "busy",
  bg: "EEF9F9",
  accent: "0F1015",
  accent2: "636467",
  headFont: "Century Gothic",
  bodyFont: "Comic Sans MS",
  palette: ["B0D070", "70B0B0", "507090"],
  premium: {
    cover: { bg: "EEF9F9", surface: "FFFFFF", title: "111111", text: "333333", accent: "0F1015", accent2: "636467", onAccent: "FFFFFF", deco: [] },
    content: { bg: "EEF9F9", surface: "FFFFFF", title: "111111", text: "333333", accent: "0F1015", accent2: "636467", onAccent: "FFFFFF", deco: [], panel: { color: "FFFFFF", transparency: 10 } },
  },
} as unknown as DeckTheme;

const render = (theme: DeckTheme, kind: (typeof SLIDE_KINDS)[number], index = 2) => renderTypedSlide({ kind, data: SAMPLE_DATA[kind] }, theme, index);
const texts = (els: DeckElement[]) => els.filter((e): e is Extract<DeckElement, { kind: "text" }> => e.kind === "text");

describe("toza uslub", () => {
  it("kontent ortida panel va kartalarda kulrang toʻldirish yoʻq; panel faqat admin yoqsa", () => {
    for (const kind of ["cards_3", "comparison_2", "plan", "cards_4"] as const) {
      const { elements } = render(busy, kind);
      const filled = elements.filter((e) => e.kind === "rect" && "fill" in e && (e.fill === "FFFFFF" || e.fill === FALLBACK_THEME.surface) && (e.transparency ?? 0) < 100);
      expect(filled, kind).toEqual([]);
    }
    expect(panelFor(busy)).toBeUndefined();
    const withPanel = { ...busy, design: { panel: true } };
    expect(panelFor(withPanel)).toEqual({ color: "FFFFFF", transparency: 10 });
    expect(render(withPanel, "cards_3").elements.some((e) => e.kind === "rect" && "fill" in e && e.fill === "FFFFFF" && e.w > 10)).toBe(true);
  });

  it("urgʻu ranglari: fondan avtomatik 2–3 ta (rangli), admin bergani ustun; kartalar navbat bilan", () => {
    const auto = paletteFor(busy, false);
    expect(auto.accents.length).toBeGreaterThanOrEqual(2);
    expect(auto.accents.length).toBeLessThanOrEqual(3);
    // Kulrang/qora shablon ranglaridan oldin rangli bezak ranglari olinadi.
    expect(auto.accents[0]).not.toBe("0F1015");
    const set = paletteFor({ ...busy, design: { accent: "C0392B", accent2: "2E86C1", accent3: "8E44AD" } }, false);
    expect(set.accents).toEqual(["C0392B", "2E86C1", "8E44AD"]);
    const { elements } = render({ ...busy, design: { accent: "C0392B", accent2: "2E86C1", accent3: "8E44AD" } }, "cards_3");
    const badges = elements.filter((e) => e.kind === "ellipse").map((e) => ("fill" in e ? e.fill : ""));
    expect(badges).toEqual(["C0392B", "2E86C1", "8E44AD"]);
  });

  it("ustunlar orasida vertikal chiziq, sarlavha ostida bezak chizigʻi", () => {
    const { elements } = render(FALLBACK_THEME, "comparison_2");
    const lines = elements.filter((e) => e.kind === "line");
    expect(lines.some((l) => Math.abs(l.w) < 0.01 && l.h > 1)).toBe(true);
    expect(lines.some((l) => Math.abs(l.h) < 0.01 && l.w > 5)).toBe(true);
  });

  it("kam matnda shrift kattalashadi va blok vertikal markazga suriladi", () => {
    const short = renderTypedSlide({ kind: "bullets", data: { title: "Qisqa", bullets: ["Bir", "Ikki"] } }, FALLBACK_THEME, 2);
    const list = texts(short.elements).find((t) => t.lines.includes("Bir"))!;
    expect(list.size).toBeGreaterThan(24);
    const cards = render(FALLBACK_THEME, "cards_3");
    const heading = texts(cards.elements)[0]!;
    const body = cards.elements.slice(3).filter((e) => e.kind !== "text" || !/^\d+$/.test(e.lines[0] ?? ""));
    const top = Math.min(...body.map((e) => e.y));
    expect(top - (heading.y + heading.h)).toBeGreaterThan(0.3);
  });

  it("titul va «Rahmat» matni xavfsiz hudud ichida, gorizontal markazda", () => {
    const area = { x: 20, y: 15, w: 60, h: 70 };
    const theme = { ...busy, design: { coverSafe: area } };
    for (const kind of ["title", "thanks"] as const) {
      const { elements } = render(theme, kind, 0);
      const box = { x: (13.333 * area.x) / 100, y: (7.5 * area.y) / 100, w: (13.333 * area.w) / 100, h: (7.5 * area.h) / 100 };
      for (const t of texts(elements)) {
        expect(t.x, kind).toBeGreaterThanOrEqual(box.x - 0.01);
        expect(t.x + t.w, kind).toBeLessThanOrEqual(box.x + box.w + 0.01);
        expect(t.y + t.h, kind).toBeLessThanOrEqual(box.y + box.h + 0.01);
        expect(t.align, kind).toBe("center");
      }
    }
  });

  it("shriftlar: faqat Windows/Office dagi, oʻzbek va kirill harflari bor roʻyxatdan; qoʻlyozma ham bor", () => {
    expect(FONT_NAMES).toContain("Ink Free");
    expect(deckFont("Century Gothic")).toBe("Calibri");
    expect(deckFont("Comic Sans MS")).toBe("Ink Free");
    expect(deckFont("Georgia")).toBe("Cambria");
    expect(fontsFor(busy)).toEqual({ head: "Calibri", body: "Ink Free" });
    expect(fontsFor({ ...busy, design: { headFont: "Ink Free", bodyFont: "Arial" } })).toEqual({ head: "Ink Free", body: "Arial" });
    for (const kind of SLIDE_KINDS) for (const t of texts(render(busy, kind).elements)) expect([...FONT_NAMES, "Consolas"]).toContain(t.font);
  });

  it(".pptx: tanlangan shrift yoziladi, oʻzbek (oʻ, gʻ) va kirill harflari saqlanadi", async () => {
    const theme = { ...FALLBACK_THEME, design: { headFont: "Ink Free", bodyFont: "Segoe UI" } };
    const slides = [...sampleSlides(["cards_3"]), { kind: "bullets" as const, data: { title: "Oʻzbekiston — Ўзбекистон", bullets: ["Gʻalaba, oʻquvchi, taʼlim", "Қўшиқ, ғалаба, ҳаёт"] } }];
    const deck: TypedDeck = attachMath({ version: 2, title: "t", theme: theme.id, themeData: theme, slides });
    const zip = await JSZip.loadAsync(await buildPptx(deck));
    const xml = (await Promise.all(Object.keys(zip.files).filter((f) => /ppt\/slides\/slide\d+\.xml$/.test(f)).map((f) => zip.file(f)!.async("string")))).join("");
    expect(xml).toContain('typeface="Ink Free"');
    expect(xml).toContain('typeface="Segoe UI"');
    expect(xml).toContain("Gʻalaba, oʻquvchi, taʼlim");
    expect(xml).toContain("Қўшиқ, ғалаба, ҳаёт");
  });
});
