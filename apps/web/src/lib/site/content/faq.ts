export interface Faq {
  q: string;
  a: string;
}

/** Savol-javob sahifasi va FAQPage JSON-LD uchun yagona manba. Javoblar oddiy matn (havolasiz). */
export const FAQ: Faq[] = [
  {
    q: "AkademBot nima va u nima qiladi?",
    a: "AkademBot — oʻquvchi va talabalar uchun sunʼiy intellektga asoslangan yordamchi. U mavzu boʻyicha taqdimot, referat, mustaqil ish, insho va konspekt qoralamasini tayyorlab beradi. Xizmatdan Telegramdagi @OsonDarssBot orqali yoki saytda foydalanish mumkin.",
  },
  {
    q: "Taqdimot qancha vaqtda tayyor boʻladi?",
    a: "Odatda taqdimot 1–3 daqiqada tayyor boʻladi. Referat va mustaqil ish uchun 2–4 daqiqa ketadi. Aniq vaqt hajmga va hozirgi yuklamaga bogʻliq, lekin jarayon davomida natijani sahifada kuzatib turasiz.",
  },
  {
    q: "Taqdimotda nechta slayd boʻlishi mumkin?",
    a: "Slaydlar sonini 8 tadan 30 tagacha tanlash mumkin. Standart qiymat — 12 ta slayd. 7–10 daqiqalik chiqish uchun odatda 10–15 slayd yetarli.",
  },
  {
    q: "Qaysi tillarda ishlaydi?",
    a: "Matnni oʻzbek tilida (lotin, yangi alifbo va kirill yozuvida), rus va ingliz tillarida, shuningdek qoraqalpoq, tojik, qozoq va boshqa bir qancha tillarda yozish mumkin. Til har bir ishni boshlashda alohida tanlanadi.",
  },
  {
    q: "Tayyor ishni qaysi formatda yuklab olaman?",
    a: "Taqdimot PowerPoint (.pptx) formatida, referat va mustaqil ish Word (.docx) formatida beriladi. Mavjud boʻlsa, PDF variantini ham olish mumkin. Fayllarni istalgan kompyuter yoki telefonda ochib, oʻzingiz tahrirlaysiz.",
  },
  {
    q: "Birinchi ish haqiqatan bepulmi?",
    a: "Yangi foydalanuvchi uchun birinchi ish bepul beriladi: istalgan xizmatdan birini tanlab, toʻlovsiz sinab koʻrasiz. Ish bajarilib boʻlgach, bu imkoniyat ishlatilgan hisoblanadi, shartlarni ilovadagi bosh sahifada koʻrish mumkin.",
  },
  {
    q: "Xizmat qancha turadi?",
    a: "Narx ish turiga va hajmiga bogʻliq: taqdimot uchun bitta belgilangan narx bor, referat va mustaqil ish uchun bazaviy summa va qoʻshimcha betlar uchun kichik toʻlov olinadi. Joriy qiymatlar narxlar sahifasida yangilanib turadi.",
  },
  {
    q: "Balansni qanday toʻldiraman?",
    a: "Balansni ilovadagi «Balans» boʻlimida toʻldirasiz: tizim karta raqamini va aniq summani koʻrsatadi, toʻlov qabul qilingach mablagʻ avtomatik tushadi. Faqat tayyorlangan ish uchun pul yechiladi, obuna yoʻq.",
  },
  {
    q: "Ish muvaffaqiyatsiz tugasa pul qaytariladimi?",
    a: "Ha. Ish boshlanganda summa vaqtincha band qilinadi, ish xato bilan tugasa band qilingan mablagʻ balansga qaytariladi. Muvaffaqiyatli tugagan ish uchungina yechiladi.",
  },
  {
    q: "AI yozgan matnni oʻqituvchiga topshirsam boʻladimi?",
    a: "AkademBot tayyorlagan matn — qoralama. Uni oʻqib chiqish, faktlarni manba bilan solishtirish va oʻz fikringiz bilan boyitish kerak. Muassasangizning akademik halollik qoidalariga rioya qiling va ishni oʻzingiz himoya qila oladigan darajada tushunib oling.",
  },
  {
    q: "Matndagi faktlar toʻgʻrimi?",
    a: "Sunʼiy intellekt baʼzan xato qilishi yoki eskirgan maʼlumot berishi mumkin. Sanalar, ismlar, raqamlar va iqtiboslarni darslik yoki rasmiy manba bilan albatta tekshiring. Oʻz manba fayllaringizni yuklasangiz, matn shu materiallarga tayanadi.",
  },
  {
    q: "Oʻz fayllarimdan foydalanib referat yozdira olamanmi?",
    a: "Ha. Referat va mustaqil ish uchun PDF, DOCX yoki TXT formatidagi 5 tagacha manba faylini yuklash mumkin (har biri 20 MB gacha). Konspekt xizmatida esa fayl yuklab yoki matnni tashlab qisqa, oʻrtacha yoki batafsil xulosa olinadi.",
  },
  {
    q: "Taqdimot shablonlarini oʻzim tanlay olamanmi?",
    a: "Ha, ishni boshlashdan oldin tayyor shablonlar orasidan tanlaysiz. Shablonlar biznes, taʼlim, ilm-fan, minimal va ijodiy uslublarga boʻlingan, har birining namuna rasmlari shablonlar sahifasida koʻrinadi.",
  },
  {
    q: "Telegram bot va sayt oʻrtasida farq bormi?",
    a: "Imkoniyatlar bir xil: hisobingiz, balansingiz va tayyor ishlaringiz ikkalasida umumiy. Bot telefondan tez boshlash uchun qulay, sayt esa katta ekranda natijani koʻrib chiqish va tahrirlash uchun.",
  },
  {
    q: "Shaxsiy maʼlumotlarim va ishlarim xavfsizmi?",
    a: "Ishlaringiz faqat sizning hisobingizda saqlanadi va boshqa foydalanuvchilarga koʻrinmaydi. Hisobga Telegram orqali kirasiz, shuning uchun alohida parol eslab qolish shart emas.",
  },
  {
    q: "Qoʻllab-quvvatlash xizmatiga qanday murojaat qilaman?",
    a: "Ilovadagi «Yordam» boʻlimida yordam xizmatiga yozishingiz mumkin, javob shu yozishmada keladi. Muammo bilan birga ishning nomi yoki mavzusini yozsangiz, uni tezroq topib hal qilamiz.",
  },
];
