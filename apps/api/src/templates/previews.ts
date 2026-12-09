import { existsSync, readFileSync } from "node:fs";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { PREVIEW_KINDS, SAMPLE_DATA, layoutToSvg, renderTypedSlide, type DeckTheme } from "@akadembot/shared";

/** Tanlash oynasidagi katta namuna rasm (16:9) */
const SIZE = { width: 960, height: 540 };

/**
 * Shablonning namuna rasmlari: titul va 2 ta kontent slayd, shablonning haqiqiy foni, rangi, shrifti va
 * xavfsiz hududi bilan (admin saqlagan sozlamalar ham). Faqat shablon saqlanganda yasaladi va diskda keshlanadi:
 * foydalanuvchi soʻrovlarida qayta chizilmaydi (`/templates/:id/preview/preview-N.jpg` faylni oʻqiydi).
 * Yangi fayllar vaqtinchalik nomda yoziladi va oxirida almashtiriladi: oʻqiyotgan foydalanuvchi yarim fayl koʻrmaydi.
 */
export async function renderPreviews(theme: DeckTheme, assetsDir: string, previewDir: string): Promise<number> {
  await mkdir(previewDir, { recursive: true });
  const asset = (name: string) => {
    // "@<id>/<fayl>": faqat shablon papkasidagi fayl, yoʻl chiqib ketmaydi
    const file = name.split("/").pop() ?? "";
    if (!/^[\w-]+\.(png|jpg)$/.test(file)) return null;
    const full = path.join(assetsDir, file);
    return existsSync(full) ? `data:image/${file.endsWith(".png") ? "png" : "jpeg"};base64,${readFileSync(full).toString("base64")}` : null;
  };
  const made: string[] = [];
  for (const [i, kind] of PREVIEW_KINDS.entries()) {
    const layout = renderTypedSlide({ kind, data: SAMPLE_DATA[kind] }, theme, i);
    const svg = layoutToSvg(layout, { scale: 96, asset });
    const jpeg = await sharp(Buffer.from(svg)).resize(SIZE.width, SIZE.height).jpeg({ quality: 82 }).toBuffer();
    const tmp = path.join(previewDir, `.tmp-preview-${i + 1}.jpg`);
    await writeFile(tmp, jpeg);
    made.push(tmp);
  }
  for (const [i, tmp] of made.entries()) await rename(tmp, path.join(previewDir, `preview-${i + 1}.jpg`)).catch(() => rm(tmp, { force: true }));
  return made.length;
}
