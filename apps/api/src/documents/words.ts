/** Soʻzlar orasi boʻsh joy bilan ajratilmaydigan yozuvlar. */
const UNSPACED = new Set(["zh", "zh-Hant", "ja", "th", "lo", "km", "my"]);

/** Soʻz soni. Yolgʻiz tire yoki tinish belgisi soʻz hisoblanmaydi. */
export function countWords(text: string, language = "uz"): number {
  if (UNSPACED.has(language)) {
    return [...new Intl.Segmenter(language, { granularity: "word" }).segment(text)].filter((s) => s.isWordLike).length;
  }
  return text.split(/\s+/).filter((token) => /[\p{L}\p{N}]/u.test(token)).length;
}
