/**
 * Bank SMS tahlili: faqat KIRIM (pul tushgan) xabarlardan summa olinadi.
 * Haqiqiy SMS namunalari yoʻq, shuning uchun keng yoziladi: uz/ru/lotin-kirill, boʻshliq/vergul/nuqta bilan summa.
 */

export type ParsedSms =
  | { kind: "income"; amount: number; /** karta oxirgi 4 raqami (CardXabar) */ last4?: string; /** xabar vaqti (CardXabar, Toshkent) */ at?: Date }
  | { kind: "expense" }
  | { kind: "unknown" };

const INCOME = [
  "popolnenie", "popolneniye", "popolnen", "postuplenie", "postupleniye", "zachislen", "zachislenie", "perevod na kartu", "vhodyashiy",
  "пополнение", "пополнен", "поступление", "поступил", "зачислен", "зачисление", "входящий", "перевод на карту",
  "kirim", "kirdi", "tushdi", "tushum", "qabul qilindi", "hisobga olindi", "toʻldirildi", "to'ldirildi", "o'tkazma qabul", "otkazma qabul",
  "кирим", "тушум", "қабул",
  "credit", "received", "deposit", "incoming", "top-up", "topup",
];

const EXPENSE = [
  "spisanie", "spisano", "pokupka", "oplata", "snyatie", "snyato", "platezh", "platyozh", "perevod s karty", "otpravlen",
  "списание", "списано", "покупка", "оплата", "снятие", "платеж", "платёж", "перевод с карты", "отправлен",
  "chiqim", "chiqdi", "harid", "xarid", "yechildi", "yechib", "to'lov", "toʻlov", "tolov", "o'tkazildi", "otkazildi", "yuborildi",
  "чиким", "харид",
  "debit", "withdraw", "purchase", "payment", "sent", "outgoing",
];

/** Summa oldidan shu soʻz tursa, bu qoldiq (balans) summasi — kirim summasi emas. */
const BALANCE = ["balans", "balance", "баланс", "ostatok", "остаток", "qoldiq", "доступно", "dostupno", "available", "limit", "лимит"];

const CURRENCY = "(?:uzs|sum|so[ʻ'’`ʼ]?m|som|сум|сўм|сом)";
const NUMBER = "\\d{1,3}(?:[ \\u00a0\\u202f,.]\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?";
const MONEY = new RegExp(`([+\\-−–])?\\s?(${NUMBER})(?!\\d)(\\s?${CURRENCY}\\b)?`, "giu");

/** Sana, vaqt, karta maskasi va telefon raqamlari summa deb olinmasligi uchun oʻchiriladi. */
function strip(text: string) {
  return text
    .replace(/\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b/g, " ")
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, " ")
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, " ")
    .replace(/(?:\*{1,}|•+|x{2,})\s?\d{3,4}\b/gi, " ")
    .replace(/\b\d{4}\s?\*{2,}\s?\d{3,4}\b/g, " ")
    .replace(/\+?998\d{9}\b/g, " ")
    .replace(/\b\d{12,19}\b/g, " ");
}

/** "15 037.00" → 15037, "15,037" → 15037, "15037" → 15037. Tiyin .00 dan boshqa boʻlsa null. */
export function toSom(raw: string): number | null {
  let s = raw.replace(/\s/g, ""); // \s Unicode boʻshliqlarni (NBSP ham) oladi
  let fraction = "";
  const decimal = s.match(/[.,](\d{1,2})$/);
  // Oxirgi ajratgich 1–2 raqamdan keyin: tiyin. 3 raqam: minglik ajratgich.
  if (decimal) {
    fraction = decimal[1]!;
    s = s.slice(0, -decimal[0].length);
  }
  s = s.replace(/[.,]/g, "");
  if (!/^\d+$/.test(s)) return null;
  if (fraction && Number(fraction) !== 0) return null;
  const value = Number(s);
  return Number.isSafeInteger(value) ? value : null;
}

const has = (text: string, words: string[]) => words.some((w) => text.includes(w));
const firstIndex = (text: string, words: string[]) => Math.min(...words.map((w) => text.indexOf(w)).filter((i) => i >= 0), Infinity);

/**
 * @CardXabarBot xabari: "➕ 1 000.00 UZS" kirim, "➖ ..." chiqim. Summa FAQAT shu qatordan olinadi:
 * "💵" qatori qoldiq (balans) — hech qachon summa emas. Vaqt "🕓 dd.mm.yy HH:mm" — Toshkent (UTC+5).
 * Format boshqacha boʻlsa (belgi yoʻq/summa oʻqilmadi) — "unknown", pul berilmaydi.
 */
function parseCardXabar(raw: string): ParsedSms | null {
  const lines = raw.split(/\r?\n/).map((l) => l.trim());
  const plus = lines.find((l) => l.startsWith("➕"));
  const minus = lines.some((l) => l.startsWith("➖"));
  const looksLikeCard = lines.some((l) => l.startsWith("💳") || l.startsWith("💵") || l.startsWith("🕓"));
  if (!plus && !minus) return looksLikeCard ? { kind: "unknown" } : null;
  if (minus && !plus) return { kind: "expense" };
  if (minus && plus) return { kind: "unknown" };
  const amount = toSom(plus!.replace(/^➕\s*/u, "").replace(new RegExp(`\\s*${CURRENCY}\\s*$`, "iu"), "").trim());
  if (!amount || amount <= 0) return { kind: "unknown" };
  const last4 = lines.find((l) => l.startsWith("💳"))?.match(/(\d{4})\s*$/)?.[1];
  const t = lines.find((l) => l.startsWith("🕓"))?.match(/(\d{2})\.(\d{2})\.(\d{2})\s+(\d{2}):(\d{2})/);
  const at = t ? new Date(Date.UTC(2000 + Number(t[3]), Number(t[2]) - 1, Number(t[1]), Number(t[4]) - 5, Number(t[5]))) : undefined;
  return { kind: "income", amount, ...(last4 ? { last4 } : {}), ...(at && !Number.isNaN(at.getTime()) ? { at } : {}) };
}

export function parseSms(raw: string): ParsedSms {
  const card = parseCardXabar(raw);
  if (card) return card;
  const text = raw.toLowerCase().replace(/\s+/g, " ").trim();
  if (!text) return { kind: "unknown" };

  const body = strip(text);
  const candidates: { amount: number; score: number; index: number }[] = [];
  for (const match of body.matchAll(MONEY)) {
    const [, sign, digits, currency] = match;
    const amount = toSom(digits!);
    if (amount === null || amount <= 0) continue;
    const index = match.index ?? 0;
    const before = body.slice(Math.max(0, index - 18), index);
    if (has(before, BALANCE)) continue;
    let score = 0;
    if (sign === "+") score += 3;
    if (sign && sign !== "+") score -= 3;
    if (currency) score += 2;
    if (has(body.slice(Math.max(0, index - 30), index), INCOME)) score += 1;
    candidates.push({ amount, score, index });
  }

  const incomeAt = firstIndex(text, INCOME);
  const expenseAt = firstIndex(text, EXPENSE);
  const plus = candidates.some((c) => c.score >= 3);

  let direction: "income" | "expense" | "unknown";
  if (incomeAt < Infinity && expenseAt === Infinity) direction = "income";
  else if (expenseAt < Infinity && incomeAt === Infinity) direction = plus ? "income" : "expense";
  else if (incomeAt < Infinity && expenseAt < Infinity) direction = incomeAt <= expenseAt ? "income" : "expense";
  else direction = plus ? "income" : "unknown";

  if (direction === "expense") return { kind: "expense" };
  if (direction === "unknown") return { kind: "unknown" };
  // Imzosi manfiy boʻlganlar kirim summasi emas.
  const usable = candidates.filter((c) => c.score > -1).sort((a, b) => b.score - a.score || a.index - b.index);
  const best = usable[0];
  return best ? { kind: "income", amount: best.amount } : { kind: "unknown" };
}
