/** Rang yordamchilari (# siz hex). */
const rgb = (hex: string): [number, number, number] => {
  const h = /^[0-9a-f]{6}$/i.test(hex) ? hex : "888888";
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
};

const toHex = (c: number[]) =>
  c
    .map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();

/** a dan b ga t ulushda aralashma. */
export const mix = (a: string, b: string, t: number): string => {
  const x = rgb(a);
  const y = rgb(b);
  return toHex(x.map((v, i) => v + (y[i]! - v) * t));
};

/** Nisbiy yorqinlik (WCAG). */
export const luminance = (hex: string): number => {
  const [r, g, b] = rgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};

export const contrast = (a: string, b: string): number => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x! + 0.05) / (y! + 0.05);
};

/** Fon ustida oʻqiladigan matn rangi. */
export const readableOn = (bg: string, light = "FFFFFF", dark = "1A1A1A"): string => (contrast(light, bg) >= contrast(dark, bg) ? light : dark);

export const isHex = (v: unknown): v is string => typeof v === "string" && /^[0-9A-Fa-f]{6}$/.test(v);

/** Toʻyinganlik (0..1): kulrang ~0, yorqin rang ~1. */
export const saturation = (hex: string): number => {
  const c = rgb(hex).map((v) => v / 255);
  const max = Math.max(...c);
  const min = Math.min(...c);
  return max === 0 ? 0 : (max - min) / max;
};

/** Ikki rang orasidagi masofa (0..765). */
export const distance = (a: string, b: string): number => {
  const x = rgb(a);
  const y = rgb(b);
  return x.reduce((s, v, i) => s + Math.abs(v - y[i]!), 0);
};

/** Fon ustida koʻrinadigan qilib rangni (kerak boʻlsa) toʻqroq/ochroq qiladi: kontrast kamida `min`. */
export const visibleOn = (color: string, bg: string, min = 2.2): string => {
  const toward = luminance(bg) > 0.4 ? "000000" : "FFFFFF";
  let c = color;
  for (let t = 0.15; contrast(c, bg) < min && t <= 0.9; t += 0.15) c = mix(color, toward, t);
  return c;
};
