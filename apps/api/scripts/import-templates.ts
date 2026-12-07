/**
 * Premium shablon importi (git dagi shablonlar): templates/premium/*.pptx → pptxgenjs shablonlari.
 *
 *   npm run templates:import
 *
 * Asosiy logika `src/templates/import.ts` da (admin paneldagi yuklash ham shuni ishlatadi). Natija:
 *   packages/shared/src/premium-themes.generated.ts  – shablonlar (maketlar, ranglar)
 *   apps/api/assets/premium/<id>/*                   – bezak rasmlari (server .pptx yasaganda ishlatadi)
 *   apps/web/public/premium/<id>/*                   – xuddi shu rasmlar + preview-1..3.jpg (brauzer uchun)
 * Manba .pptx fayllar katta, shuning uchun git ga kirmaydi; tayyor natija kiradi.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { DeckTheme } from "@akadembot/shared";
import { NAMES, importTemplate, slug } from "../src/templates/import.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
// TEMPLATES_SANDBOX: sinov uchun. <dir>/in dan oʻqib, natijani <dir>/out ga yozadi (repo tegilmaydi).
const SANDBOX = process.env.TEMPLATES_SANDBOX;
const SOURCE = SANDBOX ? path.join(SANDBOX, "in") : path.join(ROOT, "templates", "premium");
const ASSETS = SANDBOX ? path.join(SANDBOX, "out", "assets") : path.join(ROOT, "apps", "api", "assets", "premium");
const WEB = SANDBOX ? path.join(SANDBOX, "out", "web") : path.join(ROOT, "apps", "web", "public", "premium");
const OUT_TS = SANDBOX ? path.join(SANDBOX, "out", "themes.ts") : path.join(ROOT, "packages", "shared", "src", "premium-themes.generated.ts");

async function main() {
  const files = existsSync(SOURCE) ? readdirSync(SOURCE).filter((f) => f.toLowerCase().endsWith(".pptx")).sort() : [];
  if (files.length === 0) {
    console.error(`templates/premium/ da .pptx yoʻq. Fayllarni shu papkaga qoʻying va qayta ishga tushiring.`);
    process.exit(1);
  }
  // Oldin import qilingan, lekin manbasi (.pptx) endi papkada yoʻq shablonlar saqlanib qoladi.
  const previous: DeckTheme[] = [];
  if (existsSync(OUT_TS)) {
    const old = readFileSync(OUT_TS, "utf8");
    const from = old.indexOf("= [");
    const to = old.lastIndexOf("] as DeckTheme[]");
    if (from > 0 && to > from) previous.push(...(JSON.parse(old.slice(from + 2, to + 1)) as DeckTheme[]));
  }
  const themes: DeckTheme[] = [];
  for (const file of files) {
    const base = path.basename(file, ".pptx");
    const id = slug(base);
    console.log(`• ${base}`);
    try {
      const names = NAMES[id] ?? [base, base, base];
      const { theme } = await importTemplate({
        pptx: readFileSync(path.join(SOURCE, file)),
        id,
        name: { uz: names[0], ru: names[1], en: names[2] },
        assetsDir: path.join(ASSETS, id),
        previewDir: path.join(WEB, id),
        assetRef: (f) => `${id}/${f}`,
        previewUrl: (n) => `/premium/${id}/preview-${n}.jpg`,
      });
      // Bezak rasmlari brauzer uchun ham nusxalanadi.
      for (const name of readdirSync(path.join(ASSETS, id))) copyFileSync(path.join(ASSETS, id, name), path.join(WEB, id, name));
      themes.push(theme);
      console.log(`  shrift: ${theme.headFont} / ${theme.bodyFont}`);
    } catch (error) {
      console.warn(`  ! ${file}: import xatosi: ${(error as Error).message}`);
    }
  }

  const fresh = new Set(themes.map((t) => t.id));
  for (const old of previous) {
    if (!fresh.has(old.id) && existsSync(path.join(ASSETS, old.id))) {
      console.log(`• ${old.id}: manba .pptx yoʻq, oldingi natija saqlandi`);
      themes.push(old);
    }
  }
  themes.sort((a, b) => a.id.localeCompare(b.id));
  // Hech qaysi shablonga tegishli boʻlmagan fayllar tozalanadi.
  const keep = new Set(themes.map((t) => t.id));
  if (existsSync(ASSETS)) for (const dir of readdirSync(ASSETS)) if (!keep.has(dir)) rmSync(path.join(ASSETS, dir), { recursive: true, force: true });
  if (existsSync(WEB)) for (const dir of readdirSync(WEB)) if (!keep.has(dir)) rmSync(path.join(WEB, dir), { recursive: true, force: true });

  mkdirSync(path.dirname(OUT_TS), { recursive: true });
  const body = `import type { DeckTheme } from "./templates.js";

// Bu fayl \`npm run templates:import\` bilan yaratiladi (templates/premium/*.pptx). Qoʻlda tahrir qilmang.
export const PREMIUM_THEME_DATA: DeckTheme[] = ${JSON.stringify(themes, null, 1)} as DeckTheme[];
`;
  writeFileSync(OUT_TS, body);
  console.log(`\nTayyor: ${themes.length} ta shablon. Endi: npm run build -w @akadembot/shared`);
}

void main();
