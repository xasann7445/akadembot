/**
 * Adabiyotlar roʻyxati uchun rasmiy manbalar. Faqat ochilishi tekshirilgan saytlar
 * (2026-yil dekabr). AI shu roʻyxatdan tanlaydi, muallif yoki kitob oʻylab topmaydi.
 */
import { toScript } from "../ai/script.js";

export interface Source {
  id: string;
  url: string;
  uz: string;
  ru: string;
  en: string;
}

const source = (id: string, url: string, uz: string, ru: string, en: string): Source => ({ id, url, uz, ru, en });

const ACADEMY = source("academy", "https://academy.uz", "Oʻzbekiston Respublikasi Fanlar akademiyasi", "Академия наук Республики Узбекистан", "Academy of Sciences of the Republic of Uzbekistan");

const GENERAL: Source[] = [
  source("lex", "https://lex.uz", "Oʻzbekiston Respublikasi Qonunchilik maʼlumotlari milliy bazasi", "Национальная база данных законодательства Республики Узбекистан", "National Database of Legislation of the Republic of Uzbekistan"),
  source("gov", "https://gov.uz", "Oʻzbekiston Respublikasi Hukumat portali", "Правительственный портал Республики Узбекистан", "Government Portal of the Republic of Uzbekistan"),
  source("stat", "https://stat.uz", "Oʻzbekiston Respublikasi Milliy statistika qoʻmitasi", "Национальный комитет Республики Узбекистан по статистике", "National Statistics Committee of the Republic of Uzbekistan"),
  source("ziyonet", "https://ziyonet.uz", "ZiyoNET axborot-taʼlim tarmogʻi", "Информационно-образовательная сеть ZiyoNET", "ZiyoNET educational network"),
  source("natlib", "https://natlib.uz", "Oʻzbekiston Milliy kutubxonasi", "Национальная библиотека Узбекистана", "National Library of Uzbekistan"),
];

/** Fan yoki mavzudagi soʻzlarga qarab qoʻshiladigan guruhlar. */
const GROUPS: { match: RegExp; sources: Source[] }[] = [
  {
    match: /huquq|qonun|konstitutsiya|право|закон|\blaw\b/i,
    sources: [
      source("constitution", "https://constitution.uz", "Oʻzbekiston Respublikasi Konstitutsiyasi", "Конституция Республики Узбекистан", "Constitution of the Republic of Uzbekistan"),
      source("adliya", "https://gov.uz/oz/adliya", "Oʻzbekiston Respublikasi Adliya vazirligi", "Министерство юстиции Республики Узбекистан", "Ministry of Justice of the Republic of Uzbekistan"),
    ],
  },
  {
    match: /\bsuv|sug'?or|qishloq|dehqon|agro|paxta|\borol|вод|сельск|water|agricultur|irrigation/i,
    sources: [
      source("water", "https://gov.uz/oz/suvchi", "Oʻzbekiston Respublikasi Suv xoʻjaligi vazirligi", "Министерство водного хозяйства Республики Узбекистан", "Ministry of Water Resources of the Republic of Uzbekistan"),
      source("agro", "https://gov.uz/oz/agro", "Oʻzbekiston Respublikasi Qishloq xoʻjaligi vazirligi", "Министерство сельского хозяйства Республики Узбекистан", "Ministry of Agriculture of the Republic of Uzbekistan"),
      source("fao", "https://www.fao.org", "BMTning Oziq-ovqat va qishloq xoʻjaligi tashkiloti (FAO)", "Продовольственная и сельскохозяйственная организация ООН (ФАО)", "Food and Agriculture Organization of the United Nations (FAO)"),
    ],
  },
  {
    match: /ekolog|atrof|iqlim|geografi|\borol|tabiat|chiqindi|эколог|климат|географ|ecolog|environment|climate|geograph/i,
    sources: [
      source("eco", "https://gov.uz/oz/eco", "Oʻzbekiston Respublikasi Ekologiya va iqlim oʻzgarishi milliy qoʻmitasi", "Национальный комитет Республики Узбекистан по экологии и изменению климата", "National Committee on Ecology and Climate Change of Uzbekistan"),
      source("hydromet", "https://gov.uz/oz/hydromet", "Gidrometeorologiya xizmati agentligi", "Агентство гидрометеорологической службы", "Agency of Hydrometeorological Service"),
    ],
  },
  {
    match: /iqtisod|moliya|\bbank|soliq|biznes|marketing|menejment|эконом|финанс|налог|econom|financ|business/i,
    sources: [
      source("imv", "https://gov.uz/oz/imv", "Oʻzbekiston Respublikasi Iqtisodiyot va moliya vazirligi", "Министерство экономики и финансов Республики Узбекистан", "Ministry of Economy and Finance of the Republic of Uzbekistan"),
      source("cbu", "https://cbu.uz", "Oʻzbekiston Respublikasi Markaziy banki", "Центральный банк Республики Узбекистан", "Central Bank of the Republic of Uzbekistan"),
      source("soliq", "https://gov.uz/oz/soliq", "Oʻzbekiston Respublikasi Soliq qoʻmitasi", "Налоговый комитет Республики Узбекистан", "Tax Committee of the Republic of Uzbekistan"),
    ],
  },
  {
    match: /tibbiyot|sog'?liq|salomatlik|kasallik|biolog|anatomi|медиц|здоров|биолог|health|medic|biolog/i,
    sources: [
      source("ssv", "https://gov.uz/oz/ssv", "Oʻzbekiston Respublikasi Sogʻliqni saqlash vazirligi", "Министерство здравоохранения Республики Узбекистан", "Ministry of Health of the Republic of Uzbekistan"),
      source("who", "https://www.who.int", "Jahon sogʻliqni saqlash tashkiloti", "Всемирная организация здравоохранения", "World Health Organization"),
    ],
  },
  {
    match: /pedagog|ta'?lim|maktab|psixolog|tarbiya|педагог|образован|психолог|education|psycholog/i,
    sources: [
      source("edu", "https://gov.uz/oz/edu", "Oʻzbekiston Respublikasi Taʼlim va ilm-fan vazirligi", "Министерство образования и науки Республики Узбекистан", "Ministry of Education and Science of the Republic of Uzbekistan"),
      source("unesco", "https://www.unesco.org", "YUNESKO", "ЮНЕСКО", "UNESCO"),
    ],
  },
  {
    match: /informatika|axborot|dasturlash|raqamli|kompyuter|internet|информ|цифров|программ|computer|digital|software/i,
    sources: [source("digital", "https://gov.uz/oz/digital", "Oʻzbekiston Respublikasi Raqamli texnologiyalar vazirligi", "Министерство цифровых технологий Республики Узбекистан", "Ministry of Digital Technologies of the Republic of Uzbekistan")],
  },
  {
    match: /tarix|madaniyat|adabiyot|san'?at|ona tili|falsafa|истор|культур|литератур|history|culture|literature/i,
    sources: [source("culture", "https://gov.uz/oz/madaniyat", "Oʻzbekiston Respublikasi Madaniyat vazirligi", "Министерство культуры Республики Узбекистан", "Ministry of Culture of the Republic of Uzbekistan"), ACADEMY],
  },
  { match: /fizika|kimyo|matematika|astronom|физик|хими|математ|physics|chemistry|math/i, sources: [ACADEMY] },
];

export const MIN_SOURCES = 3;
export const MAX_SOURCES = 6;

/** Mavzuga mos guruhlar oldinda, umumiy manbalar keyin. */
export function candidateSources(subject: string, topic: string): Source[] {
  const about = `${subject} ${topic}`.replace(/[ʻʼ‘’`]/g, "'");
  const matched = GROUPS.filter((g) => g.match.test(about)).flatMap((g) => g.sources);
  return [...new Map([...matched, ...GENERAL].map((s) => [s.id, s])).values()];
}

/** AI tanlovi: nomaʼlum identifikatorlar tashlanadi, kam boʻlsa toʻldiriladi. */
export function pickSources(candidates: Source[], ids: string[]): Source[] {
  const chosen = [...new Set(ids)].flatMap((id) => candidates.filter((s) => s.id === id)).slice(0, MAX_SOURCES);
  for (const item of candidates) {
    if (chosen.length >= MIN_SOURCES) break;
    if (!chosen.includes(item)) chosen.push(item);
  }
  return chosen;
}

const WORDING: Record<string, { electronic: string; accessed: string; note: string }> = {
  uz: { electronic: "Elektron resurs", accessed: "murojaat sanasi", note: "Qoʻshimcha manbalarni oʻqituvchingiz tavsiyasi boʻyicha qoʻshing." },
  "uz-cyrl": { electronic: "Электрон ресурс", accessed: "мурожаат санаси", note: "Қўшимча манбаларни ўқитувчингиз тавсияси бўйича қўшинг." },
  ru: { electronic: "Электронный ресурс", accessed: "дата обращения", note: "Дополнительные источники добавьте по рекомендации преподавателя." },
  en: { electronic: "Electronic resource", accessed: "accessed", note: "Add further sources as recommended by your teacher." },
};

/** uz-new uchun lotin yozuvi yangi alifboga oʻgiriladi. */
const wording = (language: string) => {
  const found = WORDING[language === "uz-new" ? "uz" : language];
  if (!found || language !== "uz-new") return found;
  return { electronic: toScript(found.electronic, language), accessed: toScript(found.accessed, language), note: toScript(found.note, language) };
};

/** Roʻyxat oxiridagi izoh; boshqa tillarda uni AI tarjima qiladi. */
export const sourcesNote = (language: string): string | undefined => wording(language)?.note;

/** Toshkent vaqti boʻyicha kk.oo.yyyy */
export const accessDate = (now = Date.now()) => new Date(now + 5 * 3_600_000).toISOString().slice(0, 10).split("-").reverse().join(".");

/** GOST: "Nomi [Elektron resurs]. – URL: … (murojaat sanasi: kk.oo.yyyy)." */
export function gostEntry(item: Source, language: string, date = accessDate()): string {
  const words = wording(language);
  const name = language.startsWith("uz") ? toScript(item.uz, language) : language === "ru" ? item.ru : item.en;
  if (!words) return `${name}. – URL: ${item.url} (${date}).`;
  return `${name} [${words.electronic}]. – URL: ${item.url} (${words.accessed}: ${date}).`;
}
