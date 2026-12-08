import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import pptxModule from "pptxgenjs";
import sharp from "sharp";
import { afterAll, describe, expect, it } from "vitest";
import { importTemplate } from "../src/templates/import.js";

type PptxClass = typeof pptxModule.default;
const PptxGenJS = ((pptxModule as unknown as { default?: PptxClass }).default ?? pptxModule) as unknown as PptxClass;
const sandbox = mkdtempSync(path.join(os.tmpdir(), "tpl-"));
afterAll(() => rmSync(sandbox, { recursive: true, force: true }));

/** Kichik sinov shabloni: fon rangi, rasmli bezak, rangli shakl va matnlar bilan 3 slayd. */
async function makeTemplate(): Promise<Buffer> {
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
  return (await pptx.write({ outputType: "nodebuffer" })) as Buffer;
}

describe("shablon importi (admin yuklashi ishlatadigan kutubxona)", () => {
  it(".pptx ni shablonga aylantiradi: ranglar, shriftlar, bezak rasmlari, 3 ta preview", async () => {
    const assetsDir = path.join(sandbox, "sinov", "assets");
    const previewDir = path.join(sandbox, "sinov", "previews");
    const { theme } = await importTemplate({
      pptx: await makeTemplate(),
      id: "sinov-shablon",
      name: { uz: "Sinov", ru: "Sinov", en: "Sinov" },
      assetsDir,
      previewDir,
      assetRef: (file) => `@sinov/${file}`,
      previewUrl: (n) => `/api/templates/sinov/preview/preview-${n}.jpg`,
    });
    const premium = theme.premium!;
    expect(theme.id).toBe("sinov-shablon");
    expect(theme.decor).toBe("premium");
    expect(premium.cover.bg).toBe("102A43");
    expect(premium.content.bg).toBe("FFF8E7");
    expect(premium.cover.title).toBe("FFFFFF");
    expect(premium.content.title).toBe("1B1B1B");
    // Nostandart shriftlar (Poppins, Montserrat) standart shriftga moslanadi
    expect(theme.headFont).toBe("Century Gothic");
    expect(theme.bodyFont).toBe("Century Gothic");
    // Rasmli bezak assetga aylanadi, oddiy rangli shakl esa toʻgʻridan-toʻgʻri
    expect(premium.cover.deco.some((e) => e.kind === "picture")).toBe(true);
    expect(premium.content.deco.some((e) => e.kind === "rect" && (e as { fill?: string }).fill === "D1495B")).toBe(true);
    expect(premium.cover.titleBox?.align).toBe("center");

    for (const el of premium.cover.deco.filter((e) => e.kind === "picture")) {
      const asset = (el as { asset: string }).asset;
      expect(asset).toMatch(/^@sinov\//);
      expect(existsSync(path.join(assetsDir, asset.slice("@sinov/".length)))).toBe(true);
    }
    expect(readdirSync(previewDir).filter((f) => f.startsWith("preview-")).sort()).toEqual(["preview-1.jpg", "preview-2.jpg", "preview-3.jpg"]);
    expect(theme.previews).toHaveLength(3);
    const meta = await sharp(path.join(previewDir, "preview-1.jpg")).metadata();
    expect([meta.width, meta.height]).toEqual([640, 360]);
  }, 120_000);
});
