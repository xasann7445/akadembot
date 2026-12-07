import { toScript } from "../script.js";
import { BODY, fillTopic, seeded } from "./text.js";

const HEADINGS = [
  "Mavzuning dolzarbligi",
  "Asosiy tushunchalar",
  "Tarixiy rivojlanish",
  "Hozirgi holat",
  "Asosiy sabablar",
  "Kelib chiqadigan oqibatlar",
  "Amaliy misollar",
  "Qiyoslash va tahlil",
  "Mavjud muammolar",
  "Yechim yoʻllari",
  "Zamonaviy yondashuvlar",
  "Istiqbolli yoʻnalishlar",
];

const POINTS = [
  "Muammoning kelib chiqishi va rivojlanishi",
  "Kundalik hayotga taʼsiri",
  "Ilmiy asoslangan yondashuv zarurligi",
  "Taʼlim va tarbiyaning oʻrni",
  "Jamiyat ishtiroki muhim omil",
  "Texnologiyalar yangi imkoniyat beradi",
  "Resurslardan tejamkor foydalanish",
  "Hamkorlik natijani tezlashtiradi",
  "Har bir kishining shaxsiy masʼuliyati",
  "Uzoq muddatli reja tuzish kerak",
  "Natijalarni muntazam baholash",
  "Yoshlar tashabbusini qoʻllab-quvvatlash",
];

/** Slayd turlari aylanishi; shablon qoʻllamaydigan turlar tashlab ketiladi. */
const CYCLE = ["content", "two_column", "content", "table", "content", "quote", "two_column", "content"] as const;
const BULLETS: Record<string, number> = { veryShort: 3, short: 4, detailed: 4, veryDetailed: 5 };

export interface MockSlide {
  type: string;
  title: string;
  bullets: string[];
  left: string[];
  right: string[];
  heads: string[];
  rows: string[][];
  quote: string;
  author: string;
  notes: string;
}

export function mockDeck(input: { topic: string; language: string; count: number; chapters: number; density: string; plan: string[]; types: string[]; offset?: number; last?: boolean }) {
  const random = seeded(input.topic + input.count);
  const t = (text: string) => toScript(text, input.language);
  const chapters = input.plan.length ? input.plan : HEADINGS.slice(0, input.chapters);
  const detail = input.density === "detailed" || input.density === "veryDetailed";
  const bulletCount = BULLETS[input.density] ?? 4;
  let point = Math.floor(random() * POINTS.length);
  const bullets = (n: number) =>
    Array.from({ length: n }, () => {
      const text = detail ? fillTopic(BODY[point % BODY.length]!, input.topic) : POINTS[point % POINTS.length]!;
      point++;
      return t(input.density === "veryShort" ? text.split(" ").slice(0, 4).join(" ") : text);
    });
  // Ustun va katak matnlari har doim qisqa.
  const short = (n: number) =>
    Array.from({ length: n }, () => {
      const text = POINTS[point % POINTS.length]!;
      point++;
      return t(text.split(" ").slice(0, 5).join(" "));
    });
  const cycle = CYCLE.filter((x) => input.types.includes(x));
  const kinds: readonly string[] = cycle.length ? cycle : ["content"];

  const offset = input.offset ?? 0;
  const finalBatch = input.last ?? true;
  const slides: MockSlide[] = Array.from({ length: input.count }, (_, n) => {
    const i = n + offset;
    const last = finalBatch && n === input.count - 1;
    const type = last ? "conclusion" : kinds[i % kinds.length]!;
    const heading = last ? "Xulosa" : (chapters[i % chapters.length] ?? HEADINGS[i % HEADINGS.length]!);
    const part = Math.floor(i / chapters.length);
    const base: MockSlide = { type, title: "", bullets: [], left: [], right: [], heads: [], rows: [], quote: "", author: "", notes: t(fillTopic(BODY[i % BODY.length]!, input.topic)) };
    if (type === "quote") {
      // Mock hech qachon uydirma iqtibos bermaydi: mashhur maqol.
      return { ...base, quote: t("Ilm — insonning eng katta boyligi."), author: t("Xalq maqoli") };
    }
    const title = t(part > 0 && !last ? `${heading} (${part + 1}-qism)` : heading);
    if (type === "two_column") return { ...base, title, left: short(2), right: short(2) };
    if (type === "table") {
      return { ...base, title, heads: [t("Jihat"), t("Afzalliklar"), t("Kamchiliklar")], rows: Array.from({ length: 3 }, (_, k) => [t(`${k + 1}-omil`), short(1)[0]!, short(1)[0]!]) };
    }
    return { ...base, title, bullets: bullets(bulletCount) };
  });

  return {
    title: input.topic.charAt(0).toUpperCase() + input.topic.slice(1),
    subtitle: t("Taqdimot"),
    agenda: chapters.map(t),
    agendaTitle: t("Reja"),
    thanks: t("Eʼtiboringiz uchun rahmat!"),
    slides,
  };
}
