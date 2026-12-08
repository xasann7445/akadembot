/**
 * Slayd turlarini AI siz tekshirish: har bir tur eng uzun (limitgacha) matn bilan chiziladi.
 *
 *   npm run slides:check -- [--out papka] [--theme slug,slug] [--pdf]
 *
 * Shablonlar bazadan (admin yuklagan, tayyor): --theme berilmasa hammasi; ular boʻlmasa neytral dizayn.
 *
 * 1) Har bir tur shablonning xavfsiz hududida eng uzun matn bilan joylashtiriladi (shablon limitlari — fitLimits
 *    bilan); eng kichik (MIN_SAFE) hududda qaysi tur qisqartirilishi yoki ishlatilmasligi chiqariladi.
 *    Ishlatiladigan turga minimal shriftda ham sigʻmagan matn roʻyxatga chiqadi (boʻlsa, chiqish kodi 1).
 * 2) Har bir shablon uchun ikki .pptx yoziladi: max-<id>.pptx (eng uzun matn) va sample-<id>.pptx (haqiqiy namuna).
 * 3) --pdf: LibreOffice bilan PDF (SOFFICE_PATH yoki docker image "akadembot-soffice").
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { FALLBACK_THEME, MIN_SAFE, SLIDE_KINDS, fitLimits, maxSlide, renderTypedSlide, sampleSlides, type DeckTheme, type TypedDeck, type TypedSlide } from "@akadembot/shared";
import { attachMath } from "../src/documents/math.js";
import { findSoffice } from "../src/documents/pdf.js";
import { buildPptx, setUploadedTemplatesRoot } from "../src/documents/pptx.js";
import { prisma } from "../src/db.js";
import { loadEnv } from "../src/env.js";
import { themeOf } from "../src/templates/themes.js";

const args = process.argv.slice(2);
const opt = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const out = path.resolve(opt("out") ?? "storage/slides-check");
mkdirSync(out, { recursive: true });
const env = loadEnv();
setUploadedTemplatesRoot(path.join(env.FILES_DIR, "templates"));
const slugs = opt("theme")?.split(",");
const rows = await prisma.template.findMany({ where: { status: "ready", ...(slugs ? { slug: { in: slugs } } : {}) }, orderBy: { position: "asc" } });
await prisma.$disconnect();
const found = rows.map(themeOf).filter((t): t is DeckTheme => Boolean(t));
const themes: DeckTheme[] = found.length ? found : [FALLBACK_THEME];

const kinds = SLIDE_KINDS.filter((k) => k !== "bullets");
const maxSlides: TypedSlide[] = kinds.map((k) => maxSlide(k));

let problems = 0;
const minArea = { x: (100 - MIN_SAFE.w) / 2, y: (100 - MIN_SAFE.h) / 2, w: MIN_SAFE.w, h: MIN_SAFE.h };
const small = (t: DeckTheme): DeckTheme => ({ ...t, design: { ...t.design, safe: minArea, coverSafe: minArea } });

for (const theme of themes) {
  for (const [label, t] of [
    ["standart", theme],
    ["kichik", small(theme)],
  ] as const) {
    const limits = fitLimits(t);
    if (limits.excluded.length || limits.tight.length) console.log(`  ${theme.id} [${label}] ishlatilmaydi: ${limits.excluded.join(", ") || "—"}; eng qisqa matnda ham sigʻmaydi: ${limits.tight.join(", ") || "—"}`);
    const used = kinds.filter((k) => !limits.excluded.includes(k) && !limits.tight.includes(k));
    const deck = attachMath({ version: 2, title: "max", theme: t.id, themeData: t, slides: used.map((k) => maxSlide(k, limits.scale[k] ?? 1)) });
    for (const [i, slide] of deck.slides.entries()) {
      const { warnings } = renderTypedSlide(slide, t, i, deck.math);
      for (const w of warnings) {
        problems++;
        console.log(`✗ ${theme.id} [${label}] ${slide.kind}: ${w}`);
      }
    }
  }
  const write = async (name: string, slides: TypedSlide[]) => {
    const deck: TypedDeck = attachMath({ version: 2, title: name, theme: theme.id, themeData: theme, slides });
    writeFileSync(path.join(out, `${name}.pptx`), await buildPptx(deck));
  };
  await write(`max-${theme.id}`, maxSlides);
  await write(`sample-${theme.id}`, sampleSlides());
  console.log(`✓ ${theme.id}: max-${theme.id}.pptx, sample-${theme.id}.pptx`);
}

if (args.includes("--pdf")) {
  const files = readdirSync(out).filter((f) => f.endsWith(".pptx"));
  const soffice = findSoffice(process.env.SOFFICE_PATH);
  if (soffice) execFileSync(soffice, ["--headless", "--convert-to", "pdf", "--outdir", out, ...files.map((f) => path.join(out, f))], { stdio: "inherit" });
  else execFileSync("docker", ["run", "--rm", "-v", `${out}:/work`, "akadembot-soffice", "soffice", "--headless", "--convert-to", "pdf", "--outdir", "/work", ...files.map((f) => `/work/${f}`)], { stdio: "inherit" });
  console.log(`PDF: ${out}`);
}

console.log(problems ? `\n${problems} ta matn sigʻmadi` : "\nHamma matn sigʻdi");
process.exit(problems ? 1 : 0);
