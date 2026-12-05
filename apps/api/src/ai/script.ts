/** Mock matnlarni kirill yoki yangi alifboga oʻgiradi (haqiqiy provayderlar oʻzi yozadi). */
const CYRILLIC: [string, string][] = [
  ["sh", "ш"], ["ch", "ч"], ["oʻ", "ў"], ["gʻ", "ғ"], ["yo", "ё"], ["yu", "ю"], ["ya", "я"], ["ye", "е"],
  ["a", "а"], ["b", "б"], ["d", "д"], ["e", "е"], ["f", "ф"], ["g", "г"], ["h", "ҳ"], ["i", "и"], ["j", "ж"],
  ["k", "к"], ["l", "л"], ["m", "м"], ["n", "н"], ["o", "о"], ["p", "п"], ["q", "қ"], ["r", "р"], ["s", "с"],
  ["t", "т"], ["u", "у"], ["v", "в"], ["x", "х"], ["y", "й"], ["z", "з"], ["c", "с"], ["ʼ", "ъ"],
];
const NEW_LATIN: [string, string][] = [["sh", "ş"], ["ch", "ç"], ["oʻ", "ō"], ["gʻ", "ḡ"]];

const matchCase = (source: string, target: string) =>
  source[0] !== source[0]!.toLowerCase() ? target[0]!.toUpperCase() + target.slice(1) : target;

function replaceAll(text: string, table: [string, string][]): string {
  const pattern = new RegExp(table.map(([from]) => from).join("|"), "gi");
  const map = new Map(table);
  return text.replace(pattern, (found) => matchCase(found, map.get(found.toLowerCase())!));
}

export function toScript(text: string, language: string): string {
  if (language === "uz-new") return replaceAll(text, NEW_LATIN);
  if (language === "uz-cyrl") {
    // Soʻz boshidagi "e" kirillda "э".
    const withE = text.replace(/(^|[^\p{L}ʻʼ])([eE])/gu, (_, before: string, e: string) => before + (e === "E" ? "Э" : "э"));
    return replaceAll(withE, CYRILLIC);
  }
  return text;
}
