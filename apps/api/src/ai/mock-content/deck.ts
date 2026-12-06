import { toScript } from "../script.js";
import { BODY, fillTopic, seeded, shortTopic } from "./text.js";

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

const LAYOUTS = ["imageText", "bullets", "imageText", "twoColumns", "imageText", "stats"] as const;
const PREMIUM_CYCLE = ["imageText", "timeline", "imageText", "comparison", "imageText", "process", "imageText", "quote", "twoColumns", "imageText", "stats"] as const;
const BULLETS: Record<string, number> = { veryShort: 3, short: 4, detailed: 4, veryDetailed: 5 };

export function mockDeck(input: { topic: string; language: string; count: number; chapters: number; density: string; plan: string[]; premium?: boolean; offset?: number; last?: boolean }) {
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

  const offset = input.offset ?? 0;
  const finalBatch = input.last ?? true;
  const slides = Array.from({ length: input.count }, (_, n) => {
    const i = n + offset;
    const last = finalBatch && n === input.count - 1;
    const cycle: readonly string[] = input.premium ? PREMIUM_CYCLE : LAYOUTS;
    const layout = (last ? "conclusion" : cycle[i % cycle.length]!) as "conclusion" | "imageText" | "bullets" | "twoColumns" | "stats" | "timeline" | "comparison" | "process" | "quote";
    const heading = last ? "Xulosa" : (chapters[i % chapters.length] ?? HEADINGS[i % HEADINGS.length]!);
    const part = Math.floor(i / chapters.length);
    return {
      layout,
      title: t(part > 0 && !last ? `${heading} (${part + 1}-qism)` : heading),
      bullets: bullets(layout === "stats" ? 2 : layout === "twoColumns" ? bulletCount + 1 : bulletCount),
      // Mock hech qachon uydirma statistika bermaydi: faqat tuzilma sonlari.
      stats:
        layout === "stats"
          ? [
              { value: String(chapters.length), label: t("asosiy yoʻnalish") },
              { value: "3", label: t("tahlil bosqichi") },
              { value: "1", label: t("umumiy maqsad") },
            ]
          : [],
      steps:
        layout === "timeline" || layout === "process"
          ? Array.from({ length: 4 }, (_, k) => ({ head: t(layout === "timeline" ? `${k + 1}-davr` : `${k + 1}-bosqich`), text: bullets(1)[0]! }))
          : [],
      table:
        layout === "comparison"
          ? { heads: [t("Jihat"), t("Afzalliklar"), t("Kamchiliklar")], rows: Array.from({ length: 3 }, (_, k) => [t(`${k + 1}-omil`), bullets(1)[0]!, bullets(1)[0]!]) }
          : { heads: [], rows: [] },
      imageQuery: `${shortTopic(input.topic)} nature`,
      notes: t(fillTopic(BODY[i % BODY.length]!, input.topic)),
    };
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
