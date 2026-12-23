/** Ochiq sayt navigatsiyasi va ichki havolalar uchun yagona roʻyxat. */
export const NAV = [
  { href: "/taqdimot-tayyorlash", label: "Taqdimot" },
  { href: "/referat-yozish", label: "Referat" },
  { href: "/mustaqil-ish", label: "Mustaqil ish" },
  { href: "/shablonlar", label: "Shablonlar" },
  { href: "/narxlar", label: "Narxlar" },
  { href: "/blog", label: "Blog" },
] as const;

export const FOOTER_LINKS = [
  ...NAV,
  { href: "/savol-javob", label: "Savol-javob" },
] as const;

/** Sahifa nomlari (breadcrumb va ichki havolalar uchun). */
export const PAGE_NAMES: Record<string, string> = {
  "/": "Bosh sahifa",
  "/taqdimot-tayyorlash": "Taqdimot tayyorlash",
  "/referat-yozish": "Referat yozish",
  "/mustaqil-ish": "Mustaqil ish",
  "/shablonlar": "Shablonlar",
  "/narxlar": "Narxlar",
  "/savol-javob": "Savol-javob",
  "/blog": "Blog",
};
