/**
 * Mock mazmun uchun gap qoliplari. {t} — mavzu. Haqiqiy raqam yoki manba
 * keltirilmaydi, shunchaki koʻrinishi va hajmi real matnga oʻxshaydi.
 */
export const OPENING = [
  "Bugungi kunda «{t}» mavzusi koʻpchilikning eʼtiborini tortayotgan dolzarb masalalardan biridir.",
  "Har bir davr oʻz oldiga yangi savollar qoʻyadi va «{t}» ana shunday savollar qatorida turadi.",
  "«{t}» haqida oʻylar ekanmiz, uning kundalik hayotimiz bilan chambarchas bogʻliqligini koʻramiz.",
];

export const BODY = [
  "Avvalo, bu masalaning mohiyatini toʻgʻri tushunish uchun uning kelib chiqish sabablarini koʻrib chiqish lozim.",
  "Mutaxassislar «{t}» boʻyicha turli qarashlarni ilgari surishadi, ammo ularning aksariyati masalaning muhimligini eʼtirof etadi.",
  "Kundalik tajriba shuni koʻrsatadiki, kichik odatlar vaqt oʻtishi bilan katta oʻzgarishlarga olib keladi.",
  "Bu borada taʼlim-tarbiyaning oʻrni alohida, chunki bilim insonga toʻgʻri qaror qabul qilishga yordam beradi.",
  "Shu bilan birga, jamiyatning har bir aʼzosi oʻz ulushini qoʻshmasa, ijobiy natijaga erishish qiyin boʻladi.",
  "Misol tariqasida mahallamiz va maktabimizdagi oddiy holatlarni olish mumkin: ular katta jarayonlarning kichik koʻrinishidir.",
  "Zamonaviy texnologiyalar «{t}» bilan bogʻliq imkoniyatlarni kengaytirdi, lekin yangi masʼuliyatni ham yukladi.",
  "Tarixga nazar tashlasak, ajdodlarimiz bu kabi masalalarga sabr va tadbir bilan yondashganini koʻramiz.",
  "Bir tomondan, bu jarayon yangi bilim va koʻnikmalar beradi; ikkinchi tomondan, undan oqilona foydalanishni talab qiladi.",
  "Natijada inson oʻz fikrini asoslashni, boshqalarni tinglashni va dalillarga tayanishni oʻrganadi.",
  "Yoshlar bu borada tashabbus koʻrsatsa, ijobiy oʻzgarishlar ancha tez sezila boshlaydi.",
  "Eng muhimi, muammoni faqat muhokama qilish emas, balki aniq qadamlar tashlash kerak.",
  "Amaliyotda esa yaxshi niyatning oʻzi yetarli emas, unga reja va intizom ham qoʻshilishi zarur.",
  "Oila davrasidagi suhbatlar ham bu borada dunyoqarashning shakllanishiga sezilarli taʼsir koʻrsatadi.",
  "Ayrim odamlar buni ikkinchi darajali ish deb hisoblaydi, biroq vaqt bunday qarashning xatoligini koʻrsatadi.",
  "Ustozlar maslahatiga quloq solish va tajriba almashish yoʻl qoʻyiladigan xatolarni kamaytiradi.",
  "Har qanday oʻzgarish savol berishdan, soʻngra javobni sabr bilan izlashdan boshlanadi.",
  "Shu sababli maktab, mahalla va davlat tashkilotlarining hamkorligi muhim ahamiyat kasb etadi.",
  "Kichik bir tashabbus boshqalarga ham namuna boʻlib, asta-sekin keng harakatga aylanishi mumkin.",
  "Dalillarni solishtirib koʻrish bizni shoshma-shoshar xulosalardan asraydi.",
  "Vaqtni toʻgʻri taqsimlagan kishi bu yoʻnalishda ancha barqaror natijalarga erishadi.",
  "Albatta, qiyinchiliklar ham uchraydi, lekin ularni yengish jarayonida inson ulgʻayadi.",
  "Boshqa mamlakatlar tajribasini oʻrganish foydali, ammo uni oʻz sharoitimizga moslashtirish lozim.",
  "Natijani baholab borish esa keyingi qadamni aniqroq rejalashtirish imkonini beradi.",
];

export const CLOSING = [
  "Xulosa qilib aytganda, «{t}» har birimizdan ongli munosabat va masʼuliyat talab qiladi.",
  "Menimcha, bu yoʻldagi eng toʻgʻri qadam oʻzimizdan boshlashdir.",
  "Kelajak bugungi tanlovlarimizga bogʻliq ekan, bu mavzuga befarq boʻlmasligimiz kerak.",
];

/** Bir xil kirishga bir xil natija: testlar barqaror boʻlsin. */
export function seeded(seed: string) {
  let state = 2166136261;
  for (const ch of seed) state = Math.imul(state ^ ch.codePointAt(0)!, 16777619) >>> 0;
  return () => {
    state = Math.imul(state ^ (state >>> 15), 2246822519) >>> 0;
    return (state >>> 8) / 16777216;
  };
}

/** Gap ichida uzun sarlavha takrorlanmasin: ikki nuqtagacha boʻlgan qismi olinadi. */
export const shortTopic = (topic: string) => topic.split(/[:—–(]/)[0]!.trim().slice(0, 60) || topic;

export const fillTopic = (sentence: string, topic: string) => sentence.replaceAll("{t}", shortTopic(topic));

export const countWords = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** Taxminan `words` soʻzli abzaslar. */
export function paragraphs(topic: string, words: number, pool: string[] = BODY, seed = topic): string[] {
  const random = seeded(seed + words);
  const result: string[] = [];
  let total = 0;
  let cursor = Math.floor(random() * pool.length);
  while (total < words) {
    const size = 4 + Math.floor(random() * 2);
    const sentences: string[] = [];
    for (let i = 0; i < size && total < words; i++) {
      const sentence = fillTopic(pool[cursor++ % pool.length]!, topic);
      sentences.push(sentence);
      total += countWords(sentence);
    }
    result.push(sentences.join(" "));
  }
  return result;
}
