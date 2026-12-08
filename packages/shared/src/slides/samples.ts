import { maxSample, scaleField } from "./fields.js";
import { SLIDE_DEFS, SLIDE_KINDS, type SlideKind, type SlideValues } from "./registry.js";
import type { TypedSlide } from "./render.js";

/** Har bir tur uchun haqiqiy mazmunli namuna (admin "Sinov", shablon rasmi, AI siz tekshiruv). */
export const SAMPLE_DATA: Record<SlideKind, SlideValues> = {
  title: { title: "Orol dengizi: kecha va bugun", subtitle: "Ekologiya fanidan taqdimot", meta: ["Tayyorladi: A. Karimova", "Qabul qildi: B. Rahimov"] },
  plan: { title: "Reja", items: ["Orol dengizining tarixi", "Qurish sabablari", "Ekologik oqibatlar", "Yechim yoʻllari", "Xulosa"] },
  subtitle_description: {
    title: "Ekologik inqiroz",
    subtitle: "XX asrning eng katta ekologik falokatlaridan biri",
    text: "Bir vaqtlar dunyodagi eng katta koʻllardan biri boʻlgan Orol dengizi bir necha oʻn yil ichida keskin qisqardi. Bu jarayon mintaqa iqlimi, aholi salomatligi va xoʻjaligiga chuqur taʼsir koʻrsatdi.",
  },
  definition: {
    title: "Asosiy tushuncha",
    term: "Ekotizim",
    definition: "Muayyan hududdagi tirik organizmlar va ularni oʻrab turgan jonsiz muhitning modda va energiya almashinuvi orqali bogʻlangan yagona tizimi.",
    example: "Masalan, koʻl ekotizimiga suv oʻtlari, baliqlar, qushlar, suv va tuproq kiradi.",
  },
  cards_3: {
    title: "Suv tanqisligining sabablari",
    cards: [
      { head: "Sugʻorish", text: "Amudaryo va Sirdaryo suvining katta qismi paxta va sholi dalalariga yoʻnaltirildi." },
      { head: "Yoʻqotishlar", text: "Eski kanallarda suvning katta qismi bugʻlanib va yerga singib ketadi." },
      { head: "Iqlim", text: "Yogʻingarchilikning kamayishi va issiqlik bugʻlanishni kuchaytiradi." },
    ],
  },
  cards_4: {
    title: "Ekologik oqibatlar",
    cards: [
      { head: "Shoʻrlanish", text: "Qurigan tubdagi tuz shamol bilan atrofga tarqaladi." },
      { head: "Iqlim", text: "Yoz issiqroq, qish sovuqroq boʻlib qoldi." },
      { head: "Salomatlik", text: "Nafas yoʻli kasalliklari koʻpaydi." },
      { head: "Baliqchilik", text: "Baliq ovlash sanoati deyarli toʻxtadi." },
    ],
  },
  cards_2x2: {
    title: "Yechim yoʻllari",
    cards: [
      { head: "Tomchilatib sugʻorish", text: "Suvni dalaga aniq miqdorda yetkazib, isrofni kamaytiradi." },
      { head: "Kanallarni taʼmirlash", text: "Beton qoplama suvning yerga singishini kamaytiradi." },
      { head: "Saksovul ekish", text: "Qurigan tubni mustahkamlab, tuz va chang koʻchishini kamaytiradi." },
      { head: "Xalqaro hamkorlik", text: "Mintaqa davlatlari suvdan birgalikda foydalanish boʻyicha kelishadi." },
    ],
  },
  quote: { quote: "Biz yerni ota-bobolarimizdan meros olmaganmiz, uni farzandlarimizdan qarzga olganmiz.", author: "Xalq hikmati", context: "Barqaror rivojlanish gʻoyasining mazmuni" },
  key_takeaway: {
    title: "Asosiy xulosa",
    message: "Suvni tejash — Orol muammosini yumshatishning eng samarali yoʻli",
    points: ["Zamonaviy sugʻorish usullari", "Kanallarni taʼmirlash", "Aholining ekologik madaniyati"],
  },
  comparison_2: {
    title: "Ariq va tomchilatib sugʻorish",
    left: { head: "Ariq orqali", items: ["Oddiy va arzon", "Suvning katta qismi isrof boʻladi", "Tuproq shoʻrlanadi"] },
    right: { head: "Tomchilatib", items: ["Suvni sezilarli tejaydi", "Hosildorlik oshadi", "Boshlangʻich xarajat yuqori"] },
  },
  comparison_3: {
    title: "Sugʻorish usullari",
    columns: [
      { head: "Ariq", items: ["Arzon", "Isrof koʻp"] },
      { head: "Yomgʻirlatish", items: ["Teng taqsimlaydi", "Shamolda samarasiz"] },
      { head: "Tomchilatib", items: ["Eng tejamkor", "Parvarish talab qiladi"] },
    ],
  },
  pros_cons: {
    title: "Paxta monokulturasi",
    prosHead: "Afzalliklari",
    pros: ["Eksport daromadi", "Toʻqimachilik uchun xomashyo", "Ish oʻrinlari"],
    consHead: "Kamchiliklari",
    cons: ["Suvni juda koʻp talab qiladi", "Tuproq kuchsizlanadi", "Kimyoviy oʻgʻitlar koʻp ishlatiladi"],
  },
  cause_effect: {
    title: "Sabab va oqibat",
    causeHead: "Sabab",
    effectHead: "Oqibat",
    pairs: [
      { cause: "Daryo suvining dalaga burilishi", effect: "Dengizga kelayotgan suv kamaydi" },
      { cause: "Dengiz sathining pasayishi", effect: "Suvning shoʻrligi oshdi" },
      { cause: "Tubning ochilib qolishi", effect: "Tuzli changli boʻronlar paydo boʻldi" },
    ],
  },
  before_after: {
    title: "Orol dengizi: oldin va hozir",
    beforeHead: "1960-yillar",
    before: ["Dunyodagi eng katta koʻllardan biri", "Rivojlangan baliqchilik", "Yumshoq iqlim"],
    afterHead: "Bugun",
    after: ["Bir necha alohida suv havzasi", "Baliqchilik deyarli yoʻq", "Keskin kontinental iqlim"],
  },
  timeline: {
    title: "Asosiy bosqichlar",
    events: [
      { date: "1960", text: "Sugʻorish uchun suv olish keskin koʻpaydi" },
      { date: "1980-y.", text: "Dengiz sathi sezilarli pasaydi" },
      { date: "1990-y.", text: "Dengiz ikki qismga boʻlindi" },
      { date: "2005", text: "Kichik Orolda Koʻkaral toʻgʻoni qurildi" },
    ],
  },
  vertical_timeline: {
    title: "Orolni qutqarish harakatlari",
    events: [
      { date: "1993", head: "Xalqaro jamgʻarma", text: "Markaziy Osiyo davlatlari Orolni qutqarish xalqaro jamgʻarmasini tuzdi." },
      { date: "2005", head: "Koʻkaral toʻgʻoni", text: "Kichik Orolda suv sathini koʻtarish uchun toʻgʻon qurildi." },
      { date: "2018", head: "Yashil qoplama", text: "Qurigan tubda saksovul ekish ishlari kengaytirildi." },
    ],
  },
  process_steps: {
    title: "Tomchilatib sugʻorishni joriy etish",
    steps: [
      { head: "Tahlil", text: "Dala tuprogʻi va ekin turiga qarab suv ehtiyoji hisoblanadi." },
      { head: "Loyiha", text: "Quvurlar va tomizgichlar joylashuvi rejalashtiriladi." },
      { head: "Oʻrnatish", text: "Nasos, filtr va quvurlar oʻrnatiladi." },
      { head: "Nazorat", text: "Suv sarfi va hosildorlik muntazam kuzatiladi." },
    ],
  },
  cycle: {
    title: "Tabiatda suvning aylanishi",
    center: "Suv aylanishi",
    steps: [
      { head: "Bugʻlanish", text: "Quyosh issigʻida suv bugʻga aylanadi" },
      { head: "Kondensatsiya", text: "Bugʻ sovib, bulut hosil qiladi" },
      { head: "Yogʻin", text: "Yomgʻir va qor yerga tushadi" },
      { head: "Oqim", text: "Suv daryo orqali dengizga qaytadi" },
    ],
  },
  pyramid: {
    title: "Ekologik piramida",
    levels: [
      { head: "Yirtqichlar", text: "Eng kam energiya yetib keladigan yuqori qavat" },
      { head: "Oʻtxoʻrlar", text: "Oʻsimliklar bilan oziqlanadigan hayvonlar" },
      { head: "Oʻsimliklar", text: "Quyosh energiyasini toʻplaydigan asosiy qavat" },
    ],
  },
  statistics: {
    title: "Raqamlarda",
    stats: [
      { value: "2", label: "asosiy daryo: Amudaryo va Sirdaryo" },
      { value: "5", label: "Orol havzasidagi Markaziy Osiyo davlatlari" },
      { value: "1993", label: "xalqaro jamgʻarma tuzilgan yil" },
    ],
    note: "Raqamlar umumiy maʼlum faktlardan olingan.",
  },
  table: {
    title: "Sugʻorish usullarini taqqoslash",
    heads: ["Usul", "Afzalligi", "Kamchiligi"],
    rows: [
      ["Ariq", "Oddiy va arzon", "Suv koʻp isrof boʻladi"],
      ["Yomgʻirlatish", "Suv teng taqsimlanadi", "Uskuna qimmat"],
      ["Tomchilatib", "Suvni tejaydi", "Parvarish talab qiladi"],
    ],
  },
  bar_chart: {
    title: "Sinf oʻquvchilarining baholari",
    unit: "ta",
    items: [
      { label: "5 baho", value: 8 },
      { label: "4 baho", value: 12 },
      { label: "3 baho", value: 6 },
      { label: "2 baho", value: 2 },
    ],
    note: "Namuna maʼlumot: 28 nafar oʻquvchi.",
  },
  line_chart: {
    title: "Haftalik harorat (namuna)",
    unit: "°C",
    items: [
      { label: "Du", value: 18 },
      { label: "Se", value: 21 },
      { label: "Ch", value: 24 },
      { label: "Pa", value: 22 },
      { label: "Ju", value: 26 },
    ],
  },
  pie_chart: {
    title: "Kunlik vaqt taqsimoti (namuna)",
    unit: "soat",
    items: [
      { label: "Uyqu", value: 8 },
      { label: "Oʻqish", value: 7 },
      { label: "Dam olish", value: 4 },
      { label: "Boshqa", value: 5 },
    ],
    note: "Jami 24 soat.",
  },
  formula: {
    title: "Kvadrat tenglama ildizlari",
    formula: "x_{1,2} = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}",
    explanation: "ax² + bx + c = 0 tenglamaning ildizlari diskriminant orqali topiladi.",
    variables: [
      { symbol: "a, b, c", meaning: "tenglama koeffitsiyentlari" },
      { symbol: "D = b^2 - 4ac", meaning: "diskriminant" },
      { symbol: "x_{1,2}", meaning: "tenglama ildizlari" },
    ],
  },
  solution_steps: {
    title: "Misol yechimi",
    problem: "x² − 5x + 6 = 0 tenglamani yeching.",
    steps: [
      { text: "Koeffitsiyentlarni aniqlaymiz", math: "a = 1,\\ b = -5,\\ c = 6" },
      { text: "Diskriminantni hisoblaymiz", math: "D = 25 - 24 = 1" },
      { text: "Ildizlarni topamiz", math: "x = \\frac{5 \\pm 1}{2}" },
    ],
    answer: "Javob: x₁ = 3, x₂ = 2",
  },
  task: {
    title: "Mustaqil topshiriq",
    task: "Oʻz hududingizdagi suv manbalari haqida maʼlumot toʻplang va ularni tejash boʻyicha takliflar tayyorlang.",
    parts: ["Qaysi suv manbalari bor?", "Suv qayerda koʻp sarflanadi?", "Qanday tejash usullarini taklif qilasiz?"],
    answer: "Javoblar oʻquvchining hududiga bogʻliq.",
  },
  discussion: {
    title: "Muhokama",
    questions: ["Orol muammosini hal qilishda har birimiz nima qila olamiz?", "Qaysi yechim eng samarali deb oʻylaysiz?", "Boshqa mamlakatlar tajribasidan nimani oʻrganish mumkin?"],
  },
  fill_blanks: {
    title: "Boʻsh joyni toʻldiring",
    sentences: [
      { text: "Orol dengiziga ___ va Sirdaryo quyiladi.", answer: "Amudaryo" },
      { text: "Qurigan tubda ___ ekilmoqda.", answer: "saksovul" },
      { text: "Tomchilatib sugʻorish ___ tejaydi.", answer: "suvni" },
    ],
  },
  true_false: {
    title: "Toʻgʻri yoki notoʻgʻri?",
    statements: [
      { text: "Orol dengizi Oʻzbekiston va Qozogʻiston hududida joylashgan.", answer: true },
      { text: "Orol dengizi hozir avvalgidan kattaroq.", answer: false },
      { text: "Amudaryo Orol dengiziga quyiladigan daryolardan biri.", answer: true },
    ],
  },
  matching: {
    title: "Moslashtiring",
    pairs: [
      { left: "Ekotizim", right: "Tirik organizmlar va muhitning yagona tizimi" },
      { left: "Shoʻrlanish", right: "Tuproqda tuz miqdorining oshishi" },
      { left: "Saksovul", right: "Qumni mustahkamlovchi choʻl oʻsimligi" },
    ],
  },
  did_you_know: {
    title: "Bilasizmi?",
    fact: "Orol dengizining qurigan tubida yangi choʻl — Orolqum paydo boʻldi.",
    detail: "Bu dunyodagi eng yosh choʻllardan biri hisoblanadi.",
  },
  vocabulary: {
    title: "Yangi soʻzlar",
    terms: [
      { term: "Ekologiya", meaning: "Organizmlar va muhit oʻrtasidagi munosabatlarni oʻrganuvchi fan" },
      { term: "Eroziya", meaning: "Tuproqning suv yoki shamol taʼsirida yemirilishi" },
      { term: "Biomassa", meaning: "Tirik organizmlarning umumiy massasi" },
    ],
  },
  code: {
    title: "Suv sarfini hisoblash",
    language: "Python",
    code: "def suv_sarfi(maydon, meyor):\n    # maydon: gektar, meyor: m3/ga\n    return maydon * meyor\n\nprint(suv_sarfi(12, 5000))",
    explanation: "Funksiya dala maydoni va sugʻorish meʼyoridan umumiy suv sarfini hisoblaydi.",
  },
  quiz: { question: "Orol dengiziga qaysi daryolar quyiladi?", options: ["Amudaryo va Sirdaryo", "Volga va Ural", "Zarafshon va Chirchiq", "Irtish va Ob"], answer: 0 },
  summary: {
    title: "Xulosa",
    points: ["Orol fojiasi suvdan notoʻgʻri foydalanish natijasidir", "Oqibatlari iqlim, tabiat va salomatlikka taʼsir qiladi", "Suvni tejash va hamkorlik — asosiy yechim"],
  },
  thanks: { title: "Eʼtiboringiz uchun rahmat!", subtitle: "Orol dengizi: kecha va bugun" },
  bullets: { title: "Oddiy roʻyxat", bullets: ["Birinchi band", "Ikkinchi band", "Uchinchi band"] },
};

/** Namunaviy taqdimot: titul, reja, barcha asosiy turlar, xulosa, rahmat. */
export const sampleSlides = (kinds: readonly SlideKind[] = SLIDE_KINDS.filter((k) => k !== "bullets")): TypedSlide[] => kinds.map((kind) => ({ kind, data: SAMPLE_DATA[kind] }));

/** Shablon tanlash rasmlari: titul va ikkita kontent slaydi. */
export const PREVIEW_KINDS: SlideKind[] = ["title", "cards_3", "comparison_2"];

/** Eng uzun matnli namuna: har bir maydon limitigacha toʻldiriladi (maketni sinash uchun). */
export function maxSlide(kind: SlideKind, scale = 1): TypedSlide {
  const data = maxSample(scaleField({ kind: "object", fields: SLIDE_DEFS[kind].fields }, scale)) as SlideValues;
  if (kind === "title") data.meta = ["Tayyorladi: Abdurahmonova Gulnora Akmalovna", "Qabul qildi: Rahimov Botir Sobirovich"];
  if (kind === "table") {
    const heads = (data.heads as string[]).length;
    data.rows = (data.rows as string[][]).map((r) => r.slice(0, heads));
  }
  if (kind === "formula") {
    data.formula = "x_{1,2} = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a} + \\sum_{i=1}^{n} \\frac{a_i}{i^2} - \\int_0^1 f(x)\\,dx";
    data.variables = (data.variables as { symbol: string }[]).map((v, i) => ({ ...v, symbol: ["x_{1,2}", "D = b^2-4ac", "\\alpha", "\\sum a_i", "f(x)"][i] }));
  }
  if (kind === "solution_steps") data.steps = (data.steps as { math?: string }[]).map((s) => ({ ...s, math: "x = \\frac{5 \\pm \\sqrt{25-24}}{2} = 3" }));
  if (kind === "fill_blanks") data.sentences = (data.sentences as { text: string }[]).map((s) => ({ ...s, text: `${s.text.slice(0, 100)} ___ ${s.text.slice(0, 13)}`.slice(0, Math.max(12, Math.round(120 * scale))) }));
  if (kind === "quiz") data.answer = 1;
  if (kind === "pie_chart" || kind === "bar_chart" || kind === "line_chart") data.items = (data.items as { value: number }[]).map((it, i) => ({ ...it, value: 100 + i * 37 }));
  if (kind === "statistics") data.stats = (data.stats as { value: string }[]).map((s) => ({ ...s, value: "1 234,5 mln".slice(0, 10) }));
  return { kind, data };
}
