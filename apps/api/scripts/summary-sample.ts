/**
 * Konspekt sifatini tekshirish: `npm run summary:sample -w @akadembot/api`.
 * Namuna matndan PDF va DOCX yasaydi, haqiqiy AI_PROVIDER bilan konspekt tuzadi.
 * Baza va balansga tegilmaydi; natija samples/konspekt-* papkasiga yoziladi.
 */
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Document, HeadingLevel, Packer, Paragraph } from "docx";
import { chromium } from "@playwright/test";
import { findWizard, validateAnswers } from "@akadembot/shared";
import { createProvider, trackedAi } from "../src/ai/index.js";
import type { Db } from "../src/db.js";
import { loadEnv } from "../src/env.js";
import { extractSource } from "../src/files/extract.js";
import { createStorage } from "../src/files/storage.js";
import { summaryGenerator } from "../src/jobs/generators/summary.js";

const TEXT: [string, string[]][] = [
  [
    "Suv resurslari va ularning ahamiyati",
    [
      "Suv Yerdagi barcha tirik mavjudotlar uchun hayotiy zarur resursdir. Yer yuzasining qariyb yetmish foizini suv egallagan, ammo bu suvning faqat taxminan uch foizi chuchuk suvdir. Chuchuk suvning ham katta qismi muzliklar va yer osti qatlamlarida toʻplangan, shuning uchun inson foydalana oladigan suv miqdori juda cheklangan.",
      "Suv resurslari deganda daryolar, koʻllar, suv omborlari, muzliklar va yer osti suvlari majmui tushuniladi. Ular qishloq xoʻjaligi, sanoat, energetika va maishiy ehtiyojlar uchun asosiy manba hisoblanadi. Har bir davlatning iqtisodiy rivoji koʻp jihatdan suv bilan taʼminlanganlik darajasiga bogʻliq.",
      "Suv aylanishi tabiatdagi uzluksiz jarayon boʻlib, u bugʻlanish, kondensatsiya, yogʻin va oqim bosqichlaridan iborat. Quyosh energiyasi okean va quruqlik yuzasidagi suvni bugʻlantiradi, bugʻ atmosferada sovib, bulutlarni hosil qiladi va yomgʻir yoki qor koʻrinishida yerga qaytadi. Shu tariqa suv zaxiralari tabiiy yoʻl bilan yangilanib turadi.",
    ],
  ],
  [
    "Markaziy Osiyoda suv muammosi",
    [
      "Markaziy Osiyo mintaqasi suv resurslariga boʻlgan ehtiyoj yuqori, tabiiy zaxiralari esa notekis taqsimlangan hududlardan biridir. Mintaqaning asosiy suv manbalari Amudaryo va Sirdaryo boʻlib, ular togʻ muzliklari va qorlaridan boshlanadi. Yuqori oqimdagi davlatlar suvni energetika uchun, quyi oqimdagi davlatlar esa asosan sugʻorish uchun ishlatadi.",
      "Sugʻorma dehqonchilik mintaqa iqtisodiyotining asosi hisoblanadi. Paxta va gʻalla yetishtirish katta hajmdagi suv talab qiladi. Oʻtgan asrning ikkinchi yarmida sugʻoriladigan yerlar maydoni keskin kengaytirildi, natijada daryolarning quyi oqimiga yetib boradigan suv miqdori kamaydi.",
      "Iqlim oʻzgarishi muammoni yanada kuchaytirmoqda. Haroratning ortishi togʻ muzliklarining erishini tezlashtiradi, qisqa muddatda daryolar suvi koʻpayishi, uzoq muddatda esa keskin kamayishi kutilmoqda. Shu sababli mintaqa davlatlari suvdan foydalanishda hamkorlik qilishga majbur.",
    ],
  ],
  [
    "Orol dengizi fojiasi",
    [
      "Orol dengizi bir paytlar dunyodagi toʻrtinchi yirik koʻl edi. Amudaryo va Sirdaryo suvlari sugʻorish uchun koʻplab chiqarib olinganidan keyin dengizga yetib keladigan suv keskin kamaydi. Natijada dengiz sathi pasaydi, uning maydoni bir necha barobar qisqardi va sho'rlanish darajasi oshdi.",
      "Dengiz quriganidan keyin hosil boʻlgan Orolqum choʻli tuz va chang bilan qoplangan. Shamol bu changni uzoq masofalarga tarqatadi, bu esa aholi salomatligiga, qishloq xoʻjaligi hosildorligiga salbiy taʼsir koʻrsatadi. Baliqchilik, kema qatnovi kabi yirik tarmoqlar yoʻq boʻldi, koʻplab odamlar ish joyini yoʻqotdi.",
      "Hozirgi paytda Orol boʻyida ekologik holatni yaxshilash uchun daraxt va butalar ekish ishlari olib borilmoqda. Quruqqolgan tubida saksovul ekilishi changning tarqalishini kamaytiradi. Xalqaro hamkorlikda mintaqa aholisini qoʻllab-quvvatlash dasturlari amalga oshirilmoqda.",
    ],
  ],
  [
    "Suvni tejash usullari",
    [
      "Suvni tejash qishloq xoʻjaligida eng katta samara beradi, chunki chuchuk suvning asosiy qismi sugʻorishga sarflanadi. An'anaviy egat usulida suvning katta qismi bugʻlanib yoki yerga singib isrof boʻladi. Tomchilatib sugʻorish esa suvni toʻgʻridan-toʻgʻri oʻsimlik ildiziga yetkazadi va sarfni sezilarli darajada kamaytiradi.",
      "Sugʻorish tarmogʻi kanallarini betonlash yoki quvurlarga olish tuproqqa singib ketadigan suv yoʻqotishlarini kamaytiradi. Yerni lazer yordamida tekislash suvning dalaga bir tekis tarqalishini taʼminlaydi. Suv oʻlchash asboblarini oʻrnatish esa foydalanuvchilarni suvni hisoblab ishlatishga undaydi.",
      "Maishiy sohada ham tejamkor yondashuv zarur. Tomchilayotgan jumraklarni tuzatish, kir yuvish va idish yuvish mashinalaridan toʻliq yuklab foydalanish, yomgʻir suvini yigʻish, sanoatda esa suvni aylanma tizimda qayta ishlatish orqali umumiy sarfni kamaytirish mumkin.",
    ],
  ],
  [
    "Suv sifati va ifloslanish",
    [
      "Suv resurslarining miqdori bilan birga sifati ham muhim. Sanoat chiqindilari, qishloq xoʻjaligida ishlatiladigan oʻgʻit va pestitsidlar, maishiy oqova suvlar daryolar va yer osti suvlarini ifloslantiradi. Ifloslangan suv ichimlik uchun yaroqsiz boʻladi va turli kasalliklar tarqalishiga sabab boʻladi.",
      "Oqova suvlarni tozalash inshootlari ifloslantiruvchi moddalarning katta qismini ajratib oladi. Tozalash mexanik, biologik va kimyoviy bosqichlardan iborat. Tozalangan suvdan sugʻorish yoki texnik ehtiyojlar uchun qayta foydalanish mumkin, bu esa chuchuk suv zaxiralariga boʻlgan bosimni kamaytiradi.",
    ],
  ],
  [
    "Xulosa va istiqbollar",
    [
      "Suv resurslarini boshqarish yagona yondashuvni talab qiladi: iqtisodiy, ijtimoiy va ekologik manfaatlar muvozanatda boʻlishi lozim. Zamonaviy texnologiyalarni joriy etish, suvga narx belgilash, mintaqaviy hamkorlik va aholining ekologik madaniyatini oshirish asosiy yoʻnalishlardir. Faqat shunday kompleks chora-tadbirlar kelajak avlodlarga yetarli suv qoldirish imkonini beradi.",
    ],
  ],
];

const env = loadEnv();
const provider = createProvider(env);
if (provider.id !== env.AI_PROVIDER) {
  console.error(`AI_PROVIDER=${env.AI_PROVIDER} uchun kalit yoʻq.`);
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const folder = path.resolve(import.meta.dirname, "../../../samples", `konspekt-${provider.id}-${stamp}`);
await mkdir(folder, { recursive: true });

// Manba fayllari
const docx = await Packer.toBuffer(
  new Document({
    sections: [
      {
        children: TEXT.flatMap(([title, paragraphs]) => [
          new Paragraph({ text: title, heading: HeadingLevel.HEADING_1 }),
          ...paragraphs.map((p) => new Paragraph(p)),
        ]),
      },
    ],
  }),
);
const html = `<html><body style="font-family:serif;font-size:14px;margin:40px">${TEXT.map(([t, ps]) => `<h1>${t}</h1>${ps.map((p) => `<p>${p}</p>`).join("")}`).join("")}</body></html>`;
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent(html);
const pdf = Buffer.from(await page.pdf({ format: "A4" }));
await browser.close();
await writeFile(path.join(folder, "manba.docx"), docx);
await writeFile(path.join(folder, "manba.pdf"), pdf);

const temp = await mkdtemp(path.join(tmpdir(), "akadembot-konspekt-"));
for (const [type, data, size, language] of [
  ["pdf", pdf, "medium", "uz"],
  ["docx", docx, "short", "uz"],
  ["docx", docx, "detailed", "ru"],
] as const) {
  const name = `${type}-${size}-${language}`;
  const extracted = await extractSource(type, data);
  const checked = validateAnswers(findWizard("summary")!, { source: "text", text: extracted.text, size, language });
  if (!checked.ok) throw new Error(JSON.stringify(checked.errors));
  const usage: { inputTokens: number; outputTokens: number }[] = [];
  const memory = {
    apiUsage: { create: async ({ data }: { data: (typeof usage)[number] }) => usage.push(data) },
  } as unknown as Db;
  const started = Date.now();
  const output = await summaryGenerator({
    db: memory,
    env,
    storage: createStorage(temp),
    job: { id: name, userId: "samples", service: "summary", title: "Konspekt" } as never,
    answers: checked.answers,
    folder: name,
    ai: trackedAi(memory, provider, { userId: "samples", service: "summary" }),
    progress: async () => {},
    stream: () => {},
  });
  await writeFile(path.join(folder, `${name}.docx`), output.files[0]!.data);
  await writeFile(path.join(folder, `${name}.json`), JSON.stringify(output.result, null, 2));
  console.log(`${name}: ${((Date.now() - started) / 1000).toFixed(1)} s, ${usage.length} chaqiruv, ${output.words} soʻz, manba ${extracted.text.length} belgi`);
}
await rm(temp, { recursive: true, force: true });
console.log("Papka:", folder);
