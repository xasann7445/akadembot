/**
 * Nostandart shriftlarni (Canva va boshqalar) Windows/PowerPoint da bor standart shriftlarga moslaydi.
 * Shablon matni foydalanuvchi kompyuterida oʻrnatilmagan shriftga tushib qolmasin.
 */

/** PowerPoint va Windows bilan keladigan xavfsiz shriftlar. */
export const SAFE_FONTS = [
  "Arial",
  "Arial Black",
  "Calibri",
  "Cambria",
  "Candara",
  "Century Gothic",
  "Comic Sans MS",
  "Consolas",
  "Courier New",
  "Georgia",
  "Impact",
  "Segoe UI",
  "Tahoma",
  "Times New Roman",
  "Trebuchet MS",
  "Verdana",
] as const;

const WEIGHTS = /\s*(extra\s*bold|semi\s*bold|extra\s*light|semi\s*condensed|condensed|bold|light|medium|regular|black|thin|heavy|italic|oblique)\b/gi;

/** Aniq moslik: kichik harfli oila nomi → standart shrift. */
const EXACT: Record<string, string> = {
  poppins: "Century Gothic",
  montserrat: "Century Gothic",
  raleway: "Century Gothic",
  "league spartan": "Century Gothic",
  "glacial indifference": "Century Gothic",
  nunito: "Calibri",
  "open sans": "Segoe UI",
  "open sauce": "Segoe UI",
  "public sans": "Segoe UI",
  "canva sans": "Segoe UI",
  roboto: "Segoe UI",
  inter: "Segoe UI",
  lato: "Calibri",
  "source sans pro": "Calibri",
  "tt rounds neue": "Trebuchet MS",
  nourd: "Trebuchet MS",
  "arial unicode ms": "Arial",
  "arial unicode": "Arial",
  playfair: "Georgia",
  "playfair display": "Georgia",
  prata: "Georgia",
  lora: "Georgia",
  merriweather: "Georgia",
  calistoga: "Georgia",
  "bobby jones soft": "Comic Sans MS",
  lazydog: "Comic Sans MS",
  "dreaming outloud sans": "Comic Sans MS",
  brusher: "Impact",
  trochut: "Georgia",
  "maiden orange": "Georgia",
  "agrandir grand": "Arial Black",
  "prachason neue mon": "Trebuchet MS",
  "tt drugs": "Trebuchet MS",
};

const SERIF = /serif|slab|garamond|didot|bodoni|baskerville|caslon|cormorant|libre|times|georgia|playfair|merri|lora|prata|cambria|palatino/i;
const SCRIPT = /script|hand|brush|marker|comic|cursive|calligra|chalk|sketch/i;
const MONO = /mono|code|courier|consolas|typewriter/i;
const DISPLAY = /black|heavy|display|poster|impact|ultra/i;

/**
 * Shablondagi shrift nomini standart shriftga aylantiradi. Allaqachon standart boʻlsa oʻzgarmaydi.
 * `role`: sarlavha ("head") uchun qalin/ifodali, matn ("body") uchun oʻqishga qulay variant.
 */
export function mapFont(original: string, role: "head" | "body"): string {
  const raw = original.trim();
  if (!raw) return "Calibri";
  const safe = SAFE_FONTS.find((f) => f.toLowerCase() === raw.toLowerCase());
  if (safe) return safe;
  const family = raw.replace(WEIGHTS, "").replace(/\s+/g, " ").trim().toLowerCase();
  const standard = SAFE_FONTS.find((f) => f.toLowerCase() === family);
  if (standard) return standard;
  const exact = EXACT[family] ?? EXACT[family.split(" ")[0] ?? ""];
  if (exact) return exact;
  if (MONO.test(raw)) return "Courier New";
  if (SCRIPT.test(raw)) return role === "head" ? "Comic Sans MS" : "Calibri";
  if (SERIF.test(raw)) return role === "head" ? "Georgia" : "Cambria";
  if (DISPLAY.test(raw) && role === "head") return "Arial Black";
  return role === "head" ? "Trebuchet MS" : "Calibri";
}
