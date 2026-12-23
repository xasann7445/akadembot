import type { Section } from "./types";

export interface Post {
  slug: string;
  title: string;
  metaTitle: string;
  metaDescription: string;
  excerpt: string;
  date: string;
  readMinutes: number;
  lead: string;
  sections: Section[];
  related: string[];
}

export const POSTS: Post[] = [
  {
    slug: "taqdimotni-qanday-chiroyli-qilish",
    title: "Taqdimotni qanday chiroyli qilish",
    metaTitle: "Taqdimotni qanday chiroyli qilish: maslahatlar | AkademBot",
    metaDescription: "Chiroyli taqdimot sirlari: slaydlar soni, ranglar, shrift, rasm va matn miqdori. Oddiy qoidalar bilan sifatli taqdimot tayyorlang.",
    excerpt: "Slaydlar soni, ranglar, shrift va matn miqdori haqida oddiy qoidalar: dizayner boʻlmasdan ham chiroyli taqdimot qilish mumkin.",
    date: "2026-12-10",
    readMinutes: 6,
    lead: "Chiroyli taqdimot murakkab dasturlar yoki badiiy didni talab qilmaydi. Bir necha oddiy qoidaga amal qilsangiz, oddiy slaydlar ham toza, tushunarli va professional koʻrinadi. Quyida eng muhim tamoyillar toʻplangan.",
    sections: [
      {
        h2: "Bitta slayd — bitta fikr",
        paras: [
          "Eng katta xato — bitta slaydga hamma narsani sigʻdirishga urinish. Tomoshabin slaydga qarab oʻqiy boshlasa, sizni eshitmay qoʻyadi. Qoida oddiy: har bir slayd faqat bitta asosiy fikrni yetkazsin. Agar bitta slaydda ikkita mustaqil gʻoya boʻlsa, uni ikkiga boʻling.",
          "Sarlavhani toʻliq gap shaklida yozish ham yordam beradi. «Iqlim» oʻrniga «Iqlim oʻzgarishi qishloq xoʻjaligiga taʼsir qilmoqda» desangiz, slaydning mazmuni sarlavhaning oʻzidanoq tushunarli boʻladi.",
        ],
      },
      {
        h2: "Matnni kamaytiring",
        paras: [
          "Slaydda toʻliq paragraflar boʻlmasligi kerak. Amaliy chegara: slaydda 3–5 ta qisqa band, har biri bir qatorga yaqin. Tafsilotlarni siz ogʻzaki aytasiz, slayd esa faqat tayanch nuqtalar vazifasini bajaradi.",
          "Agar slayd matn bilan toʻlib ketgan boʻlsa, quyidagilarni sinab koʻring:",
        ],
        list: [
          "Gaplarni kalit soʻzlarga aylantiring.",
          "Uzun roʻyxatni ikkita slaydga boʻling.",
          "Raqamlarni katta shriftda alohida koʻrsating.",
          "Murakkab tushunchani sodda diagramma yoki jadval bilan almashtiring.",
        ],
      },
      {
        h2: "Ranglar va shrift",
        paras: [
          "Eng yaxshi taqdimotlar ikki-uch rangdan foydalanadi: bitta asosiy, bitta urgʻu rangi va fon uchun neytral rang. Ranglar juda koʻp boʻlsa, koʻz charchaydi va muhim narsa yoʻqoladi.",
          "Matn va fon oʻrtasidagi kontrast yetarli boʻlishi shart. Oq fonda och kulrang matn zalning orqa qatoridan koʻrinmaydi. Qorongʻi fon ustida och matn esa proyektorda yaxshi ishlaydi, lekin uni kunduzi yorugʻ xonada sinab koʻring.",
          "Shrift boʻyicha: bitta, ayrim hollarda ikkita shrift oilasi yetadi. Matn kamida 24 punkt, sarlavha 32–44 punkt boʻlsin. Bezakli yoki yozma shriftlar oʻqishni qiyinlashtiradi.",
        ],
      },
      {
        h2: "Rasm va diagrammalar",
        paras: [
          "Yaxshi rasm minglab soʻzdan koʻra tez tushuntiradi, yomon rasm esa taqdimotni buzadi. Past sifatli, siqilgan yoki uzoq mavzuga aloqasi yoʻq rasmlardan voz keching. Bitta katta aniq rasm uchta kichik tasodifiy rasmdan yaxshi.",
          "Maʼlumotni diagramma bilan koʻrsatishda eng oddiy turni tanlang: vaqt boʻyicha oʻzgarish uchun chiziqli grafik, qismlarni taqqoslash uchun ustunli diagramma. Har bir diagrammaga sarlavha va asosiy xulosani yozing: «2020 yildan beri 40 foizga oʻsdi».",
        ],
      },
      {
        h2: "Tuzilma: boshlanishi, oʻrtasi va oxiri",
        paras: [
          "Eshituvchi yoʻlni bilsa, tinchroq tinglaydi. Shuning uchun taqdimotni uch qismga boʻling. Boshida mavzu va nega muhimligini ayting, oʻrtada 3–4 ta asosiy fikrni ochib bering, oxirida qisqa xulosa va chaqiriq yoki savollarga taklif qoʻying.",
          "Slaydlar sonini chiqish vaqtiga moslang. Taxminiy qoida: bir slaydga bir daqiqa. Yetti daqiqalik doklad uchun 7–10 slayd yetarli, 20 daqiqalik ish uchun 15–20 slayd. [Taqdimot tayyorlash](/taqdimot-tayyorlash) sahifasida bu sozlamani tanlash mumkin.",
        ],
      },
      {
        h2: "Shablonni toʻgʻri tanlash",
        paras: [
          "Shablon mavzuga mos boʻlishi kerak. Ilmiy yoki rasmiy taqdimot uchun sokin, minimal dizayn, bolalar yoki ochiq dars uchun yorqin va oʻynoqi uslub mos. Tayyor dizaynlarni [shablonlar sahifasida](/shablonlar) koʻrib chiqib, mavzuga eng mosini tanlang.",
          "Tanlangandan keyin uni oxirigacha oʻzgartirmang: slaydlar oʻrtasida dizayn almashsa, tomoshabin diqqati chalgʻiydi.",
        ],
      },
      {
        h2: "Oddiy tekshiruv: «orqa qator» sinovi",
        paras: [
          "Taqdimotni tayyorlab boʻlgach, ekranni uch metr narida turib koʻring. Sarlavha va asosiy matn oʻqilyaptimi? Rasm tushunarlimi? Agar yoʻq boʻlsa, shrift kichik yoki kontrast past. Bu sinov proyektor va katta zalga mos kelishini oldindan koʻrsatadi.",
          "Yana bir foydali usul: taqdimotni bir kun qoldirib, keyin yangi koʻz bilan koʻrib chiqing. Ortiqcha slaydlar, takrorlanayotgan fikrlar va xato yozuvlar shunda yaqqol koʻrinadi. Agar vaqt boʻlsa, doʻstingizga yoki oila aʼzongizga koʻrsating va sizga tushunarsiz boʻlgan joylarni soʻrang: ular yangi tomoshabin nigohi bilan qaraydi.",
        ],
      },
      {
        h2: "Chiqishga tayyorgarlik",
        list: [
          "Taqdimotni kamida bir marta ovoz chiqarib mashq qiling va vaqtni oʻlchang.",
          "Har bir slaydda nima deyishingizni oʻylab qoʻying, lekin matnni yoddan oʻqimang.",
          "Faylni ikki joyga saqlang: kompyuter va telefon yoki bulut.",
          "Zalga erta kelib, proyektor va shrift koʻrinishini tekshiring.",
          "Tomoshabin savollariga tayyor boʻling: 2–3 ta kutilgan savolning javobini oldindan yozib qoʻying.",
        ],
        after: [
          "AI yordamida tayyorlangan qoralamadan foydalansangiz ham, bu qoidalar oʻz kuchida qoladi: tayyor taqdimotni oʻqib, ortiqcha matnni qisqartiring va oʻz misolingizni qoʻshing.",
        ],
      },
    ],
    related: ["/taqdimot-tayyorlash", "/shablonlar", "/blog/powerpointsiz-taqdimot-qilish"],
  },
  {
    slug: "referat-rejasi-namunasi",
    title: "Referat rejasi namunasi",
    metaTitle: "Referat rejasi namunasi: tayyor tuzilma va misol | AkademBot",
    metaDescription: "Referat rejasi qanday tuziladi? Kirish, asosiy qism va xulosa uchun tayyor namuna, misol mavzu va rejani yaxshilash boʻyicha maslahatlar.",
    excerpt: "Referat rejasi qanday tuzilishi, nechta band boʻlishi va misol mavzu uchun tayyor reja namunasi.",
    date: "2026-12-12",
    readMinutes: 6,
    lead: "Referatni yozishdan avval reja tuzish — vaqtni tejaydigan eng yaxshi odat. Aniq reja bilan siz nima haqida va qanday tartibda yozishni bilasiz, oʻqituvchi esa ishning mantiqiy tuzilganini koʻradi. Bu maqolada tayyor namuna va rejani yaxshilash yoʻllari berilgan.",
    sections: [
      {
        h2: "Referat rejasi nima uchun kerak",
        paras: [
          "Reja — referatning skeleti. U mavzuni qismlarga ajratadi va har bir qismga oʻz oʻrnini beradi. Rejasiz yozilgan ish koʻpincha bir fikrni ikki marta takrorlaydi yoki mavzudan chetga chiqib ketadi.",
          "Yaxshi reja uch narsani hal qiladi: nimalarni yozish kerak, qaysi tartibda va har bir qismga qancha joy ajratish lozim. Bu oxirgisi, ayniqsa, hajm belgilangan ishlarda muhim: 15 betlik referatda uchta boʻlim har biri taxminan 4 bet olishi mumkin.",
        ],
      },
      {
        h2: "Standart tuzilma",
        paras: ["Koʻpchilik referatlar quyidagi uch qismli tuzilmaga amal qiladi:"],
        list: [
          "Kirish (1 bet): mavzuning dolzarbligi, ishning maqsadi va vazifalari.",
          "Asosiy qism (ishning 70–80 foizi): 2–4 ta boʻlim, ularning ichida kichik boʻlimlar.",
          "Xulosa (1 bet): asosiy fikrlarning qisqa jamlanmasi va shaxsiy xulosa.",
          "Foydalanilgan adabiyotlar roʻyxati.",
        ],
        after: ["Titul varagʻi va mundarija bu hisobga kirmaydi, ular alohida beriladi."],
      },
      {
        h2: "Namuna: «Orol dengizi muammosi»",
        paras: ["Quyida «Orol dengizi muammosi va uning mintaqaga taʼsiri» mavzusi uchun 15 betlik referat rejasi koʻrsatilgan:"],
        list: [
          "Kirish",
          "1. Orol dengizining tarixi va geografik oʻrni",
          "1.1. Dengizning oʻtmishdagi holati va iqtisodiy ahamiyati",
          "1.2. Suv sathining pasayish sabablari",
          "2. Ekologik oqibatlar",
          "2.1. Iqlim va tuproqqa taʼsir",
          "2.2. Aholi salomatligi va hayot sharoiti",
          "3. Muammoni hal qilish yoʻllari",
          "3.1. Xalqaro hamkorlik va dasturlar",
          "3.2. Orol boʻyida koʻkalamzorlashtirish ishlari",
          "Xulosa",
          "Foydalanilgan adabiyotlar",
        ],
        ordered: false,
        after: [
          "Koʻrinib turibdiki, har bir boʻlim bitta savolga javob beradi: «nima boʻlgan», «nima uchun va qanday oqibat», «nima qilish kerak». Shu mantiq har qanday mavzuga qoʻllanadi.",
        ],
      },
      {
        h2: "Rejani qanday yaxshilash mumkin",
        subs: [
          { h3: "Har bir bandni sinab koʻring", paras: ["Har bir band haqida oʻzingizdan soʻrang: bu band mavzuga bevosita aloqadormi va alohida bir-ikki bet toʻldira oladimi? Agar javob yoʻq boʻlsa, bandni birlashtiring yoki olib tashlang."] },
          { h3: "Tartibni mantiqiy saqlang", paras: ["Umumiydan xususiyga, sababdan oqibatga yoki oʻtmishdan hozirgi kunga qarab harakat qiling. Aralash tartib oʻquvchini charchatadi."] },
          { h3: "Sarlavhalar aniq boʻlsin", paras: ["«Boshqa masalalar» kabi noaniq sarlavhalar oʻrniga mazmunni ochib beruvchi nom tanlang: «Aholi salomatligiga taʼsiri»."] },
          { h3: "Oʻqituvchi talablarini hisobga oling", paras: ["Baʼzi kafedralar tayyor reja yoki bandlar sonini belgilaydi. Bunday holda berilgan rejani oʻzgartirmay, faqat tafsilot qoʻshing."] },
        ],
      },
      {
        h2: "Rejani AI bilan qanday tuzish",
        paras: [
          "AkademBotda reja bosqichida ikkita yoʻl bor. Birinchisida mavzuni kiritasiz va AI mavzuga mos reja tuzadi. Ikkinchisida oʻqituvchi bergan yoki oʻzingiz oʻylab topgan rejani har bir bandini yangi qatorga yozib kiritasiz, matn aynan shu tuzilma boʻyicha yoziladi.",
          "Ikkala holatda ham natijani koʻrib chiqib, ortiqcha yoki kam bandlarni tuzating. Batafsil jarayon [referat yozish](/referat-yozish) sahifasida bayon etilgan. Agar topshiriq «mustaqil ish» deb atalsa, tuzilma deyarli bir xil: [mustaqil ish](/mustaqil-ish) sahifasiga qarang.",
        ],
      },
      {
        h2: "Reja va hajm oʻrtasidagi bogʻliqlik",
        paras: [
          "Rejadagi bandlar soni ish hajmiga mos boʻlishi kerak. Taxminiy yoʻl-yoʻriq: 10 betgacha boʻlgan referatda 2 ta asosiy boʻlim, 10–20 betlikda 3 ta, 20 betdan koʻpda 3–4 ta boʻlim yetarli. Boʻlimlar juda koʻp boʻlsa, har biriga yetarli joy qolmaydi va matn yuzaki chiqadi.",
          "Kichik boʻlimlar ham shunday: bitta asosiy boʻlim ichida 2–3 ta kichik boʻlim ideal. Agar bitta kichik boʻlim yarim betdan kam boʻlsa, uni qoʻshni boʻlim bilan birlashtirish maqsadga muvofiq. Rejani tuzgach, har bir bandga taxminiy bet sonini yozib chiqing va yigʻindi umumiy hajmga mos kelishini tekshiring.",
        ],
      },
      {
        h2: "Qisqa nazorat roʻyxati",
        list: [
          "Reja kirish, asosiy qism va xulosadan iboratmi?",
          "Asosiy qismda 2–4 ta boʻlim bormi?",
          "Har bir boʻlim bitta aniq savolga javob beradimi?",
          "Boʻlimlar oʻzaro takrorlanmayaptimi?",
          "Reja hajmga mos keladimi (har bir boʻlim taxminan teng)?",
        ],
      },
    ],
    related: ["/referat-yozish", "/mustaqil-ish", "/blog/mustaqil-ish-nima-va-qanday-yoziladi"],
  },
  {
    slug: "mustaqil-ish-nima-va-qanday-yoziladi",
    title: "Mustaqil ish nima va qanday yoziladi",
    metaTitle: "Mustaqil ish nima va qanday yoziladi: qadamlar | AkademBot",
    metaDescription: "Mustaqil ish tushunchasi, turlari va yozish tartibi: mavzu tanlash, manbalar, tuzilma, rasmiylashtirish va himoyaga tayyorgarlik.",
    excerpt: "Mustaqil ish tushunchasi, turlari va bosqichma-bosqich yozish tartibi: mavzudan himoyagacha.",
    date: "2026-12-14",
    readMinutes: 7,
    lead: "«Mustaqil ish» soʻzini har bir talaba eshitgan, lekin uni nima uchun va qanday bajarish kerakligini hamma ham aniq bilmaydi. Bu maqolada tushuncha, turlar va ishni bosqichma-bosqich yozish tartibi izohlangan.",
    sections: [
      {
        h2: "Mustaqil ish nima",
        paras: [
          "Mustaqil ish — talaba auditoriyadan tashqarida, oʻqituvchi rahbarligida lekin oʻz kuchi bilan bajaradigan topshiriq. Uning maqsadi — bilimni mustahkamlash, mavzuni chuqurroq oʻrganish va mustaqil izlanish koʻnikmasini rivojlantirish. Dars soatlarida hamma narsani batafsil oʻrganib boʻlmagani uchun, mustaqil ish bu boʻshliqni toʻldiradi.",
          "Mustaqil ish talaba oʻquv yuklamasining muhim qismini tashkil etadi va fan boʻyicha yakuniy bahoga taʼsir qiladi. Shuning uchun uni oxirgi kunlarga qoldirmaslik maqsadga muvofiq.",
        ],
      },
      {
        h2: "Mustaqil ish turlari",
        list: [
          "Yozma ish: referat, hisobot yoki mavzu boʻyicha tahliliy matn.",
          "Amaliy topshiriq: masala yechish, hisob-kitob, tajriba natijalari.",
          "Taqdimot: mavzu boʻyicha slaydlar tayyorlash va chiqish.",
          "Konspekt: darslik yoki maqolaning qisqa mazmuni.",
          "Loyiha: kichik tadqiqot yoki amaliy mahsulot.",
        ],
        after: [
          "Qaysi turni bajarish kerakligini fan oʻqituvchisi belgilaydi. Yozma shaklda eng koʻp talab qilinadigani referatga yaqin ish, shuning uchun [referat rejasi namunasi](/blog/referat-rejasi-namunasi) bu yerda ham foydali.",
        ],
      },
      {
        h2: "Bosqichma-bosqich yozish tartibi",
        subs: [
          { h3: "1. Topshiriqni aniqlang", paras: ["Oʻqituvchidan yoki kafedra uslubiy qoʻllanmasidan hajm, shakl, muddat va rasmiylashtirish talablarini aniqlab oling. Bu eng koʻp unutiladigan, lekin eng koʻp bahoga taʼsir qiladigan qadam."] },
          { h3: "2. Mavzuni tanlang va toraytiring", paras: ["Agar mavzu tanlash huquqi sizda boʻlsa, qiziqarlisini va manbasi mavjudini tanlang. Keng mavzuni bitta yoʻnalishga toraytiring: «Energetika» emas, «Quyosh energiyasidan foydalanish istiqbollari»."] },
          { h3: "3. Manba toʻplang", paras: ["Darslik, ilmiy maqola, rasmiy statistika va ishonchli saytlardan 5–8 ta manba toping. Har birining muallifi, nashr yili va manzilini darrov yozib qoʻying — keyin adabiyotlar roʻyxati uchun kerak boʻladi."] },
          { h3: "4. Reja tuzing", paras: ["Kirish, 2–3 asosiy boʻlim va xulosadan iborat reja tuzing. Har bir boʻlimga taxminiy hajm belgilang."] },
          { h3: "5. Matnni yozing", paras: ["Har bir boʻlimni oʻz soʻzlaringiz bilan, manbalarga tayanib yozing. Iqtiboslarni qoʻshtirnoq va havola bilan ajrating. Birinchi variantni mukammal qilishga urinmang, avval fikrni qogʻozga tushiring."] },
          { h3: "6. Tahrir qiling va rasmiylashtiring", paras: ["Matnni ovoz chiqarib oʻqib, takror va xatolarni toping. Shrift, oraliq, sahifa raqami va titul varagʻini muassasa talabiga moslang."] },
        ],
      },
      {
        h2: "Ishni yozishda koʻp uchraydigan xatolar",
        list: [
          "Boshqa ishdan koʻchirib olingan matn. Bu nafaqat axloqsizlik, balki tekshiruvdan oson aniqlanadi.",
          "Mavzuning juda keng olinishi va natijada yuzaki matn.",
          "Xulosa oʻrniga kirishni qaytarib yozish.",
          "Manbalarni koʻrsatmaslik yoki mavjud boʻlmagan manbaga havola berish.",
          "Muddatni oxirgi kunga qoldirish va shoshilib topshirish.",
        ],
      },
      {
        h2: "AI yordamchisidan oqilona foydalanish",
        paras: [
          "Sunʼiy intellekt boshlangʻich qoralama va tuzilma uchun yaxshi yordamchi: u boʻsh varaq qoʻrquvini yoʻqotadi va vaqtni tejaydi. AkademBotda mavzu, fan va hajmni kiritasiz, tuzilmali [mustaqil ish](/mustaqil-ish) qoralamasini olasiz.",
          "Lekin qoralama — yakuniy ish emas. Uni oʻqing, faktlarni tekshiring, oʻz fikringiz va misollaringizni qoʻshing. Ishni himoya qilish vaqtida savollarga oʻzingiz javob berishingiz kerakligini unutmang. Shundagina mustaqil ish haqiqatan oʻzingizniki boʻladi va bilimingizni oshiradi.",
        ],
      },
      {
        h2: "Vaqtni rejalashtirish",
        paras: [
          "Mustaqil ish muddati odatda bir necha hafta bor, lekin koʻpchilik oxirgi kunlarda boshlaydi. Oddiy jadval yordam beradi: birinchi hafta — mavzu va manbalar, ikkinchi hafta — reja va asosiy matn, uchinchi hafta — tahrir va rasmiylashtirish. Har bir bosqichni kalendaringizga yozing.",
          "Kichik qadamlar katta topshiriqni yengillashtiradi: kuniga bir boʻlim yoki ikki-uch sahifa yozish, ayniqsa, mavzu tanish boʻlsa, qiyin emas. Eng muhimi — boshlash. Hatto yomon birinchi variant ham boʻsh varaqdan yaxshiroq, chunki tahrir qilish yozishdan oson.",
        ],
      },
      {
        h2: "Himoyaga tayyorgarlik",
        paras: [
          "Baʼzi fanlarda mustaqil ish ogʻzaki himoya qilinadi. Ishning asosiy fikrini 2–3 jumlada ayta olishni mashq qiling, ishdagi eng muhim raqam yoki misolni yodda tuting va kutilgan savollarga javob tayyorlang. Himoya uchun qisqa [taqdimot](/taqdimot-tayyorlash) tayyorlash ham yordam beradi: 7–10 slayd ishning mohiyatini chiroyli koʻrsatadi.",
        ],
      },
    ],
    related: ["/mustaqil-ish", "/referat-yozish", "/blog/referat-rejasi-namunasi"],
  },
  {
    slug: "powerpointsiz-taqdimot-qilish",
    title: "PowerPointʼsiz taqdimot qilish",
    metaTitle: "PowerPointʼsiz taqdimot qilish: 5 ta oson usul | AkademBot",
    metaDescription: "Kompyuterda PowerPoint boʻlmasa nima qilish kerak? Brauzer, telefon, bepul dasturlar va AI yordamida taqdimot tayyorlash usullari.",
    excerpt: "Kompyuterda PowerPoint boʻlmasa ham taqdimot tayyorlash va koʻrsatish mumkin: brauzer, telefon, bepul dasturlar va AI.",
    date: "2026-12-16",
    readMinutes: 6,
    lead: "Hamma ham litsenziyali PowerPoint oʻrnatilgan kompyuterga ega emas. Yaxshi xabar: taqdimot tayyorlash va koʻrsatish uchun bu dastur shart emas. Quyida PowerPointʼsiz ishlash usullari va ularning afzallik hamda kamchiliklari keltirilgan.",
    sections: [
      {
        h2: "1. Brauzerdagi onlayn muharrirlar",
        paras: [
          "Eng oson yoʻl — brauzerning oʻzida ishlaydigan taqdimot muharrirlari. Ularga hech narsa oʻrnatish shart emas: akkaunt ochib, slaydlar yaratasiz va havola orqali ulashasiz. Afzalligi — hamma joydan ochiladi va fayl avtomatik saqlanadi. Kamchiligi — internet kerak va murakkab animatsiyalar chegaralangan boʻlishi mumkin.",
          "Onlayn muharrirda yaratilgan ishni odatda .pptx formatida yuklab olish mumkin, shuning uchun keyin istalgan kompyuterda ochasiz.",
        ],
      },
      {
        h2: "2. Bepul ofis dasturlari",
        paras: [
          "LibreOffice paketidagi Impress dasturi PowerPointʼga juda oʻxshash va butunlay bepul. U .pptx fayllarini ochadi va saqlaydi, shuning uchun hamkasblaringiz yoki oʻqituvchi bilan almashinishda muammo boʻlmaydi. Oʻrnatish uchun bir marta yuklab olish kifoya, keyin internet shart emas.",
          "Ayrim murakkab shrift va effektlar PowerPoint va Impress oʻrtasida bir oz farq qilishi mumkin, shuning uchun muhim chiqishdan oldin faylni oʻsha dasturda yana bir marta tekshiring.",
        ],
      },
      {
        h2: "3. Telefondan ishlash",
        paras: [
          "Zamonaviy telefonlarda taqdimotni koʻrish va oddiy tahrirlash mumkin. Kompyuter yoʻq paytda tayyor .pptx faylni telefonda ochib, zalda proyektorga simsiz yoki kabel orqali ulab koʻrsatish ham imkoni bor. Katta tahrir uchun telefon noqulay, lekin oxirgi daqiqada bitta slaydni tuzatish uchun yetarli.",
        ],
      },
      {
        h2: "4. PDF sifatida koʻrsatish",
        paras: [
          "Agar animatsiya kerak boʻlmasa, taqdimotni PDF formatida saqlab, istalgan koʻruvchida toʻliq ekran rejimida koʻrsatish mumkin. PDF hamma qurilmada bir xil koʻrinadi, shrift va maket buzilmaydi. Bu kompyuterlari nomaʼlum zalda chiqishda eng ishonchli variant: faylni flesh-xotiraga ham PDF, ham .pptx shaklida saqlab oling.",
        ],
      },
      {
        h2: "5. AI yordamida tayyor taqdimot olish",
        paras: [
          "Slaydlarni noldan chizish oʻrniga mavzuni yozib, tayyor taqdimotni olish mumkin. [AkademBot](/taqdimot-tayyorlash) mavzu, til, slaydlar soni va shablonni soʻrab, reja, matn va dizaynli .pptx faylni yaratadi. Bu jarayonda kompyuterdagi dasturlarning hech biri kerak emas: Telegram botni telefondan ochish yoki saytga brauzer orqali kirish yetarli.",
          "Tayyor faylni yuklab olgach, uni yuqoridagi usullarning istalgani bilan koʻrsatish yoki tahrirlash mumkin. Natijani saytda ham koʻrib, matnni oʻzgartirib olasiz.",
        ],
      },
      {
        h2: "Hamkorlikda ishlash",
        paras: [
          "Guruh loyihasida bir nechta kishi bitta taqdimot ustida ishlaganda fayl boshqa-boshqa versiyalarga boʻlinib ketadi. Buning oldini olish uchun bitta shaxs asosiy faylga masʼul boʻlsin, qolganlar esa oʻz slaydlarini alohida yuborsin. Onlayn muharrirlarda bir vaqtning oʻzida bir nechta kishi ishlashi mumkin, oddiy fayllarda esa fayl nomiga versiya raqami qoʻshib borish yordam beradi.",
        ],
      },
      {
        h2: "Qaysi usulni tanlash kerak",
        list: [
          "Tez va dastursiz: AI yordamchi yoki onlayn muharrir.",
          "Internetsiz ishlash: LibreOffice Impress.",
          "Notanish zalda chiqish: PDF nusxa bilan birga .pptx.",
          "Oxirgi daqiqada tuzatish: telefon yoki onlayn muharrir.",
        ],
        after: [
          "Qaysi usulni tanlamang, taqdimot sifatini asosan mazmun va tuzilma belgilaydi, dastur emas. Dizayn maslahatlari uchun [taqdimotni chiroyli qilish](/blog/taqdimotni-qanday-chiroyli-qilish) maqolasini oʻqing, tayyor dizaynlarni esa [shablonlar](/shablonlar) sahifasida koʻring.",
        ],
      },
      {
        h2: "Taqdimotni koʻrsatishdan oldingi tekshiruv",
        list: [
          "Faylni aynan koʻrsatadigan kompyuterda yoki dasturda ochib koʻring: shriftlar va rasmlar joyidami?",
          "Slaydlarni ketma-ket oʻtkazib, hech biri buzilmaganini tekshiring.",
          "Proyektor yoki televizorga ulanishni oldindan sinang: kabel, adapter yoki simsiz ulanish.",
          "Zaxira nusxa: flesh-disk, telefon yoki bulutda ikkinchi fayl.",
          "Ovozli yoki videoli slaydlar boʻlsa, ovozni va internetni oldindan tekshiring.",
        ],
        after: [
          "Bu oddiy qadamlar chiqish paytidagi koʻpchilik kutilmagan muammolarning oldini oladi, qaysi dasturdan foydalanishingizdan qatʼiy nazar.",
        ],
      },
      {
        h2: "Internetsiz sharoitda ishlash",
        paras: [
          "Maktab yoki universitet zalida internet ishlamasligi mumkin. Shuning uchun taqdimotning oxirgi versiyasini oldindan fayl koʻrinishida yuklab oling va rasmlar, shriftlar faylning ichida ekanini tekshiring. Onlayn muharrirdagi havola internet boʻlmaganda ochilmay qolishi mumkin, yuklab olingan fayl esa har doim ishlaydi.",
        ],
      },
      {
        h2: "Faylni xavfsiz saqlash va oʻtkazish",
        paras: [
          "Muhim taqdimotni kamida ikki joyda saqlang: kompyuter va bulutli xotira yoki flesh-disk. Fayl nomiga mavzu va sanani yozing, masalan «Orol-dengizi-2026-12-20.pptx», shunda keyin uni topish oson boʻladi. Chiqishdan oldin faylni boshqa qurilmada ochib, shriftlar va rasmlar joyida ekanini tekshiring.",
        ],
      },
    ],
    related: ["/taqdimot-tayyorlash", "/shablonlar", "/blog/taqdimotni-qanday-chiroyli-qilish"],
  },
  {
    slug: "maktab-uchun-taqdimot-mavzulari",
    title: "Maktab uchun taqdimot mavzulari",
    metaTitle: "Maktab uchun taqdimot mavzulari: 36 ta gʻoya | AkademBot",
    metaDescription: "Maktab oʻquvchilari uchun fanlar boʻyicha taqdimot mavzulari: tarix, biologiya, geografiya, fizika, adabiyot, informatika va ingliz tili.",
    excerpt: "Tarix, biologiya, geografiya, fizika, adabiyot va boshqa fanlar boʻyicha maktab taqdimotlari uchun tayyor mavzular.",
    date: "2026-12-18",
    readMinutes: 5,
    lead: "Oʻqituvchi «mavzuni oʻzing tanla» desa, koʻpchilik oʻquvchi ikkilanib qoladi. Bu roʻyxat shunday paytlar uchun: turli fanlar boʻyicha qiziqarli, aniq va maktab darajasiga mos mavzular toʻplangan. Har birini taqdimotga aylantirish mumkin.",
    sections: [
      {
        h2: "Kimlar uchun bu roʻyxat",
        paras: [
          "Roʻyxat 5–11 sinf oʻquvchilari uchun moʻljallangan, ammo ayrim mavzular kollej va universitet birinchi kurslarida ham mos keladi. Kichik sinflar uchun mavzuni soddalashtirib, slaydlar sonini kamaytirish, yuqori sinflar uchun esa tahlil va xulosalarni kuchaytirish kerak.",
        ],
      },
      {
        h2: "Mavzuni qanday tanlash",
        paras: [
          "Yaxshi mavzu uch shartga javob beradi: u sizni qiziqtiradi, manba topish oson va uni 7–10 daqiqada aytib berish mumkin. Juda keng mavzu («Tarix») yuzaki chiqadi, juda tor mavzu («Bitta jang sanasi») esa materialga yetmaydi. Oʻrtadagi variantni tanlang.",
          "Mavzuni tanlagach, [taqdimot tayyorlash](/taqdimot-tayyorlash) sahifasidagi tartibda uni AkademBotga yozing, til va slaydlar sonini belgilang — qoralama tayyor boʻladi.",
        ],
      },
      {
        h2: "Tarix",
        list: [
          "Amir Temur va uning davlat boshqaruvi",
          "Buyuk ipak yoʻli: savdo va madaniyatlar aloqasi",
          "Mirzo Ulugʻbek va Samarqand rasadxonasi",
          "Qadimgi Xorazm tsivilizatsiyasi",
          "Oʻzbekiston mustaqilligining qoʻlga kiritilishi",
          "Imom Buxoriy va hadis ilmi",
        ],
      },
      {
        h2: "Biologiya va ekologiya",
        list: [
          "Fotosintez: oʻsimliklar qanday ovqatlanadi",
          "Orol dengizi muammosi va ekologik oqibatlar",
          "Inson organizmida immunitet tizimi",
          "Oʻzbekistonning Qizil kitobidagi hayvonlar",
          "Chiqindilarni qayta ishlash va tabiatni asrash",
          "Oʻsimlik va hayvon hujayrasining farqlari",
        ],
      },
      {
        h2: "Geografiya va astronomiya",
        list: [
          "Quyosh tizimi sayyoralari",
          "Oʻzbekiston tabiiy zonalari va iqlimi",
          "Vulqonlar va zilzilalar: nega yuz beradi",
          "Dunyo okeanlari va ularning ahamiyati",
          "Oy va uning Yerga taʼsiri",
          "Ilk kosmonavtlar va kosmik kashfiyotlar",
        ],
      },
      {
        h2: "Fizika, kimyo va matematika",
        list: [
          "Elektr toki va uning kundalik hayotda ishlatilishi",
          "Qayta tiklanadigan energiya manbalari: quyosh va shamol",
          "Davriy jadval: Mendeleyev kashfiyoti",
          "Suvning xossalari va uning hayotdagi oʻrni",
          "Buyuk matematiklar: Al-Xorazmiy va algebra",
          "Raqamlar tarixi: sanoq tizimlari qanday paydo boʻlgan",
        ],
      },
      {
        h2: "Adabiyot va ona tili",
        list: [
          "Alisher Navoiy hayoti va ijodi",
          "Abdulla Qodiriy va «Oʻtkan kunlar» romani",
          "Oʻzbek xalq ertaklari va ularning ahamiyati",
          "Zahiriddin Muhammad Bobur: shoir va davlat arbobi",
          "Oʻzbek tilining boyligi va soʻz yasalishi",
          "Mening sevimli yozuvchim",
        ],
      },
      {
        h2: "Informatika va ingliz tili",
        list: [
          "Internet xavfsizligi va shaxsiy maʼlumotlarni himoya qilish",
          "Sunʼiy intellekt nima va u qayerda qoʻllanadi",
          "Kompyuter tarixi: birinchi mashinalardan smartfongacha",
          "My Hometown (Mening shahrim) — ingliz tilida",
          "Healthy lifestyle (Sogʻlom turmush tarzi) — ingliz tilida",
          "Traditions of Uzbekistan (Oʻzbekiston anʼanalari) — ingliz tilida",
        ],
        after: [
          "Chet tili darsi uchun taqdimotni mavzuni yozib, tilni «inglizcha» deb tanlab olsangiz, slaydlar shu tilda tayyorlanadi.",
        ],
      },
      {
        h2: "Mavzuni oʻzgartirish va yangi gʻoya topish usullari",
        paras: [
          "Yuqoridagi mavzularni oʻzgartirishingiz mumkin. Masalan, «Quyosh tizimi sayyoralari» ni «Mars: odamlar u yerda yashay oladimi» ga aylantirsangiz, mavzu yanada qiziqarli va tor boʻladi. Umumiy qoida: mavzuga bitta savol qoʻying va taqdimotda shu savolga javob bering.",
          "Mavzu topolmasangiz, avval darslikning shu fan boʻyicha mundarijasini koʻring: odatda har bir bobdan bitta kichik mavzu chiqadi. Yana bir yoʻl — oʻzingiz qiziqqan narsadan boshlash: sevimli sport, hayvon, shahar yoki kasb. Qiziqish bilan yozilgan ish har doim yaxshi chiqadi.",
        ],
      },
      {
        h2: "Matn hajmini qanday moslash",
        paras: [
          "Maktab taqdimotida har bir slaydga bir-ikki jumla va bitta rasm yetarli. Kichik sinflar uchun matnni yanada qisqartirib, rasmlarga koʻproq oʻrin bering. Yuqori sinflarda esa slaydlarda sana, taʼrif va raqamlar boʻlishi mumkin, ammo ular ham qisqa jumlalarda berilsin. Qolgan tushuntirishni ogʻzaki aytasiz.",
        ],
      },
      {
        h2: "Mavzuni taqdimotga aylantirish uchun maslahat",
        list: [
          "Slaydlar sonini chiqish vaqtiga moslang: 5 daqiqaga 6–8 slayd.",
          "Har bir slaydda bitta fikr va 3–5 qisqa band boʻlsin.",
          "Mavzuga mos shablonni tanlang: yorqin dizayn kichik sinflar uchun, sokin dizayn yuqori sinflar uchun.",
          "Oxirida bitta qiziqarli fakt yoki savol qoʻying: u eslab qolinadi.",
          "Faktlarni darslik bilan solishtiring — AI tayyorlagan qoralamada xatolik boʻlishi mumkin.",
        ],
        after: [
          "Dizayn haqida yana koʻp narsa [taqdimotni chiroyli qilish](/blog/taqdimotni-qanday-chiroyli-qilish) maqolasida bor, tayyor dizaynlar esa [shablonlar sahifasida](/shablonlar) toʻplangan.",
        ],
      },
    ],
    related: ["/taqdimot-tayyorlash", "/shablonlar", "/blog/taqdimotni-qanday-chiroyli-qilish"],
  },
];

export const postBySlug = (slug: string) => POSTS.find((p) => p.slug === slug);
