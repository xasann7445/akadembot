import type { PageContent } from "./types";

export const REFERAT: PageContent = {
  path: "/referat-yozish",
  metaTitle: "Referat yozish: reja, matn va titul varagʻi | AkademBot",
  metaDescription: "Referat mavzusini yozing — AI titul varagʻi, reja, boʻlimlar va xulosa bilan 5–40 betlik qoralamani tayyorlaydi. Word (.docx) formatida yuklab olasiz.",
  h1: "Referat yozish: reja, matn va rasmiylashtirish bir joyda",
  lead: "Referat — oʻqishdagi eng koʻp soʻraladigan topshiriqlardan biri. AkademBot mavzu boʻyicha titul varagʻi, reja, asosiy boʻlimlar, xulosa va adabiyotlar roʻyxati bilan tuzilmali qoralama tayyorlaydi, siz esa uni oʻzingizniki qilasiz.",
  sections: [
    {
      h2: "Referat nima va nimalardan iborat",
      paras: [
        "Referat — tanlangan mavzu boʻyicha bir nechta manbaga tayanib yozilgan qisqa ilmiy-axborot ishi. Uning vazifasi yangi kashfiyot qilish emas, balki mavzuni tushunganingizni, maʼlumotni tartibga sola olishingizni va xulosa chiqara bilishingizni koʻrsatishdir.",
        "Oʻzbekiston oliy taʼlim muassasalarida referat odatda quyidagi qismlardan tuziladi. Ularning har biri AkademBot qoralamasida mavjud boʻladi:",
      ],
      list: [
        "Titul varagʻi: vazirlik, oʻquv muassasasi, fan, mavzu, tayyorlagan talaba va tekshiradigan oʻqituvchi nomi, shahar va yil.",
        "Mundarija yoki reja: ishning boʻlimlari va ularning tartibi.",
        "Kirish: mavzuning dolzarbligi va ishning maqsadi.",
        "Asosiy qism: 2–4 ta boʻlim, ularning ichida kichik boʻlimlar.",
        "Xulosa: asosiy fikrlarning qisqa jamlanmasi.",
        "Foydalanilgan adabiyotlar roʻyxati.",
      ],
      after: [
        "Titul varagʻidagi maʼlumotlarni oʻzingiz kiritasiz: muassasa nomi, fan, shahar va ismingiz. Vazirlik qatori standart holatda toʻldirilgan, kerak boʻlmasa olib tashlash mumkin.",
      ],
    },
    {
      h2: "Referat yozish bosqichlari AkademBotda",
      list: [
        "Til va mavzuni tanlaysiz. Mavzu topolmasangiz, fan nomi boʻyicha taklif olasiz.",
        "Muassasa, fan, ism va oʻqituvchi nomini kiritasiz — ular titul varagʻiga yoziladi.",
        "Hajmni belgilaysiz: 5 betdan 40 betgacha. Koʻpchilik oʻqituvchilar 10–20 bet soʻraydi.",
        "Rejani tanlaysiz: AI tuzsin yoki oʻqituvchi bergan rejani oʻzingiz yozing.",
        "Xohlasangiz, oʻz manba fayllaringizni (PDF, DOCX, TXT; 5 tagacha) yuklaysiz — matn shu materiallarga tayanadi.",
        "Hujjat shablonini tanlab, ishni boshlaysiz. Odatda 2–4 daqiqada tayyor boʻladi.",
      ],
      ordered: true,
      after: [
        "Natija Word (.docx) fayli sifatida yuklab olinadi. Word faylini oʻzingiz tahrirlashingiz, sahifa raqamlarini sozlashingiz va universitet talab qilgan shakldagi shriftga oʻtkazishingiz mumkin. Server imkon bergan hollarda PDF variantini ham tayyorlash mumkin.",
      ],
    },
    {
      h2: "Reja tuzish: nima uchun bu eng muhim qadam",
      paras: [
        "Yaxshi referat yaxshi rejadan boshlanadi. Reja boʻlimlarning mantiqiy ketma-ketligini belgilaydi: avval tushunchalar va tarixi, keyin asosiy qism, oxirida amaliy ahamiyat va xulosa. Agar reja zaif boʻlsa, hatto chiroyli yozilgan matn ham tarqoq taassurot qoldiradi.",
        "AkademBot mavzuga mos reja taklif qiladi, lekin ixtiyoriy variant ham bor: oʻqituvchi tayyor reja bergan boʻlsa, uni har bir bandini yangi qatordan yozib kiritasiz va matn aynan shu tuzilma boʻyicha yoziladi. Namuna uchun [referat rejasi namunasi](/blog/referat-rejasi-namunasi) maqolasiga qarang.",
      ],
    },
    {
      h2: "Qoralamani oʻzingizniki qilish",
      paras: [
        "AI yozgan matn yaxshi boshlangʻich nuqta, lekin tayyor topshiriq emas. Oʻqituvchi koʻpincha ishni oʻzingiz tushunganingizni tekshiradi, shuning uchun quyidagilarni qiling:",
      ],
      list: [
        "Matnni toʻliq oʻqib chiqing va tushunmagan joylaringizni aniqlashtiring.",
        "Sanalar, ismlar, statistik raqamlar va iqtiboslarni ishonchli manba (darslik, rasmiy sayt, maqola) bilan solishtiring.",
        "Oʻz misollaringiz, mahalliy maʼlumotlar yoki shaxsiy kuzatuvingizni qoʻshing.",
        "Adabiyotlar roʻyxatidagi manbalar haqiqatan mavjudligini tekshiring va faqat oʻqiganlaringizni qoldiring.",
        "Oxirida imlo va uslubni qayta koʻrib chiqing, kerak boʻlsa gaplarni oʻz soʻzlaringiz bilan qayta yozing.",
      ],
      after: [
        "Bu odat nafaqat yaxshi baho olishga, balki mavzuni haqiqatan oʻzlashtirishga yordam beradi. Oʻqish jarayonida eng muhim boʻlgan narsa ham shu.",
      ],
    },
    {
      h2: "Referat va mustaqil ish: farq nimada",
      paras: [
        "Ikkala ish ham yozma topshiriq, lekin maqsadi biroz boshqacha. Referat odatda mavjud manbalardan maʼlumotni umumlashtirib beradi, mustaqil ish esa koʻproq amaliy yoki tahliliy boʻladi: masala yechish, misollar yigʻish, mavzuni oʻzingiz tahlil qilish. Farqlar haqida [mustaqil ish sahifasida](/mustaqil-ish) batafsil yozilgan.",
        "AkademBot ikkalasi uchun ham bir xil qulay jarayon beradi, shuning uchun topshiriq nomi qanday atalishidan qatʼiy nazar, oʻqituvchi talabiga mosini tanlang.",
      ],
    },
    {
      h2: "Rasmiylashtirish boʻyicha qisqa eslatma",
      paras: [
        "Referatni topshirishdan oldin muassasangizning uslubiy talablarini tekshiring: shrift turi va oʻlchami, satr oraligʻi, sahifa chekkalari, sahifa raqamlari va adabiyotlarni keltirish shakli kafedradan kafedraga farq qiladi. Word fayli bu sozlamalarni bir necha bosishda oʻzgartirishga imkon beradi, shuning uchun talablar maʼlum boʻlgach, matnni shunga moslab chiqing. Titul varagʻidagi nom va sanalarni ham qayta tekshiring.",
      ],
    },
    {
      h2: "Narx va hajm",
      paras: [
        "Referat narxi bazaviy hajmga bogʻliq, undan koʻp betlar uchun har bir qoʻshimcha bet uchun kichik qoʻshimcha toʻlov olinadi. Aniq summalar admin tomonidan yangilanib turadi, shuning uchun hozirgi narxni [narxlar sahifasidan](/narxlar) koʻring. Yangi foydalanuvchining birinchi ishi bepul boʻlishi mumkin.",
        "Slaydlar bilan himoyaga chiqmoqchi boʻlsangiz, shu mavzuning oʻzidan [taqdimot tayyorlash](/taqdimot-tayyorlash) ham mumkin.",
      ],
    },
  ],
  related: ["/", "/mustaqil-ish", "/taqdimot-tayyorlash", "/narxlar", "/savol-javob", "/blog"],
  ctaTitle: "Referat qoralamasini boshlang",
  ctaText: "Mavzu va fan nomini yozing — titul varagʻi, reja va matn bilan tayyor ishni bir necha daqiqada oling.",
};

export const MUSTAQIL: PageContent = {
  path: "/mustaqil-ish",
  metaTitle: "Mustaqil ish yozish: tuzilma va qoralama | AkademBot",
  metaDescription: "Mustaqil ish nima va qanday yoziladi? Mavzu va hajmni kiriting — AkademBot tuzilmali qoralama tayyorlaydi. Word formatida yuklab olinadi.",
  h1: "Mustaqil ish yozish: tuzilma, hajm va tayyor qoralama",
  lead: "Mustaqil ish talabadan oʻzi izlanib, tahlil qilib, tartibli yozishni talab qiladi. AkademBot mavzu va fan boʻyicha tuzilmali qoralama tayyorlaydi, siz esa unga oʻz izlanishingiz va xulosangizni qoʻshib, ishni yakunlaysiz.",
  sections: [
    {
      h2: "Mustaqil ish nima",
      paras: [
        "Mustaqil ish — oliy va oʻrta maxsus taʼlimda talaba oʻqituvchi bevosita yordamisiz, oʻz kuchi bilan bajaradigan topshiriq. U fan dasturida alohida soatlar bilan belgilanadi va odatda yozma ish, masala yechish, taqdimot yoki amaliy loyiha shaklida boʻladi. Mustaqil ishning mohiyati — mavzuni oʻzingiz topib oʻrganish, maʼlumotni tanlash va fikringizni asoslash.",
        "Amalda koʻp talabalar bu topshiriqni kechiktiradi, chunki bunga bir vaqtning oʻzida bir nechta fandan ish yigʻiladi. Aynan shunday paytda tuzilmali qoralama katta yordam beradi: boʻsh varaqqa qarab qolish oʻrniga tayyor reja va matn bilan ishlay boshlaysiz.",
      ],
    },
    {
      h2: "Odatiy tuzilma",
      paras: [
        "Talablar muassasa va fanga qarab farq qiladi, lekin koʻpchilik mustaqil ishlar quyidagi tuzilmaga amal qiladi:",
      ],
      list: [
        "Titul varagʻi: muassasa, fan, mavzu, talaba va oʻqituvchi.",
        "Kirish: mavzuning ahamiyati va ishning maqsadi.",
        "Nazariy qism: asosiy tushunchalar, taʼriflar, tarixiy maʼlumot.",
        "Tahliliy yoki amaliy qism: misollar, taqqoslash, hisob-kitob yoki kuzatuvlar.",
        "Xulosa: topilgan asosiy natijalar va oʻz fikringiz.",
        "Adabiyotlar roʻyxati.",
      ],
      after: [
        "AkademBot shu tuzilmaga amal qiluvchi hujjat yaratadi. Bu tuzilma [referat yozish](/referat-yozish) bilan oʻxshash, shuning uchun hajm va rejani tanlash jarayoni ham bir xil.",
      ],
    },
    {
      h2: "Qanday tayyorlanadi",
      list: [
        "Botni oching yoki saytga kiring va «Mustaqil ish» yoʻnalishini tanlang.",
        "Til, mavzu, fan, muassasa, ismingiz va oʻqituvchi nomini kiriting.",
        "Hajmni belgilang: 5 betdan 40 betgacha.",
        "Rejani AI tuzishiga qoldiring yoki oʻqituvchi bergan rejani kiriting.",
        "Agar darslik yoki maqola fayllari boʻlsa, ularni yuklang: matn shu manbalarga tayanadi.",
        "Ishni boshlang, 2–4 daqiqadan soʻng Word faylini yuklab oling.",
      ],
      ordered: true,
    },
    {
      h2: "Mustaqil ishni yaxshi bajarish sirlari",
      subs: [
        {
          h3: "Mavzuni toraytiring",
          paras: ["Keng mavzu yuzaki matn beradi. «Iqtisodiyot» oʻrniga «Kichik biznesni qoʻllab-quvvatlash chora-tadbirlari» kabi aniq yoʻnalish tanlasangiz, ishda chuqurlik va aniq misollar paydo boʻladi."],
        },
        {
          h3: "Manbalarni oʻzingiz tanlang",
          paras: ["Darslik, ilmiy maqola yoki rasmiy statistika faylini yuklab, AI ni shu materiallarga tayantirish mumkin. Shunda matn tasodifiy umumiy gaplardan emas, siz ishongan manbalardan olinadi."],
        },
        {
          h3: "Oʻz xulosangizni yozing",
          paras: ["Mustaqil ishning eng qimmatli qismi — sizning shaxsiy fikringiz. Qoralamaga yakunda 3–4 ta oʻz gapingizni qoʻshing: nimani yangi bildingiz, qaysi fikrga qoʻshilasiz yoki qoʻshilmaysiz."],
        },
        {
          h3: "Rasmiylashtirishni tekshiring",
          paras: ["Muassasangiz shrift, oraliq va chekka boʻyicha alohida talab qoʻyishi mumkin. Word fayli bu sozlamalarni bir necha bosishda moslashga imkon beradi."],
        },
      ],
    },
    {
      h2: "Manbalar bilan ishlash",
      paras: [
        "Mustaqil ishning sifati koʻp jihatdan manbalarga bogʻliq. Ishonchli manbalar: darsliklar va oʻquv qoʻllanmalar, ilmiy jurnallardagi maqolalar, rasmiy statistika (davlat qoʻmitalari va vazirliklar saytlari), nufuzli ensiklopediyalar. Nomaʼlum muallifning anonim bloglari yoki tekshirilmagan forum yozuvlariga tayanmang.",
        "Manbani oʻqiyotganda asosiy fikr, aniq raqam yoki taʼrifni darrov yozib qoʻying va qayerdan olganingizni belgilang. Shunda adabiyotlar roʻyxatini tuzish va iqtibosni tekshirish ancha oson boʻladi. Agar bir nechta manba bir-biriga zid boʻlsa, buni yashirmang: mustaqil ishda ikkala fikrni keltirib, oʻz xulosangizni asoslash eng yaxshi koʻrsatkichlardan biri.",
      ],
    },
    {
      h2: "Halollik va masʼuliyat haqida",
      paras: [
        "Sunʼiy intellekt yordamchi vosita, uni oʻqituvchi talablariga zid ravishda ishlatmang. Koʻp muassasalarda ish mazmunini himoya qilish, savollarga javob berish soʻraladi. Shuning uchun matnni oʻqib, tushunib chiqing va oʻzingizniki qiling. Qoralamadagi faktlar, ayniqsa raqam va sanalar, albatta tekshirilishi kerak.",
        "Batafsil ish uslubi va misollar uchun [mustaqil ish nima va qanday yoziladi](/blog/mustaqil-ish-nima-va-qanday-yoziladi) maqolasini oʻqing.",
      ],
    },
    {
      h2: "Mustaqil ishni taqdimot bilan birga topshirish",
      paras: [
        "Koʻp fanlarda mustaqil ish yozma ish bilan cheklanmaydi: oʻqituvchi qisqa chiqish yoki himoya ham soʻraydi. Bunday holda bir mavzuning oʻzidan ham matn, ham slaydlar tayyorlash vaqtni tejaydi. Avval yozma ishni yakunlaysiz, keyin uning asosiy fikrlarini [taqdimot](/taqdimot-tayyorlash) shaklida 8–12 slaydga jamlaysiz. Slaydlarda ishning maqsadi, asosiy natijalar va xulosa boʻlishi kifoya.",
        "Shunday yondashuvda taqdimot va yozma ish bir-biriga zid kelmaydi, himoya paytida esa savolga javob berish ham yengillashadi: har bir slaydning ortida oʻzingiz yozgan va tushungan matn turadi.",
      ],
    },
    {
      h2: "Narx",
      paras: [
        "Mustaqil ish narxi referat bilan bir xil formula asosida hisoblanadi: bazaviy hajm uchun belgilangan summa va undan ortiq har bir bet uchun qoʻshimcha. Joriy qiymatlar [narxlar sahifasida](/narxlar) koʻrsatilgan. Sinab koʻrmoqchi boʻlsangiz, birinchi ish bepul boʻlishi mumkin. Ish bajarilmasa, band qilingan mablagʻ qaytariladi.",
      ],
    },
  ],
  related: ["/", "/referat-yozish", "/taqdimot-tayyorlash", "/narxlar", "/savol-javob", "/blog"],
  ctaTitle: "Mustaqil ishni boshlang",
  ctaText: "Fan va mavzuni yozing — tuzilmali qoralamani bir necha daqiqada oling va oʻz fikringiz bilan boyiting.",
};
