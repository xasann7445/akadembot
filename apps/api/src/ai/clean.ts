/**
 * AI qaytargan band, sarlavha va abzaslarni tozalaydi: roʻyxat belgisi, tartib
 * raqami, gʻalati tire va boʻshliqlar. "1960-yillarda", "21-asr", "1.5 million",
 * "-5 °C" kabi matnning oʻziga tegishli raqamlar saqlanadi.
 */
const MARKERS: RegExp[] = [
  /^#{1,6}\s*/,
  // • ● ▪ va hokazo
  /^[•●○▪◦‣·∙►▶✓✔]+\s*/,
  // "* " roʻyxat belgisi
  /^\*(?!\*)\s*/,
  // Bir nechta tire yoki uzun tire: "—", "--"
  /^(?:[-–—]{2,}|[–—])\s*/,
  // Bitta defis faqat ortidan boʻshliq kelsa
  /^-\s+/,
  // "1." "2)" "(3)" "1 -" "1--"; "1.5" va "1960-yil" emas
  /^\(?\d{1,2}(?:\s*[.)](?!\d)|\s*(?:[-–—]{2,}|[–—])(?!\d)|\s+-(?=\s))\s*/,
  // "1- Kirish"
  /^\d{1,2}-(?=\s)\s*/,
];

const INVISIBLE = new RegExp(`[${String.fromCharCode(0xad, 0x200b, 0x2060, 0xfeff)}]`, "g");
const ODD_HYPHENS = new RegExp(`[${String.fromCharCode(0x2010, 0x2011, 0x2012, 0x2043, 0x2212)}]`, "g");

/** Koʻrinmas belgilar, boʻshliq va tire turlarini bir shaklga keltiradi. */
export const normalizeText = (text: string): string =>
  text
    .replace(INVISIBLE, "")
    .replace(ODD_HYPHENS, "-")
    .replace(/-{2,}|[—―]{2,}|―/g, "—")
    .replace(/\s+/g, " ")
    .trim();

export function cleanItem(text: string): string {
  let value = normalizeText(text.replace(/\*\*(.+?)\*\*/g, "$1").replace(/__(.+?)__/g, "$1"));
  for (let changed = true; changed; ) {
    changed = false;
    for (const marker of MARKERS) {
      const next = value.replace(marker, "");
      if (next !== value) {
        value = next;
        changed = true;
      }
    }
  }
  // Oxirida osilib qolgan vergul, nuqtali vergul va tire.
  return value.replace(/(?:\s*[,;]|\s+[-–—])+$/, "").trim();
}

export const cleanItems = (items: string[]): string[] => items.map(cleanItem).filter(Boolean);
