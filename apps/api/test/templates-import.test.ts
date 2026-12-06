import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import pptxModule from "pptxgenjs";
import sharp from "sharp";
import { afterAll, describe, expect, it } from "vitest";

type PptxClass = typeof pptxModule.default;
const PptxGenJS = ((pptxModule as unknown as { default?: PptxClass }).default ?? pptxModule) as unknown as PptxClass;
const sandbox = mkdtempSync(path.join(os.tmpdir(), "tpl-"));
afterAll(() => rmSync(sandbox, { recursive: true, force: true }));

/** Kichik sinov shabloni: fon rangi, rasmli bezak, rangli shakl va matnlar bilan 3 slayd. */
async function makeTemplate(file: string) {
  const png = await sharp({ create: { width: 60, height: 40, channels: 4, background: "#E4572E" } }).png().toBuffer();
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  const cover = pptx.addSlide();
  cover.background = { color: "102A43" };
  cover.addImage({ data: `image/png;base64,${png.toString("base64")}`, x: 0, y: 0, w: 3, h: 2 });
  cover.addText("Mavzu nomi", { x: 1, y: 2.5, w: 8, h: 1.5, fontSize: 44, bold: true, color: "FFFFFF", fontFace: "Poppins Bold", align: "center" });
  const content = pptx.addSlide();
  content.background = { color: "FFF8E7" };
  content.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.333, h: 0.3, fill: { color: "D1495B" } });
  content.addText("Sarlavha", { x: 0.7, y: 0.5, w: 10, h: 1, fontSize: 32, bold: true, color: "1B1B1B", fontFace: "Montserrat" });
  content.addText("Asosiy matn shu yerda turadi", { x: 0.7, y: 2.2, w: 8, h: 2, fontSize: 18, color: "333333", fontFace: "Montserrat" });
  const closing = pptx.addSlide();
  closing.background = { color: "102A43" };
  closing.addText("Rahmat", { x: 1, y: 2.5, w: 8, h: 1.5, fontSize: 44, bold: true, color: "FFFFFF" });
  writeFileSync(file, (await pptx.write({ outputType: "nodebuffer" })) as Buffer);
}

describe("npm run templates:import", () => {
  it("templates/premium/*.pptx ni shablonga aylantiradi: ranglar, shriftlar, bezak rasmlari, 3 ta preview", async () => {
    mkdirSync(path.join(sandbox, "in"), { recursive: true });
    await makeTemplate(path.join(sandbox, "in", "Sinov Shablon.pptx"));
    execFileSync("npx", ["tsx", "scripts/import-templates.ts"], { cwd: process.cwd(), env: { ...process.env, TEMPLATES_SANDBOX: sandbox }, stdio: "pipe", shell: process.platform === "win32" });

    const out = readFileSync(path.join(sandbox, "out", "themes.ts"), "utf8");
    const json = JSON.parse(out.slice(out.indexOf("= [") + 2, out.lastIndexOf("] as DeckTheme[]") + 1));
    expect(json).toHaveLength(1);
    const theme = json[0];
    expect(theme.id).toBe("sinov-shablon");
    expect(theme.decor).toBe("premium");
    expect(theme.premium.cover.bg).toBe("102A43");
    expect(theme.premium.content.bg).toBe("FFF8E7");
    expect(theme.premium.cover.title).toBe("FFFFFF");
    expect(theme.premium.content.title).toBe("1B1B1B");
    // Nostandart shriftlar (Poppins, Montserrat) standart shriftga moslanadi
    expect(theme.headFont).toBe("Century Gothic");
    expect(theme.bodyFont).toBe("Century Gothic");
    // Rasmli bezak assetga aylanadi, oddiy rangli shakl esa toʻgʻridan-toʻgʻri
    expect(theme.premium.cover.deco.some((e: { kind: string }) => e.kind === "picture")).toBe(true);
    expect(theme.premium.content.deco.some((e: { kind: string; fill?: string }) => e.kind === "rect" && e.fill === "D1495B")).toBe(true);
    expect(theme.premium.cover.titleBox.align).toBe("center");

    for (const el of theme.premium.cover.deco.filter((e: { kind: string }) => e.kind === "picture")) {
      expect(existsSync(path.join(sandbox, "out", "assets", el.asset))).toBe(true);
      expect(existsSync(path.join(sandbox, "out", "web", el.asset))).toBe(true);
    }
    expect(readdirSync(path.join(sandbox, "out", "web", "sinov-shablon")).filter((f) => f.startsWith("preview-")).sort()).toEqual(["preview-1.jpg", "preview-2.jpg", "preview-3.jpg"]);
    const meta = await sharp(path.join(sandbox, "out", "web", "sinov-shablon", "preview-1.jpg")).metadata();
    expect([meta.width, meta.height]).toEqual([640, 360]);
  }, 120_000);

  it("papka boʻsh boʻlsa tushunarli xato bilan toʻxtaydi", () => {
    const empty = mkdtempSync(path.join(os.tmpdir(), "tpl-empty-"));
    mkdirSync(path.join(empty, "in"));
    expect(() => execFileSync("npx", ["tsx", "scripts/import-templates.ts"], { cwd: process.cwd(), env: { ...process.env, TEMPLATES_SANDBOX: empty }, stdio: "pipe", shell: process.platform === "win32" })).toThrow();
    rmSync(empty, { recursive: true, force: true });
  }, 60_000);
});
