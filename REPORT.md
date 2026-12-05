# AkademBot — yakuniy hisobot (2026-12-05)

## Xulosa

0–10 bosqichlar bajarildi. Sayt hech qanday tashqi kalitsiz lokalda toʻliq ishlaydi (mock AI).
`npm run check` yashil, 96 ta API testi va 8 ta brauzer testi oʻtdi.
**Haqiqiy kalitlar bilan va Railway da hech narsa sinalmagan.** Deploy va push qilinmagan.

## Nima qilindi

| Qism | Mazmuni |
|---|---|
| Kirish | Telegram, Google, faqat developmentda "Test kirish"; ro‘yxatdan o‘tish bonusi |
| Xizmatlar | Insho (jonli matn), taqdimot (.pptx, preview, PDF), referat va mustaqil ish (.docx: titul, mundarija, adabiyotlar) |
| Wizard | Qadam-baqadam savollar, qoralama, jonli narx, mavzu taklifi, manba fayl yuklash |
| AI yordamchi | Chat orqali xuddi shu savollar va tasdiqlash |
| Navbat | Progress, xatoda pul avtomatik qaytadi |
| Balans | Asosiy/bonus, karta orqali chek yuborish, promokod, tarix; butun soʻm, ikki marta yechilmaydi |
| Aloqa | Referal, bildirishnomalar, yordam, Telegram bot |
| Admin | Dashboard va grafiklar, foydalanuvchilar, toʻlovlar, ishlar, narxlar, promokodlar, eʼlonlar, yordam, referal, API sarfi, audit |
| Dizayn | uz/ru/en, tungi rejim, telefonga mos |
| Deploy | Ikki Dockerfile, `railway.json`, migratsiyalar avtomatik, `README.md` |

Qarorlar va sabablari: `DECISIONS.md`. Skrinshotlar: `docs/screenshots` (`mobil-*`, `*tungi*`).

## Nima sinaldi va qanday

- **`npm run check`:** typecheck, lint, 96 ta API testi (haqiqiy Postgres bilan: pul amallari,
  navbat, fayllar, toʻlov, chat, referal, admin huquqlari va audit), production build.
- **`npm run e2e`:** 8 ta Playwright testi (Chromium, mock AI). Yakuniysi: referal bilan
  roʻyxatdan oʻtish → bonus → insho → mablagʻ yetmasligi → chek → admin tasdigʻi → balans →
  taqdimot → referat → referal mukofoti → admin dashboard; 390px va tungi rejimda gorizontal
  surilish yoʻqligi. Topshiriqdagi tartibdan farqi: bonus taqdimotga yetmagani uchun chek oldinroq.
- **Lokal Docker (production rejimi):** ikkala image yigʻildi; migratsiyalar avtomatik qoʻllandi;
  web → API proksisi ishladi; dev-login 404; 19 MB fayl yuklandi; LibreOffice bilan PPTX → PDF.
  Insho, referat va taqdimot sahifalari rasmga aylantirib koʻz bilan tekshirildi.
- **`npm audit`:** 0 zaiflik.

### 10-bosqichda topilib tuzatilgan jiddiy nuqsonlar

1. Forma maydonlarining stili umuman aniqlanmagan edi (hamma joyda chegarasiz input).
2. 10 MB dan katta fayl yuklash web proksisi orqali cheksiz osilib qolardi.
3. Referatda 1.5 satr oraligʻi qoʻllanmagan, shahar-yil mundarija betiga tushgan,
   mundarija bet raqamlari xato edi.
4. API Railway ichki tarmogʻida (IPv6) koʻrinmas edi.

## Nima sinalmadi

| Narsa | Sabab |
|---|---|
| Anthropic va Groq javoblari: sifat, oʻzbek tili, narx hisobi | Kalit yoʻq |
| Pexels rasmlari | Kalit yoʻq |
| Telegram login, bot xabarlari, fayl yuborish | Token va ochiq domen yoʻq (bot faqat soxta tarmoq bilan sinalgan) |
| Google OAuth | Client ID yoʻq |
| Railway deploy, `TRUST_PROXY=2`, Volume | Deploy qilinmadi |
| Microsoft Word / PowerPoint da ochilishi | Faqat LibreOffice bilan tekshirildi |
| ru/en interfeysining koʻrinishi | Tarjimalar bor, brauzerda koʻz bilan koʻrilmagan |
| Safari, Firefox, haqiqiy telefon, katta yuklama | Qilinmadi |

## Sizdan kerak boʻladigan kalitlar

| Kalit | Qayerdan | Nimaga |
|---|---|---|
| `ANTHROPIC_API_KEY` + `AI_PROVIDER=anthropic` | console.anthropic.com → API Keys | Haqiqiy matn (**ishga tushirishdan oldin shart**) |
| `GROQ_API_KEY` (muqobil) | console.groq.com/keys | Bepul tarifli AI |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` | @BotFather → `/newbot`, keyin `/setdomain` | Kirish va bot |
| `ADMIN_TELEGRAM_IDS` | @userinfobot | Admin panel (**productionda shart**) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google Cloud Console → Credentials | Google bilan kirish |
| `PEXELS_API_KEY` | pexels.com/api | Taqdimot rasmlari |
| `CARD_NUMBER`, `CARD_HOLDER` | Oʻz kartangiz | Toʻlov qabul qilish |
| GitHub va Railway hisoblari | github.com, railway.com | Deploy (`README.md` da qadamlar) |

## Ochiq muammolar va ogohlantirishlar

- **Productionda AI kaliti shart:** `mock` yoki kalitsiz boʻlsa yangi ishlar qabul qilinmaydi (503),
  saytda xabar, admin dashboardda qizil ogohlantirish chiqadi. Kalit notoʻgʻri yoki muddati oʻtgan
  boʻlsa buni oldindan aniqlamaydi: ish xato beradi va pul qaytadi.
- **AI adabiyotlar roʻyxati** toʻqib chiqarilgan boʻlishi mumkin; foydalanuvchi tekshirishi kerak.
- **Dev baza eski loyiha bilan umumiy:** `akadembot` bazasiga faqat qoʻshuvchi migratsiyalar
  qoʻllandi. `C:\dev\student` va uning 3000/4000 serverlariga tegilmadi.
- Toʻlov qoʻlda tasdiqlanadi; chekning haqiqiyligini admin bank ilovasidan tekshirishi kerak.
- Mundarija bet raqamlari taxminiy (Word da "Maydonni yangilash" aniqlaydi).
- Ishlatilmay qolgan yuklamalar avtomatik oʻchirilmaydi; zaxira nusxa sozlanmagan.
- Web da toʻliq Content-Security-Policy yoʻq; API konteyneri root foydalanuvchida ishlaydi.
- `package-lock.json` zaifliklarni yopishda qaytadan yaratildi; `deepmerge-ts` va `image-size`
  `overrides` bilan major versiyaga koʻtarilgan.
- AI xarajati `apps/api/src/ai/cost.ts` dagi narxlar boʻyicha; Anthropic Console bilan solishtiring.
- Admin panel faqat oʻzbekcha.

## Keyingi versiya uchun takliflar

1. Avval: haqiqiy AI bilan 20–30 ta ish yaratib sifat va tannarxni oʻlchash, narxlarni moslash.
2. Click va Payme (`PaymentProvider` interfeysi tayyor) — qoʻlda tasdiqlash oʻrniga.
3. Testlar, krossvord, konspekt, dars rejasi.
4. Kurs ishi va tezis (uzun hujjat uchun boʻlimma-boʻlim tekshiruv bilan).
5. Tarjima va rezyume.
6. Premium/PRO: AI rasmlar.
7. Taqdimotni chat orqali tahrirlash.
