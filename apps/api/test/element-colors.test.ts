import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import JSZip from "jszip";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { COLOR_KEY, COLOR_ROLES, FALLBACK_THEME, contrast, layoutToSvg, renderTypedSlide, sampleSlides, type DeckElement, type DeckTheme, type SlideKind, type TypedDeck } from "@akadembot/shared";
import { createProvider } from "../src/ai/index.js";
import { buildPptx } from "../src/documents/pptx.js";
import { processNextJob } from "../src/jobs/worker.js";
import { addTemplate, confirmDeck } from "./template-fixture.js";
import { client, db, download, resetDb, testEnv } from "./helpers.js";

const converted: Buffer[] = [];
vi.mock("../src/documents/pdf.js", () => ({
  findSoffice: (p?: string) => p ?? null,
  toPdf: async (_soffice: string, input: string) => {
    converted.push(readFileSync(input));
    return Buffer.from("%PDF-1.4 test");
  },
}));

const soffice = path.join(tmpdir(), "akadembot-soffice-colors");
writeFileSync(soffice, "");
const env = testEnv({ SOFFICE_PATH: soffice });
const deps = { db, env, ai: createProvider(env) };
beforeEach(() => {
  converted.length = 0;
  return resetDb();
});
afterAll(() => db.$disconnect());

const withColors = (colors: NonNullable<NonNullable<DeckTheme["design"]>["colors"]>): DeckTheme => ({ ...FALLBACK_THEME, design: { colors } });
const render = (kind: SlideKind, theme: DeckTheme) => renderTypedSlide(sampleSlides([kind])[0]!, theme, 1).elements;
const byRole = (els: DeckElement[], role: string, item?: number) => els.filter((e) => e.role === role && (item === undefined || e.item === item));
const colorOf = (e: DeckElement) => (e.kind === "text" || e.kind === "line" || e.kind === "math" ? e.color : e.kind === "chart" ? e.chart.colors[0] : e.kind === "image" || e.kind === "picture" ? "" : e.fill);

describe("element rollari", () => {
  it("rang tanlanadigan hamma rol slaydlarda bor va kalit formati toʻgʻri", () => {
    const seen = new Set<string>();
    for (const kind of ["title", "cards_3", "cards_4", "comparison_2", "process_steps", "table", "bar_chart", "pie_chart", "bullets", "timeline", "pros_cons", "summary"] as SlideKind[]) {
      for (const e of render(kind, FALLBACK_THEME)) if (e.role) seen.add(e.role === "tableHead" ? "table" : e.role);
      for (const e of render(kind, FALLBACK_THEME)) if (e.kind === "text" && e.bullet) seen.add("bullet");
    }
    for (const { role } of COLOR_ROLES) expect(seen, role).toContain(role);
    expect(COLOR_KEY.test("cardLine.2")).toBe(true);
    expect(COLOR_KEY.test("title")).toBe(true);
    expect(COLOR_KEY.test("bogus")).toBe(false);
    expect(COLOR_KEY.test("title.0")).toBe(false);
  });
  it("1, 2, 3-kartalar alohida raqamlanadi; SVG da data-role/data-item bor", () => {
    const els = render("cards_3", FALLBACK_THEME);
    expect(byRole(els, "cardLine").map((e) => e.item)).toEqual([1, 2, 3]);
    const svg = layoutToSvg({ background: "FFFFFF", elements: els });
    expect(svg).toContain('data-role="cardLine" data-item="2"');
    expect(svg).toContain('data-role="title"');
  });
});

describe("admin bergan ranglar", () => {
  it("rol rangi shu turdagi hamma elementga, 'rol.N' faqat N-kartaga; qolganlari oʻzgarmaydi", () => {
    const base = render("cards_3", FALLBACK_THEME);
    const els = render("cards_3", withColors({ content: { title: "AA0000", "cardLine.2": "00AA00", subhead: "0000AA" } }));
    expect(byRole(els, "title").map(colorOf)).toEqual(byRole(els, "title").map(() => "AA0000"));
    expect(byRole(els, "cardLine", 2).map(colorOf)).toEqual(["00AA00"]);
    expect(byRole(els, "cardLine", 1).map(colorOf)).toEqual(byRole(base, "cardLine", 1).map(colorOf));
    expect(byRole(els, "subhead").every((e) => colorOf(e) === "0000AA")).toBe(true);
    // Rolsiz elementlar (bezak, sahifa raqami) tegilmaydi
    expect(els.filter((e) => !e.role).map(colorOf)).toEqual(base.filter((e) => !e.role).map(colorOf));
  });
  it("titul va kontent ranglari alohida", () => {
    const theme = withColors({ cover: { title: "AA0000" }, content: { title: "00AA00" } });
    expect(byRole(render("title", theme), "title").map(colorOf)).toEqual(["AA0000"]);
    expect(byRole(render("thanks", theme), "title").every((e) => colorOf(e) === "AA0000")).toBe(true);
    expect(byRole(render("cards_3", theme), "title").map(colorOf)).toEqual(["00AA00"]);
  });
  it("doira rangi oʻzgarsa raqam oʻqiladigan rangga oʻtadi; bullet, jadval va diagramma ranglari", () => {
    const theme = withColors({ content: { badge: "FFEE00", bullet: "CC00CC", table: "123456", "chart.1": "ABCDEF" } });
    const num = render("process_steps", theme);
    expect(byRole(num, "badge").every((e) => colorOf(e) === "FFEE00")).toBe(true);
    expect(byRole(num, "badgeText").every((e) => contrast(colorOf(e)!, "FFEE00") >= 4.5)).toBe(true);
    const bullets = render("bullets", theme).filter((e): e is Extract<DeckElement, { kind: "text" }> => e.kind === "text" && Boolean(e.bullet));
    expect(bullets.length).toBeGreaterThan(0);
    expect(bullets.every((e) => e.bulletColor === "CC00CC")).toBe(true);
    expect(layoutToSvg({ background: "FFFFFF", elements: bullets })).toContain('fill="#CC00CC"');
    expect(byRole(render("table", theme), "table").map(colorOf)).toEqual(["123456"]);
    const chart = render("bar_chart", theme).find((e) => e.kind === "chart");
    expect(chart?.kind === "chart" && chart.chart.colors[0]).toBe("ABCDEF");
  });
  it(".pptx: rangli bullet haqiqiy bullet (buClr + •) boʻlib yoziladi", async () => {
    const theme = withColors({ content: { bullet: "CC00CC" } });
    const deck: TypedDeck = { version: 2, title: "t", theme: theme.id, themeData: theme, slides: sampleSlides(["bullets"]) };
    const zip = await JSZip.loadAsync(await buildPptx(deck));
    const xml = await zip.file("ppt/slides/slide1.xml")!.async("string");
    expect(xml).toContain('<a:buClr><a:srgbClr val="CC00CC"/></a:buClr><a:buSzPct val="100000"/><a:buChar char="&#x2022;"/>');
    expect(xml).not.toContain("&#xE000;");
  });
});

describe("admin rangni saqlaydi", () => {
  it("botda yasalgan .pptx (va undan PDF) shu ranglarda; notoʻgʻri kalit va rang rad etiladi", async () => {
    const admin = await client(env);
    const row = await addTemplate(env);
    expect((await admin.put(`/api/admin/templates/${row.id}/design`).send({ colors: { content: { bogus: "FF0000" } } }).expect(400)).body.error).toBe("invalid_input");
    expect((await admin.put(`/api/admin/templates/${row.id}/design`).send({ colors: { content: { title: "red" } } }).expect(400)).body.error).toBe("invalid_input");
    const colors = { cover: { title: "a1b2c3" }, content: { title: "#C0FFEE", "subhead.1": "BADA55" } };
    const saved = (await admin.put(`/api/admin/templates/${row.id}/design`).send({ colors }).expect(200)).body;
    expect(saved.design.colors).toEqual({ cover: { title: "A1B2C3" }, content: { title: "C0FFEE", "subhead.1": "BADA55" } });

    const job = (await admin.post("/api/jobs").send({ service: "presentation", answers: { language: "uz", topic: "Suv resurslari", refine: "no", subject: "Ekologiya", teacher: "N. Rahimova", planMode: "ai", chapters: 4, density: "short", template: "test-shablon", slides: 10 }, requestKey: "colors-key-001" }).expect(201)).body;
    await processNextJob(deps);
    await confirmDeck(admin, job.id, "test-shablon");
    const done = (await admin.get(`/api/jobs/${job.id}`).expect(200)).body;
    expect(done.status).toBe("done");
    const pptx = await download(admin.get(`/api/files/${done.files[0].id}`));
    const zip = await JSZip.loadAsync(pptx);
    const kinds = (done.result.slides as { kind: string }[]).map((s) => s.kind);
    const cover = await zip.file(`ppt/slides/slide${kinds.indexOf("title") + 1}.xml`)!.async("string");
    expect(cover).toContain('val="A1B2C3"');
    expect(cover).not.toContain('val="C0FFEE"');
    const contentIdx = kinds.findIndex((k) => k !== "title" && k !== "thanks");
    const content = await zip.file(`ppt/slides/slide${contentIdx + 1}.xml`)!.async("string");
    expect(content).toContain('val="C0FFEE"');
    expect(content).not.toContain('val="A1B2C3"');

    await admin.post(`/api/jobs/${job.id}/pdf`).expect(200);
    expect(converted[0]!.equals(pptx)).toBe(true);

    // Hammasini standartga qaytarish
    const reset = (await admin.put(`/api/admin/templates/${row.id}/design`).send({ colors: null }).expect(200)).body;
    expect(reset.design.colors).toBeUndefined();
  });
});
