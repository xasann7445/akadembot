import type { Section } from "./types";

/** /narxlar: jadvaldan oldingi va keyingi matnlar (aniq summalar katalogdan olinadi). */
export const NARXLAR_INTRO: Section[] = [
  {
    h2: "Narx qanday shakllanadi",
    paras: [
      "AkademBotda obuna yoʻq va oylik toʻlov yoʻq. Siz balansni toʻldirasiz, har bir ish uchun esa faqat shu ishning narxi yechiladi. Narx ish boshlanishidan oldin koʻrinadi, shuning uchun kutilmagan xarajatlar boʻlmaydi.",
      "Narx xizmat turiga va hajmga bogʻliq. Taqdimot uchun bitta belgilangan summa bor: slaydlar soni oʻzgarsa ham narx oʻzgarmaydi. Referat va mustaqil ish uchun bazaviy hajm bor, undan koʻp betlar uchun har bir qoʻshimcha bet kichik summa bilan hisoblanadi. Insho narxi soʻzlar soniga, konspekt narxi esa tanlangan batafsillik darajasiga bogʻliq.",
    ],
  },
];

export const NARXLAR_AFTER: Section[] = [
  {
    h2: "Birinchi ish bepul",
    paras: [
      "Xizmatni sinab koʻrish uchun yangi foydalanuvchining birinchi ishi bepul boʻladi: istalgan xizmatdan birini tanlaysiz va toʻlov olinmaydi. Bu imkoniyatdan bir marta foydalanish mumkin. Taqdimot yoki referat qanday chiqishini oldindan koʻrish uchun eng yaxshi yoʻl.",
    ],
  },
  {
    h2: "Pul qachon yechiladi va qachon qaytariladi",
    list: [
      "Ishni boshlaganingizda summa balansda vaqtincha band qilinadi.",
      "Ish muvaffaqiyatli tugasa, summa yechiladi va fayl tayyor boʻladi.",
      "Ish xato bilan tugasa, band qilingan summa balansga qaytariladi.",
      "Balans yetarli boʻlmasa, ish boshlanmaydi va avval balansni toʻldirishni taklif qiladi.",
    ],
  },
  {
    h2: "Balansni toʻldirish",
    paras: [
      "Balansni ilovadagi «Balans» boʻlimida toʻldirasiz. Tizim karta raqamini va aniq summani koʻrsatadi, toʻlov qabul qilingandan keyin mablagʻ balansda paydo boʻladi. Kichik summadan boshlash mumkin: bitta taqdimot uchun kerakli miqdorni oʻzingiz tanlaysiz.",
      "Doʻstlaringizni taklif qilsangiz, referal dasturi orqali bonus olish imkoniyati ham bor. Shartlar ilovaning «Referal» boʻlimida koʻrsatilgan.",
    ],
  },
  {
    h2: "Narxlar nima uchun oʻzgarishi mumkin",
    paras: [
      "Narxlar admin tomonidan yangilab turiladi: sunʼiy intellekt xizmatlari xarajati, talab va yangi imkoniyatlar hisobga olinadi. Shuning uchun bu sahifadagi jadval doim joriy qiymatlarni koʻrsatadi. Ish boshlashdan oldin ilova aniq summani koʻrsatadi va siz uni tasdiqlaysiz, tasdiqdan keyin summa oʻzgarmaydi.",
    ],
  },
  {
    h2: "Pulni tejash uchun maslahatlar",
    list: [
      "Avval qisqa taqdimot yoki kichik hajmni sinab koʻring, natija yoqsa, katta ishga oʻting.",
      "Hajmni topshiriq talabiga moslang: ortiqcha betlar uchun ortiqcha toʻlamaysiz.",
      "Mavzuni aniq yozing: noaniq mavzu uchun qayta yaratish kerak boʻlishi mumkin.",
      "Birinchi bepul ishni eng qimmat xizmatga sarflang: u bir marta beriladi.",
    ],
  },
  {
    h2: "Qaysi xizmat qancha vaqt oladi",
    paras: [
      "Narx bilan birga vaqt ham muhim. Odatda taqdimot 1–3 daqiqada, insho va konspekt 1–2 daqiqada, referat va mustaqil ish esa 2–4 daqiqada tayyor boʻladi. Hajm katta boʻlsa, biroz koʻproq vaqt ketishi mumkin. Xizmatlarning batafsil tavsifi: [taqdimot tayyorlash](/taqdimot-tayyorlash), [referat yozish](/referat-yozish) va [mustaqil ish](/mustaqil-ish).",
      "Savollaringiz boʻlsa, [savol-javob](/savol-javob) sahifasiga qarang yoki botda yordam xizmatiga yozing.",
    ],
  },
];

export const SHABLONLAR_INTRO: Section[] = [
  {
    h2: "Shablon nima va nega muhim",
    paras: [
      "Shablon — taqdimotning tayyor koʻrinishi: ranglar, shriftlar, fon bezaklari va slaydlarning joylashuvi. Yaxshi tanlangan shablon matnni oʻqishni yengillashtiradi, tomoshabin diqqatini toʻgʻri joyga qaratadi va ishga professional koʻrinish beradi. Notoʻgʻri tanlangani esa, aksincha, eng yaxshi mazmunni ham yoʻqotib qoʻyishi mumkin.",
      "AkademBot shablonlari faqat «rasm» emas: AI tayyorlagan matn tanlangan dizaynning xavfsiz hududi va shriftlariga moslab joylashtiriladi, shuning uchun matn bezakka tegib ketmaydi yoki chekkadan chiqib ketmaydi. Slayd turlari ham dizayn uslubiga mos tanlanadi.",
    ],
  },
  {
    h2: "Qaysi shablonni qachon tanlash kerak",
    list: [
      "Biznes: loyiha, hisobot va gʻoya taqdimotlari uchun. Aniq chiziqlar va jiddiy ranglar.",
      "Taʼlim: dars, doklad va ochiq dars uchun. Tushunarli, ochiq va oʻqish oson dizayn.",
      "Ilm-fan: kurs ishi, seminar va himoya uchun. Maʼlumot va diagrammalar uchun joy koʻp, ranglar sokin.",
      "Minimal: matn va rasm asosiy boʻlgan taqdimotlar uchun. Ortiqcha bezaksiz, toza koʻrinish.",
      "Ijodiy: tanlov, bolalar tadbiri va yorqin gʻoyalar uchun. Rang-barang va jonli.",
    ],
    after: [
      "Shablonni mavzuga qarab tanlash kerak: jiddiy iqtisodiy mavzuga multfilm uslubidagi dizayn mos kelmaydi, bolalar uchun doklad esa rasmiy kulrang dizaynda zerikarli chiqadi. Tanlashda yana bir qoida: matn va fon kontrasti yetarlimi, uzoqdan ham oʻqiladimi.",
    ],
  },
  {
    h2: "Yaxshi shablonning belgilari",
    paras: [
      "Shablonni tanlashda birinchi taassurotga ishonish mumkin, lekin bir nechta aniq belgini ham tekshirgan maʼqul. Birinchisi — kontrast: matn fon ustida aniq koʻrinishi kerak, ayniqsa, proyektor yoki katta ekranda. Ikkinchisi — shriftlar: ular oʻqilishi oson va sarlavha bilan oddiy matn oʻrtasida aniq farq boʻlishi lozim.",
      "Uchinchisi — slaydlarning xilma-xilligi. Yaxshi shablon faqat «sarlavha va matn» maketidan iborat emas: unda titul, reja, kartalar, taqqoslash, jadval va raqamli koʻrsatkichlar uchun alohida koʻrinishlar boʻladi. AkademBot mavzuga qarab shu turlardan foydalanadi, shuning uchun tayyor taqdimot bir xil va zerikarli koʻrinmaydi.",
      "Toʻrtinchisi — boʻsh joy. Slaydlar zich boʻlmasligi, matn atrofida nafas olish uchun joy qolishi kerak. Shablon sahifasidagi namuna rasmlarga qarab, shu belgilar mavjudligini oldindan baholash mumkin.",
    ],
  },
  {
    h2: "Mavzu va auditoriyaga qarab tanlash",
    paras: [
      "Bir xil mavzu turli auditoriyaga turlicha taqdim etiladi. Maktab oʻquvchilari va yosh bolalar yorqin ranglar, yirik rasmlar va qisqa matnni yaxshi qabul qiladi. Talabalar va ilmiy kengash oldida esa sokin ranglar, aniq tuzilma va maʼlumotga boy slaydlar ishonchliroq koʻrinadi. Ish uchrashuvida yoki loyiha himoyasida biznes uslubi mos.",
      "Agar ikkilansangiz, minimal shablonni tanlang: u deyarli har qanday mavzuga mos tushadi va mazmunni ortiqcha bezak bilan bosib qoʻymaydi. Keyin zarur boʻlsa, boshqa dizaynni sinab koʻrish mumkin.",
    ],
  },
  {
    h2: "Shablon va slaydlar soni",
    paras: [
      "Dizayn tanlashga slaydlar soni ham taʼsir qiladi. 8–10 slaydli qisqa chiqish uchun oddiy, bezaksiz shablon yetarli: tomoshabin dizaynga emas, gapingizga eʼtibor beradi. 20–30 slaydli uzun taqdimotda esa bir xil koʻrinish charchatishi mumkin, shuning uchun slayd turlari xilma-xil boʻlgan, rang va maketlar bilan oʻynaydigan shablon yaxshiroq.",
      "Yana bir qoida: shablonni mavzu boʻyicha emas, chiqish joyi boʻyicha ham oʻylab koʻring. Yorugʻ xonada och fonli shablon yaxshi koʻrinadi, qorongʻi zal va proyektor uchun esa toʻq fon va och matn qulayroq boʻlishi mumkin.",
    ],
  },
  {
    h2: "Shablon bilan ishlash tartibi",
    list: [
      "Pastdagi roʻyxatdan koʻrinishi yoqqan shablonni oching va namunalarni koʻring.",
      "Botda yoki saytda taqdimot yaratishni boshlang.",
      "Soʻnggi qadamlardan birida shu shablonni tanlang.",
      "Tayyor taqdimotni olgach, kerak boʻlsa shablonni boshqasiga almashtirib koʻrish mumkin.",
    ],
    ordered: true,
    after: [
      "Taqdimot yaratish jarayoni haqida [taqdimot tayyorlash](/taqdimot-tayyorlash) sahifasida batafsil yozilgan, dizayn maslahatlari esa [chiroyli taqdimot](/blog/taqdimotni-qanday-chiroyli-qilish) maqolasida.",
    ],
  },
];

export const BLOG_INTRO: Section[] = [
  {
    h2: "Blog haqida",
    paras: [
      "Bu blogda oʻqish va oʻquv ishlari haqida amaliy maslahatlar jamlangan: taqdimotni chiroyli qilish, referat rejasini tuzish, mustaqil ishni yozish va maktab uchun mavzular tanlash. Maqolalar oddiy tilda yozilgan va darhol qoʻllash mumkin boʻlgan qoidalarga asoslangan.",
      "Maqolalarni AI yordamchi bilan birga ishlatish mumkin: avval maslahatlar orqali ishning tuzilmasini tushunasiz, keyin [AkademBot](/) orqali qoralama tayyorlab, oʻzingizniki qilasiz. Bu yondashuv ham vaqtni tejaydi, ham sifatni oshiradi.",
    ],
  },
  {
    h2: "Maqolalarni qanday tayyorlaymiz",
    paras: [
      "Har bir maqola oʻquvchi va talabalar duch keladigan real vaziyatga asoslanadi: topshiriq berilgan, vaqt oz, nimadan boshlashni bilmaysiz. Maqolalar umumiy nasihat emas, balki aniq qadamlar, namunalar va nazorat roʻyxatlaridan iborat boʻlishi uchun yozilgan. Har birida amalda sinab koʻrish mumkin boʻlgan kamida bitta tayyor misol bor.",
      "Maslahatlar har qanday vositaga mos: siz taqdimotni qoʻlda ham, onlayn muharrirda ham, sunʼiy intellekt yordamida ham tayyorlashingiz mumkin. Dizayn qoidalari, reja tuzish mantiqi va ishni rasmiylashtirish tamoyillari oʻzgarmaydi. Shu sababli maqolalarni oʻqigan har bir kishi, AkademBotdan foydalanmasa ham, oʻz ishini yaxshilab oladi.",
      "Takliflaringiz yoki yoritilishi kerak boʻlgan mavzular boʻlsa, botdagi yordam xizmatiga yozing: eng koʻp soʻralgan savollar asosida yangi maqolalar tayyorlab boramiz.",
    ],
  },
  {
    h2: "Taqdimot, referat va mustaqil ish: umumiy tamoyil",
    paras: [
      "Uchala topshiriq turi ham bir xil mantiqqa tayanadi: avval maqsad va auditoriyani aniqlash, keyin tuzilmani tuzish, shundan soʻng mazmunni yozish va oxirida rasmiylashtirish. Koʻpchilik teskari yoʻldan boradi: darrov slayd yoki matn yozishga oʻtadi, tuzilma esa keyin muammo boʻlib chiqadi. Maqolalarimizda bu tartib qayta-qayta koʻrsatiladi.",
      "Ikkinchi umumiy tamoyil — oʻz ovozingizni saqlash. Qanday vosita yoki qoralama bilan ishlamang, yakuniy ish sizning fikringiz, misollaringiz va xulosangizni oʻz ichiga olishi kerak. Faqat shundagina ish oʻqituvchi va tomoshabin uchun ishonchli, siz uchun esa foydali boʻladi.",
    ],
  },
  {
    h2: "Maqolalardan qanday foydalanish",
    paras: [
      "Maqolani boshidan oxirigacha oʻqish shart emas: har bir sarlavha alohida mavzuni yoritadi, shuning uchun kerakli boʻlimni topib, darhol qoʻllash mumkin. Eng foydali odat — oxiridagi nazorat roʻyxati yoki qisqa xulosani oʻz ishingizga yoʻl-yoʻriq sifatida ishlatish. Maqolalar ichidagi havolalar bilan bogʻliq mavzularga oʻtishingiz va xizmat imkoniyatlari bilan tanishishingiz mumkin.",
    ],
  },
  {
    h2: "Blog kimlar uchun",
    paras: [
      "Maqolalar maktab oʻquvchilari, kollej va universitet talabalari hamda oʻz darslari uchun material tayyorlaydigan oʻqituvchilarga moʻljallangan. Tilni imkon qadar sodda saqlashga, murakkab atamalarni esa misollar bilan izohlashga harakat qilamiz. Har bir maqolaning oxirida bevosita amaliy qadam yoki nazorat roʻyxati beriladi.",
    ],
  },
  {
    h2: "Qaysi maqoladan boshlash kerak",
    list: [
      "Taqdimot tayyorlayotgan boʻlsangiz — dizayn va tuzilma haqidagi maqoladan boshlang.",
      "Referat topshirigʻi olgan boʻlsangiz — avval reja namunasini koʻring.",
      "Mustaqil ish haqida aniq tasavvur yoʻq boʻlsa — tushuncha va qadamlar maqolasini oʻqing.",
      "Kompyuterda PowerPoint yoʻq boʻlsa — muqobil usullar maqolasi sizga kerak.",
      "Mavzu topolmayotgan maktab oʻquvchilari uchun — mavzular roʻyxati tayyor.",
    ],
    after: [
      "Yangi maqolalar vaqti-vaqti bilan qoʻshib boriladi. Xizmat imkoniyatlari bilan [taqdimot tayyorlash](/taqdimot-tayyorlash), [referat yozish](/referat-yozish) va [narxlar](/narxlar) sahifalarida tanishing.",
    ],
  },
];

/** Shablon sahifasi uchun uslub (kategoriya) boʻyicha matnlar. Nomi va tavsifi esa bazadan. */
export const CATEGORY_TEXT: Record<string, { label: string; who: string; when: string[]; tips: string[] }> = {
  business: {
    label: "Biznes",
    who: "Loyiha, gʻoya yoki hisobotni jiddiy va ishonchli koʻrsatish kerak boʻlganda mos keladi.",
    when: ["startap yoki gʻoya taqdimoti", "yillik yoki oylik hisobot", "mijozga takliflar", "kurs loyihasi himoyasi"],
    tips: ["raqamlarni katta shriftda alohida koʻrsating", "har bir slaydda bitta xulosa yozing", "taqqoslash va jadval slaydlaridan foydalaning"],
  },
  education: {
    label: "Taʼlim",
    who: "Dars dokladi, ochiq dars va oʻquv materiallari uchun: tushunarli, ochiq va oʻqish oson uslub.",
    when: ["maktab dokladi", "ochiq dars", "oʻquv seminari", "mavzu boʻyicha qisqa maʼruza"],
    tips: ["mavzuni 3–4 asosiy fikrga boʻling", "oxirida savollar yoki xulosa slaydi qoʻying", "murakkab tushunchani misol bilan tushuntiring"],
  },
  science: {
    label: "Ilm-fan",
    who: "Ilmiy ish, seminar va himoya uchun: maʼlumot koʻp joylashadigan, sokin va rasmiy dizayn.",
    when: ["kurs yoki diplom ishi himoyasi", "ilmiy konferensiya", "tadqiqot natijalari taqdimoti", "laboratoriya hisoboti"],
    tips: ["maqsad, usul va natijani alohida slaydlarga ajrating", "diagramma va jadvalga sarlavha yozing", "manbalar slaydini oxirida qoldiring"],
  },
  minimal: {
    label: "Minimal",
    who: "Ortiqcha bezaksiz, toza va zamonaviy: matn va asosiy fikr birinchi oʻrinda turishi kerak boʻlganda.",
    when: ["qisqa va aniq chiqish", "shaxsiy loyiha", "rasm asosidagi taqdimot", "uchrashuv yoki onlayn dars"],
    tips: ["slaydda matnni imkon qadar qisqa saqlang", "boʻsh joydan qoʻrqmang: u eʼtiborni jamlaydi", "bitta katta rasm bir nechta kichigidan yaxshi"],
  },
  creative: {
    label: "Ijodiy",
    who: "Yorqin, jonli va eʼtiborni tortadigan: tanlov, bolalar tadbirlari va gʻoyaviy chiqishlar uchun.",
    when: ["ijodiy tanlov", "bolalar yoki yoshlar tadbiri", "sayohat yoki mavzuli taqdimot", "yangi gʻoya taqdimoti"],
    tips: ["yorqin ranglarni meʼyorida ishlating", "matn va fon kontrastini tekshiring", "bitta slaydga bitta qiziqarli fakt joylashtiring"],
  },
};
