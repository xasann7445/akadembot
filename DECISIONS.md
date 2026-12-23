# Qarorlar jurnali

Format: **savol** → tanlov → sabab. Oxirida ochiq muammolar.

## 0-bosqich: loyihani topish

- **Eski loyiha qayerda?** → `C:\dev\student` dan ko'chirildi. → Desktop'da `apps/api` va `packages/shared` bor papka yo'q. Ishlayotgan baza konteynerining yorlig'i `Desktop\New folder (3)` ni ko'rsatadi, lekin bu papka endi mavjud emas; `C:\dev\student` esa o'sha loyiha (compose nomi `akadembot`, port 5439, "1-bosqich" commiti). Eski papka o'zgartirilmadi.
- **Eski `.git` tarixini ko'chirish kerakmi?** → Yo'q, yangi tarix. → Topshiriq birinchi commit sifatida `TASK.md` ni talab qiladi. Eski tarix eski papkada turibdi.
- **Sessiya boshida papkada ko'ringan `TASK.md` va `PROGRESS.md`?** → Yangidan yozildi. → Birinchi ko'rikda ikkalasi ham bor edi (19:04), 19:10:34 da papka bo'shab qoldi; ularni bu sessiya o'chirmagan va o'qishga ham ulgurmagan. `TASK.md` sessiya jurnalidagi xabardan aynan tiklandi (faqat `pasted_content` teglari olib tashlandi).
- **3000/4000 portlarni eski loyihaning dev serverlari band qilgan** → To'xtatilmadi; tekshiruvlar 3100/4100 (e2e: 3200/4200) portlarida. → Foydalanuvchi ishga tushirgan jarayonlarga tegmaslik. Loyihaning standart portlari o'zgarmadi.
- **Testlar qaysi bazada?** → Shu konteyner ichida alohida `akadembot_test` va `akadembot_e2e` bazalari. → Dev ma'lumotlariga tegmaslik; volume nomi o'zgarmaydi.
- **Lint yo'q edi** → ESLint 9 (flat config) + typescript-eslint + Next va React Hooks qoidalari.

## 2-bosqich: wizard va balans

- **Wizard matnlari qayerda?** → `packages/shared/src/wizards.ts` ichida, uch tilda. → Bitta config'ni web ham, server tekshiruvi ham, chat yordamchisi ham ishlatadi.
- **Qaysi balans avval sarflanadi?** → Avval bonus, keyin asosiy. → Foydalanuvchi uchun foydali; Premium/PRO uchun `realOnly` bayrogʻi tayyor.
- **hold/capture qanday ifodalanadi?** → `Job.chargeState` (HELD → CAPTURED yoki REFUNDED). Pul `hold` paytida yechiladi, `capture` holatni yopadi. → Har harakat `LedgerEntry` da, kalitlar `hold:<job>` / `refund:<job>` takrorlanmaydi.
- **Bir foydalanuvchiga bitta faol ish** → Ikkinchi ish rad etiladi (409), navbatga qoʻyilmaydi. → 1-bosqich migratsiyasidagi qisman unique indeks buni poyga holatida ham kafolatlaydi.
- **Narx wizard davomida oʻzgarsa?** → Brauzer koʻrsatgan narx yuboriladi; farq boʻlsa 409 `price_changed`. → Foydalanuvchi koʻrmagan summa yechilmaydi.
- **Til daraja slideri, turlar** → "maktab/OTM" va "IELTS/SAT" alohida bitta variant. → Topshiriqdagi roʻyxatga mos.
- **Slayd maketlari** → `packages/shared/src/deck.ts`; brauzer preview (SVG) va `.pptx` bitta koddan. → Preview fayldan farq qilmaydi, alohida rasm saqlash shart emas.
- **Anthropic parametrlari** → `claude-haiku-5-5`; matn uchun `effort: low`, JSON uchun majburiy tool chaqiruvi + `strict: true`; `max_tokens` ga fikrlash uchun 2000 zaxira. Narx: $0.10/$0.50 (1M token, 100K gacha), uzun soʻrovda $0.50/$2.50.
- **Groq modeli** → `openai/gpt-oss-120b` (`GROQ_MODEL` bilan almashtiriladi). → 2026-yil manbalari Llama modellari bepul tarifdan chiqqanini, gpt-oss-120b qolganini aytadi: [localaimaster](https://localaimaster.com/blog/groq-api-free-guide), [plugsky](https://plugsky.com/articles/free-groq-api-limits). Bepul limit (≈8000 token/daqiqa) uchun 429 da kutib qayta uriniladi. Haqiqiy kalit bilan sinalmagan.
- **Kalit yoʻq boʻlsa** → `AI_PROVIDER` dan qatʼi nazar mock ishlaydi, logda ogohlantirish.

## 3-bosqich

- **E2E qayerda ishlaydi?** → alohida portlar (web 3200, api 4200) va `akadembot_e2e` bazasi → eski loyiha serverlari 3000/4000 ni band qilgan, dev bazaga tegmaslik kerak.
- **Mock matn qanday boʻlsin?** → gaplar hovuzi, mavzu faqat qisqa shaklda takrorlanadi → natija oʻqiladigan va soʻz soni tanlovga mos.

## 4-bosqich

- **"Sahifa soni" nimani bildiradi?** → titul, reja va rahmat slaydlari bilan birga jami → foydalanuvchi faylda aynan shuncha slayd koʻradi.
- **Preview va .pptx bir xil boʻlishi uchun?** → bitta `layoutSlide` (packages/shared) ikkalasini ham chizadi.
- **Mock statistikalar** → faqat tuzilma sonlari (boʻlimlar soni va h.k.) → uydirma fakt chiqmasin. Haqiqiy AI ga ham faqat ishonchli raqam bersin deb yozilgan.
- **PDF qachon yasaladi?** → tugma bosilganda (`POST /api/jobs/:id/pdf`), natija saqlanadi → har ishda LibreOffice ni ishga tushirish shart emas. LibreOffice topilmasa (SOFFICE_PATH yoki PATH) tugma koʻrinmaydi.
- **Railway da LibreOffice** → API servisi Dockerfile orqali yigʻiladi va unga `libreoffice-impress` hamda shriftlar (`fonts-dejavu`, `fonts-liberation`, `fonts-crosextra-carlito`, `fonts-crosextra-caladea`) oʻrnatiladi.

## 5-bosqich

- **Bet soni qanday ushlanadi?** → 1 bet ≈ 270 soʻz (TNR 14, 1.5 interval); titul, mundarija va adabiyotlar alohida hisoblanadi → haqiqiy bet soni ±1–2 farq qilishi mumkin.
- **Mundarija sahifa raqamlari** → taxminiy yoziladi, Word da "Maydonni yangilash" (F9) aniqlaydi → serverda sahifalash dvigateli yoʻq.
- **Adabiyotlar roʻyxati** → AI ga faqat ishonchli manbalar buyuriladi, mockda umumiy yozuvlar; foydalanuvchi fayllari roʻyxat boshiga qoʻshiladi → uydirma kitob chiqmasin. Haqiqiy AI javobini baribir tekshirish kerak.
- **Manba matni chegarasi** → anthropic/mock 40 000, groq 8 000 belgi, fayllar orasida teng boʻlinadi → bepul tarif cheklovi.
- **Skanerlangan PDF** → sahifasiga oʻrtacha 50 belgidan kam matn boʻlsa ogohlantiriladi (OCR yoʻq).
- **Boshqa tillardagi hujjat yozuvlari** → uz, kirill, ru, en uchun qatʼiy; qolganlari uchun AI mundarija bilan birga qaytaradi.

## 6-bosqich

- **Summa chegarasi** → 1 000 – 5 000 000 soʻm, kutilayotgan soʻrov 3 tagacha → spam va xato kiritishdan himoya.
- **CARD_NUMBER boʻsh boʻlsa** → devda namuna karta (ogohlantirish bilan), productionda toʻldirish yopiq → haqiqiy pul notoʻgʻri kartaga ketmasin.
- **Foizli promokod qachon ishlaydi?** → keyingi tasdiqlangan toʻlovga, bir marta, bonus balansga → toʻlovsiz foiz hisoblab boʻlmaydi.
- **Bir chekni qayta yuborish** → faylning SHA-256 izi saqlanadi, admin panelda ogohlantirish chiqadi; avtomatik rad etilmaydi (qarorni admin beradi).

## 7-bosqich

- **Chat qanday boshqariladi?** → niyatni AI aniqlaydi, savollar esa wizard config dan qatʼiy tartibda beriladi → narx va tekshiruv wizard bilan bir xil, AI buyurtmani oʻzgartira olmaydi.
- **Xabardan olinadigan maʼlumot** → xizmat, mavzu, fan, til, hajm; chegaradan tashqari qiymat tashlab yuboriladi va savol sifatida soʻraladi.
- **Taqdimotdagi "AI aniqlashtirsinmi?"** → chatda soʻralmaydi → suhbat qisqa boʻlsin.
- **Takroriy tasdiqlash** → `chat:<suhbat>:<buyurtma>` kaliti → ikki marta bosilsa ham bitta ish.
- **Boʻsh suhbatlar** → sahifaga kirishda yozuv yaratilmaydi, faqat birinchi xabar yoki tanlovda.

## 8-bosqich

- **Referal kodi** → foydalanuvchi IDsi; `?ref=` 30 kunlik cookie da, birinchi havola ustun; bot `/start ref_ID` esa `BotUser` jadvalida.
- **Referal puli qayerga?** → bonus balansga (naqdlashtirib boʻlmaydi) → soxta hisoblar bilan suiisteʼmol zarari cheklangan. Baribir admin kuzatishi kerak.
- **12 oy qachondan?** → doʻst roʻyxatdan oʻtgan kundan.
- **Telegramga yuborish** → ish tayyor boʻlganda avtomatik (hisob bogʻlangan boʻlsa) va sahifadagi tugma orqali. Haqiqiy token bilan sinalmagan, soxta `fetch` bilan test qilingan.
- **Bot long polling** → webhook sozlash shart emas; API servisi bitta nusxada ishlashi kerak (`TELEGRAM_BOT_POLLING`).
- **Eʼlonlar** → har foydalanuvchiga alohida bildirishnoma yoziladi → oʻqilgan holati uchun qoʻshimcha jadval shart emas.

## 9-bosqich

- **Admin panel tili** → faqat oʻzbekcha → uni faqat loyiha egasi ishlatadi; foydalanuvchi interfeysi uz/ru/en.
- **Daromad nima?** → tasdiqlangan toʻlovlar (kassa tushumi); sof foyda = daromad − AI xarajati (`fx.usdUzs` kursi). Alohida "Xizmat savdosi" — yakunlangan ishlar narxi (bonus bilan). Server va boshqa xarajatlar hisobga olinmaydi.
- **"Hafta" va "oy"** → oxirgi 7 va 30 kun, Toshkent vaqti.
- **Xato ishni qayta ishga tushirish** → bepul (pul allaqachon qaytgan).
- **Bloklash** → sessiyalar oʻchiriladi, qayta kirish 403; adminni bloklab boʻlmaydi.
- **Audit** → barcha oʻzgartiruvchi amallar; koʻrish (GET) yozilmaydi.

## 10-bosqich

- **Railway build** → har servisga alohida Dockerfile (`apps/api/Dockerfile`, `apps/web/Dockerfile`, `railway.json`), nixpacks emas → LibreOffice va shriftlarni aniq boshqarish, lokal `docker build` bilan sinash mumkin.
- **Migratsiyalar** → API konteyneri ishga tushganda `prisma migrate deploy`.
- **API konteyneri root foydalanuvchida** → Railway Volume root egaligida ulanadi.
- **Katta fayl** → Next proksisi standart 10 MB da tanani kesib, soʻrov osilib qolardi. Chegara 25 MB ga oshirildi (`middlewareClientMaxBodySize`); API 20 MB dan kattasini 413 bilan rad etadi. 25 MB dan katta toʻgʻridan-toʻgʻri soʻrov 413 yoki 500 bilan tugaydi (brauzer bunday faylni yubormaydi).
- **DOCX satr oraligʻi** → `lineRule: auto` majburiy, aks holda LibreOffice 1.5 intervalni 18 pt deb oʻqiydi.
- **Bogʻliqlik zaifliklari** → asosiy paketlar major yangilanmadi; ichki bogʻliqliklar `overrides` bilan yangilandi (postcss, effect, deepmerge-ts, image-size). `deepmerge-ts` va `image-size` uchun bu major sakrash: testlar, build, migratsiya va hujjat yaratish tekshirildi.
- **Yakuniy E2E tartibi** → inshodan keyin bonus taqdimotga yetmaydi, shuning uchun chek → admin tasdigʻi → taqdimot → referat.

## Productionda AI sozlanmagan holat

- **Qachon toʻxtaydi?** → `NODE_ENV=production` va amaldagi provayder `mock` (tanlangan kalit yoʻq boʻlsa ham shu) → bitta shart: `ai/availability.ts`.
- **Nima toʻxtaydi?** → wizard va chatdan ish yaratish, adminning qayta ishga tushirishi (503 `generation_unavailable`).
- **Navbatda qolgan ishlar** → mock bilan bajarilmaydi, xatoga oʻtadi va pul qaytadi → ushlangan pul osilib qolmasin.
- **Bepul AI yordamchilari** (mavzu taklifi, chatda niyatni aniqlash) → oʻzgartirilmadi: pul yechilmaydi.
- **Balans toʻldirish** → ochiq qoldi: talab faqat generatsiyaga tegishli.

## Ochiq muammolar

Toʻliq roʻyxat: `REPORT.md` → "Ochiq muammolar va ogohlantirishlar".

## Titul va matn sifati

- **Titul ismlari** → barcha ish turida `author` qadami (referatdagi `student` oʻrniga), profildan faqat brauzerda oldindan toʻldiriladi. → Boʻsh qoldirilgan ism titulga chiqmasin.
- **Referat yozuvi** → oʻzbekchada «Bajardi» oʻrniga «Tayyorladi». → Hamma hujjatda bir xil.
- **Hajm nazorati** → 90% dan kam boʻlim koʻpi bilan 2 marta toʻliq qayta yoziladi; qoʻshimcha soʻrov xato bersa, bor matn qoladi.
- **Doimiy slayd sarlavhalari** → `documents/labels.ts` dagi tillar uchun koddan; boshqa tillarda sarlavhani AI beradi, «Tayyorladi» kabi yozuvsiz faqat ism qoʻyiladi.
- **Adabiyotlar** → AI faqat `documents/sources.ts` dagi manbalar identifikatorini tanlaydi; muallif va kitob nomi yozilmaydi. Yangi sayt qoʻshishdan oldin ochilishini tekshiring.
- **Imlo** → oʻzbekcha lotin natijalarda apostroflar `ʻ`/`ʼ` ga oʻtadi; bir tirnoqqa olingan soʻz `«…»` ga.
- **Uzun matn** → 115% dan oshsa 2 martagacha qisqartirish soʻraladi, keyin ham uzun boʻlsa abzas oxiridagi gaplar qirqiladi.
- **Referat beti** → norma 240 soʻz/bet (20 betdan keyin +20 soʻz). Word da mock matn bilan oʻlchangan: 5–40 bet, ±1.
- **Qisqa matn** → butunlay qayta yozdirilmaydi, faqat davomi soʻralib yakuniy abzasdan oldin qoʻshiladi (Groq qayta yozishda ~400 soʻzdan oshmagan edi).

## Admin panel: Shablonlar

- **Import mantiqi qayerda?** → `apps/api/src/templates/import.ts` (kutubxona: `.pptx` bufer → theme JSON, bezak rasmlari, 3 preview). `npm run templates:import` va admin yuklash bitta funksiyani (`importTemplate`) ishlatadi. → Ikki xil kod boʻlmasin.
- **Bir vaqtda bitta import** → kutubxonadagi promis zanjiri (navbat), har biriga 5 daqiqa chegarasi. Server qayta ishga tushsa `processing` qolganlar davom ettiriladi. → Alohida ish jadvali shart emas.
- **Shrift moslashtirish** → `templates/fonts.ts` jadvali: nostandart shriftlar Windows/PowerPoint shriftlariga (Poppins/Montserrat → Century Gothic, Open Sans → Segoe UI, serif → Georgia/Cambria va h.k.). Funksiya ichida qoʻllanadi, shuning uchun git dagi shablonlar ham qayta importda yangilanadi. Hozirgi git shablonlari qayta import qilinmadi (ularning natijasi oʻzgarmadi).
- **Ichki shablonlar** → kodda qoladi; bazadagi `Template` jadvaliga (`builtin=true`) birinchi soʻrovda yoziladi: yoqish/oʻchirish va tartib uchun. Oʻchirib boʻlmaydi.
- **Yuklangan shablon ichida dizayn** → `Template.theme` (JSON). Taqdimot yaratilganda `DeckData.themeData` ga nusxalanadi: shablon keyin oʻchirilsa ham eski taqdimot koʻrinadi. Bezak rasmlari faylda qoladi, shuning uchun shablon oʻchirilsa eski taqdimotda bezak rasmi yoʻqoladi (matn va ranglar qoladi). Qabul qildik.
- **Rasm havolasi** → `@<id>/<fayl>` (git dagilar `<slug>/<fayl>`). Veb `/api/templates/<id>/asset/<fayl>` orqali oladi, `Cache-Control: max-age=86400`. Fayl nomi regex bilan tekshiriladi, yoʻl chiqib ketmaydi.
- **403 va 404** → boshqa admin yoʻllari begonaga 404 qaytaradi (yoʻl yoʻqdek). Shablon yoʻllari topshiriq boʻyicha 403 (kirmagan 401) qaytaradi, shuning uchun umumiy `requireAdmin` dan oldin ulangan.
- **60 MB yuklash** → API: faqat shu yoʻlda multer 60 MB (boshqa yoʻllar oʻzgarmagan, JSON 200 KB). Veb: Next proksi chegarasi (25 MB) global, shuning uchun yuklash `/api/admin/template-upload` route handler orqali oqim sifatida API ga uzatiladi; boshqa `/api` yoʻllari proksi chegarasi oʻzgarmadi.
- **Standart shablonlar** → admin yuklagan shablon Standart darajaga ham qoʻyilishi mumkin; u Premium kabi dizayn bilan chiziladi, lekin narx Standart boʻyicha.
- **Yashirilgan shablon bilan yaratilgan ish** → ish yaratishda shablon yoqilgan va tayyor boʻlishi shart (400). Ish navbatda turganda yashirilsa, ish baribir shu shablon bilan tugaydi.
- **ZIP-bomba** → ochilgan hajm ZIP katalogidagi eʼlon qilingan oʻlchamdan ochmasdan hisoblanadi (300 MB, 3000 fayl), alohida XML 20 MB, rasm 30 MB; haqiqiy ochilgan hajm ham tekshiriladi. Sinovda chegara vaqtincha pasaytiriladi (300 MB ni xotirada yaratmaslik uchun).
- **Xavfsiz XML** → `<!DOCTYPE`/`<!ENTITY` boʻlsa rad etiladi, parser `processEntities: false`.
- **sharp va fast-xml-parser** → `devDependencies` dan `dependencies` ga koʻchirildi: endi ish vaqtida kerak (Docker `npm ci --include=dev` boʻlgani uchun ham ishlagan, lekin toʻgʻrisi shu).
- **Docker sinovi** → mahalliy `docker build` bu kompyuterda `npm ci` bosqichida toʻxtaydi: Docker Desktop tarmogʻida TLS sertifikat tekshiruvi buziladi (`UNABLE_TO_VERIFY_LEAF_SIGNATURE`, npm "Exit handler never called"), bu loyiha kodiga bogʻliq emas. TLS tekshiruvini oʻchirib aylanib oʻtilmadi. Muqobil: Dockerfile oʻzgarishsiz (Debian bookworm, glibc: sharp tayyor binar fayli ishlaydi; SVG previewlar uchun fonts-dejavu/liberation bor; `sharp` va `fast-xml-parser` endi `dependencies` da, `npm ci --include=dev` ikkalasini ham oʻrnatadi). Tekshiruv Railway build va `/api/health` orqali: API ishga tushganda `sharp` import qilinadi, yuklanmasa server ishga tushmasdi.

## Shablon oʻchirish va qayta import (2026-12-06)
- Git dagi 17 shablon yangi shrift jadvali bilan qayta import qilindi (`npm run templates:import`); previewlar tekshirildi.
- Oʻchirish: shablon bilan yaratilgan (oʻchirilmagan) taqdimot ishlari soni `Job.input.template = slug` boʻyicha sanaladi (`templateUsage`).
  Ish bor boʻlsa: baza yozuvi oʻchadi (roʻyxat va wizarddan yoʻqoladi), `assets/` qoladi (eski taqdimot pptx/koʻrinishi buzilmasin), `source.pptx` va previewlar oʻchadi.
  Ish yoʻq boʻlsa: butun papka oʻchadi. Admin oynasi «N ta ishda ishlatilgan» deb ogohlantiradi.
- Cheklov: bir xil slug bilan qayta yuklansa, eski ishlar yangi shablon hisobiga ham qoʻshiladi (faqat ogohlantirish soni).

## Claude API va xizmat boshiga AI modeli (2026-12-11)
- Provayder: `AI_PROVIDER=anthropic`, `ANTHROPIC_MODEL=claude-haiku-5-5` (lokal `.env` va Railway `@akadembot/api`). Kalit faqat env da; kodda, logda, gitda yoʻq.
- Xizmat boshiga model: `Setting` jadvalida `ai.model.<slot>` (butun son: 0 Haiku, 1 Sonnet, 2 Opus; sukut 0). Yangi jadval/migratsiya kerak boʻlmadi, mavjud admin sozlamalari mexanizmi ishlatiladi. Slotlar: essay, referat, independent_work, presentation_standard, presentation_premium, summary, topic_suggest, chat.
- `trackedAi` har chaqiruvda sozlamani oʻqiydi (`aiModelKey`) va `provider.withModel()` bilan model almashtiradi, shuning uchun admin oʻzgartirsa deploy kerak emas. `ApiUsage.model` haqiqiy ishlatilgan modelni yozadi.
- Narxlar (1M token): Haiku 5.5 $0.10/$0.50, Sonnet 5.5 $2/$10, Opus 5.5 $4/$20 (cost.ts; Haiku uchun 100K+ kirishli soʻrovlarga eski qimmatroq tarif saqlangan). Fikrlash: `effort: low` (matn), JSON da majburiy tool (fikrlashsiz).
- Referat va mustaqil ish: asosiy narx 4 000 (migratsiya admin oldin saqlagan qiymatni ham yangilaydi). Yangi foydalanuvchi bonusi 3 000 < 4 000, shuning uchun e2e da balans toʻldiriladi.
- Dashboard: xizmat boshiga oʻrtacha narx, AI xarajati (soʻm) va foyda foizi (oxirgi 30 kun, haqi olingan ishlar; AI xarajati `ApiUsage` ni ishga bogʻlab hisoblanadi).

## AI koʻrsatmalari (2026-12-12)
- Yangi jadval `AiInstruction(slot, text)` (migratsiya `20261212100000`): matn xizmat boshiga (2026-12-14 dan 50 000 belgigacha). Slotlar model slotlari bilan bir xil (8 ta, konspekt ham).
- Qoʻshish nuqtasi `trackedAi`: har AI chaqiruvida slot (`aiSlot`) boʻyicha matn oʻqiladi va `system` oxiriga "\n\nQo'shimcha qoidalar:\n<matn>" qoʻshiladi (JSON sxemasi va promptlar tegmaydi; boʻsh boʻlsa hech narsa). Bazadan har safar oʻqiladi, shuning uchun deploy kerak emas.
- "Asosiy promptni koʻrish": `baseSystemPrompt(slot)` (oʻzbekcha til bilan system prompt; foydalanuvchi prompti ish ma'lumotiga bogʻliq, koʻrsatilmaydi). Rollar `ROLES` ga chiqarildi, generatorlar shuni ishlatadi.
- Audit: `ai.instructions` (oʻzgargan slotlar, eski/yangi matn 300 belgigacha).

## Shablonlarni tozalash va daraja "Ikkalasi" (2026-12-13)
- Kodda yozilgan 8 ta oddiy Standart shablon (`DECK_THEMES`: zumrad, tun, qum, dengiz, grafit, anor, binafsha, oq) va ularning faqat shu shablonlar uchun ishlatilgan bezak kodi (`decorate`) olib tashlandi. Ularning rasm/preview fayllari yoʻq edi (koddan chizilardi). Hujjat (insho/referat) shablonlari boshqa narsa, tegilmadi.
- Qolgani: `templates/premium/*.pptx` dan import qilingan (17 ta) va admin yuklaganlar. "Tasodifiy" faqat yoqilgan va shu darajaga tegishli shablonlardan tanlaydi.
- Eski ishlar: tayyor .pptx/.pdf fayllari saqlanadi (yuklab olinadi). Veb koʻrinish uchun dizayn topilmasa neytral `FALLBACK_THEME` ishlatiladi (xato yoʻq; ranglar eski dizayndan farq qiladi, chunki eski ranglar kodda saqlanmadi). Bazadagi eski nomlarga havola xato bermaydi.
- Daraja: `Template.tier` endi `standard | premium | both`. Admin ichki shablonning ham darajasini oʻzgartira oladi (nomi emas). Ichki (git) shablonlar migratsiyada `both` ga oʻtkazildi; eski 8 ta ichki qator migratsiya va `ensureBuiltins` bilan oʻchiriladi.
- Daraja uchun yoqilgan shablon qolmasa: `GET /api/templates/tiers` → `{standard, premium}`; wizard tier kartasini "Tez orada" qiladi va ochiq darajani avtomatik tanlaydi; server ish yaratishda `service_unavailable` (400) qaytaradi, shuning uchun ish xato bilan tugamaydi. Cheklov: AI yordamchi chat tier qadamida bu holatni hali dinamik hisobga olmaydi (server baribir rad etadi).

## 2026-12-14 — AI ko'rsatmalari: 50 000 belgi, hisoblagich, prompt caching
- Chegara 2000 → 50 000 belgi (`AI_INSTRUCTION_MAX`); faqat baza/serverni himoya qiladi. Baza maydoni `TEXT` (Postgres) — cheklovsiz, migratsiya kerak emas. `/api/admin/ai-instructions` uchun JSON chegarasi 2 MB (qolgan yoʻllar 200 KB).
- Maydon ostida hisoblagich: belgi, taxminiy token (3 belgi ≈ 1 token), bitta AI chaqiruviga qoʻshimcha kirish xarajati soʻmda (joriy model narxi × `fx.usdUzs`) va keshdan keyingi (×0,1) narx. Ish boshiga umumiy xarajat chaqiruvlar soniga bogʻliq (taqdimotda bir necha chaqiruv).
- Anthropic: `system` bitta `cache_control: ephemeral` bloki (asosiy prompt + admin ko'rsatmasi). Tools system'dan oldin keladi, shuning uchun JSON chaqiruvlarida ham kesh ishlaydi. Modelning minimal kesh uzunligidan qisqa promptlar keshlanmaydi (xatosiz). Kesh oʻqish/yozish tokenlari `ApiUsage` da va `costUsd` da (oʻqish 0,1×, yozish 1,25×) hisobga olinadi.

## Ichki shablonlar va Standart/Premium olib tashlandi (2026-12-08)
- 17 ta ichki (git dagi) shablon, `templates:import` skripti, `apps/api/assets/premium` va `apps/web/public/premium` olib tashlandi. `ensureBuiltins` yoʻq: ilova ishga tushganda shablon yaratmaydi yoki tiklamaydi. Hamma shablon admin paneldan yuklanadi va `FILES_DIR/templates/<id>/` ga yoziladi (Railway: Volume `/data`, `FILES_DIR=/data/files`).
- Migratsiya `20261216100000_single_presentation` bazadagi `builtin=true` shablon qatorlarini oʻchiradi. Eski ishlar: tayyor .pptx/.pdf fayllari oʻzgarmaydi va yuklab olinadi. Admin yuklagan shablon bilan yaratilganlar `result.themeData` bilan toʻliq koʻrinadi; ichki shablon bilan yaratilganlar veb koʻrinishda neytral `FALLBACK_THEME` bilan chiziladi (bezak rasmlari endi yoʻq).
- Shablon yoʻq boʻlsa: `GET /api/templates/available` → `{ available }`; wizard xabar koʻrsatadi va "Yaratish" tugmasini oʻchiradi; server "Tasodifiy" tanlovida `no_templates` (400), yoʻqolgan tanlangan shablonda `invalid_input` (400) qaytaradi — ish yaratilmaydi, pul yechilmaydi.
- Standart/Premium boʻlinishi yoʻq: wizardda `tier`/`premiumTemplate` qadamlari, `isRealOnly`/`realOnly` (Premium faqat asosiy balansdan), `/templates/tiers`, admin daraja tanlovi/filtri/belgisi olib tashlandi. Yoqilgan hamma shablon hammaga koʻrinadi. Bonus balansdan ham toʻlash mumkin.
- Narx: bitta `price.presentation` (sukut 3 000). Migratsiya admin saqlagan `price.presentation.standard` qiymatini koʻchiradi. AI modeli `ai.model.presentation` va koʻrsatma sloti `presentation` ham Standart slotidan koʻchirildi. Eski `*.premium` / `presentation_premium` qatorlari bazada qoldi (ishlatilmaydi).
- Maʼruzachi izohi (`notes`, 3–5 gap) har bir taqdimotga qoʻshiladi; `max_tokens` har slayd uchun izoh tokenlarini doim hisobga oladi. Matn hajmi tanlovi qoldi.
- `Template.tier` va `Template.builtin` ustunlari ishlatilmaydi, lekin bazadan **oʻchirilmadi** (oʻchirishdan oldin egasi bilan kelishiladi). DeckTheme ichidagi `premium` maydoni dizayn maʼlumoti (titul/kontent/yakun rollari) — eski natijalarda saqlangani uchun nomi oʻzgartirilmadi.
- Testlar ichki shablonga bogʻliq emas: `test/template-fixture.ts` pptxgenjs bilan kichik 2 slaydli `.pptx` yasab admin yuklash yoʻli bilan qoʻshadi. E2E serveri (`e2e/start-api.mjs`) `e2e/fixtures/template.pptx` ni xuddi shunday yuklaydi ("Sinov dizayni"). `slides:check` bazadagi tayyor shablonlarni tekshiradi (`--theme slug,slug`), shablon boʻlmasa neytral dizaynni.
- Fon maketlari: import avval .pptx dagi "title" va "content" maketlarini (slideLayout; nomi boʻyicha, boʻlmasa PowerPoint turi `title` / `obj`) oladi: maket foni (yoki master foni), master bezaklari (`showMasterSp` oʻchirilmagan boʻlsa) va maket bezaklari. Maket boʻlmasa yoki boʻsh boʻlsa (oq fon, bezaksiz — Canva fayllari) titul = 1-slayd, kontent = 2-slayd. Admin fon slaydini qoʻlda tanlasa, slayd ishlatiladi. Admin panelda qaysi maketdan olingani yoziladi. Avval yuklangan shablonlar qayta import qilinmaguncha eski dizaynida qoladi.
- Xavfsiz hudud: admin bergan qiymat aynan saqlanadi va ishlatiladi. Avval 80×76% dan kichigi jimgina kattalashtirilardi va slayddan chiqqani surilardi; endi bunday qiymat `safe_too_small` / `invalid_input` (400) bilan rad etiladi. 80×76% chegarasi qoldi: limitlar shu hududga sigʻadigan qilib tanlangan. Titul va «Rahmat» sarlavhasining shablondagi joyi admin hududi bilan kesiladi, sarlavha hudud pastidan chiqmaydi. Sahifa raqami avvalgidek hudud ostida turadi.
- Shablonni oʻchirish (2026-12-08): avval ishlatilgan shablon faqat nofaol qilinardi (soft delete, `usedBy > 0`). Endi "Oʻchirish" (tasdiqlash oynasi bilan) shablonni butunlay oʻchiradi: roʻyxat, `Template` qatori va `FILES_DIR/templates/<id>/` (asl .pptx, bezak rasmlari, previewlar). Shu tranzaksiyada eski ishlar natijasidan `themeData` olib tashlanadi (oʻchgan rasmlarga havola qolmasin) — saytda neytral `FALLBACK_THEME` bilan koʻrinadi; tayyor .pptx ish faylida saqlangan, PDF undan yasaladi, shuning uchun yuklab olish oʻzgarmaydi. Navbatdagi/tayyorlanayotgan ish shu shablonni ishlatsa, oʻchirish `template_in_use` (409) bilan rad etiladi. Yoqish/oʻchirib qoʻyish alohida tugma.

## Taqdimot dizayni: «toza» uslub (2026-12-08)
- Kontent ortidagi oq panel va kartalarning kulrang toʻldirishi olib tashlandi: matn fonning oʻzida. Ajratish: urgʻu rangidagi raqamli doiralar, karta tepasida ingichka urgʻu chizigʻi, ustunlar orasida vertikal chiziq (`Kit.columns` + `Kit.finish`), qatorlar ostida ingichka chiziq, sarlavha ostida urgʻu chizigʻi va hudud oxirigacha ingichka chiziq. Eski uslub `KitStyle` bilan kodda qoldi (`clean: false`).
- Urgʻu ranglari: `Palette.accents` (2–3 ta), ustun va kartalar navbat bilan (`k.acc(i)`). Admin 3 tagacha rang beradi (`design.accent/accent2/accent3`); berilmasa avtomatik: shablon ranglari va fon bezaklaridan — import bezak rasmlari/shakllarining toʻyingan ranglarini `DeckTheme.palette` ga yozadi (`decoPalette`); rangli ranglar kulrang/qoradan oldin, bir-biridan farqli va fonda koʻrinadigan (`visibleOn`) qilinadi. Avval yuklangan shablonlarda `palette` yoʻq: ular faqat shablon ranglari va bezak shakllaridan oladi (qayta import qilinsa toʻliq).
- Shrift: kam matnda yuqori chegara ×1,25 (sigʻishi baribir tekshiriladi; karta guruhlari bir xil oʻlchamda). Tana bloki sarlavha ostidagi joyda vertikal markazlanadi (faqat pastga, hududdan chiqmaydi). Uzun soʻz tekshiruvida tutuq belgilari (ʻ ʼ) yarim harf.
- Shriftlar: admin har shablonda sarlavha va matn shriftini tanlaydi (`design.headFont/bodyFont`). Roʻyxat (`FONT_OPTIONS`) faqat Windows/Office bilan keladigan va fontTools bilan tekshirilgan, oʻzbek (ʻ ʼ) va oʻzbek kirill (қ ғ ҳ ў) harflari toʻliq shriftlar: Calibri, Arial, Segoe UI, Tahoma, Candara, Corbel, Bahnschrift, Cambria, Times New Roman, qoʻlyozma — Ink Free. Shrift faylga joylanmaydi (litsenziya, hajm). Shablondagi boshqa shriftlar `deckFont` bilan almashtiriladi: qoʻlyozma (Comic Sans, Segoe Print…) → Ink Free, serif → Cambria, qolgani → Calibri. Sabab: Century Gothic (avvalgi import sukuti), Georgia, Trebuchet, Verdana, Comic Sans, Segoe Print/Script, Gabriola da ʻ yoki қ/ғ/ҳ yoʻq. Server PDF (LibreOffice, Docker) da faqat Calibri, Arial, Times New Roman, Cambria ning metrik oʻxshashi bor (Carlito, Liberation, Caladea); boshqalari PDF da oʻxshash shrift bilan chiqadi (.pptx da aniq).
- Panel: `design.panel` — fon juda rang-barang boʻlsa admin yoqadi (sukut: oʻchiq). Rang importdagi panel rangi yoki fonga qarab (ochiq fonda oq, 12% shaffof).
- Titul va «Rahmat»: matn xavfsiz hudud ichida markazda (sarlavha, urgʻu chizigʻi, taglavha, ostida muallif qatorlari); shablondagi sarlavha joyi endi ishlatilmaydi.

## Xavfsiz hudud ramkasini sichqoncha/barmoq bilan tahrirlash (2026-12-08)
- Admin shablon sahifasining «Koʻrish» qismida bitta katta preview ustida qizil punktir ramka (`components/admin/safe-area-editor.tsx`): ichidan ushlab surish, 4 burchak va 4 tomondagi tutqichlar. Pointer Events + `touch-action: none`: sichqoncha, sensorli ekran va qalam bir xil; tutqichning ushlash joyi koʻrinadigan nuqtadan katta. Klaviatura: strelkalar suradi, Shift+strelka oʻlchamni oʻzgartiradi.
- Titul («Rahmat» ham) va kontent hududi alohida tab. Titul hududi berilmagan boʻlsa kontentnikidan boshlanadi (botdagi `safeFor` bilan bir xil hisob). Pastdagi namuna slaydlar shu (saqlanmagan) hudud bilan darrov qayta chiziladi.
- Geometriya `dragSafe` (shared): ramka slayddan chiqmaydi, `MIN_SAFE` dan kichrayamaydi, qarama-qarshi tomon joyida qoladi, butun foizga yaxlitlanadi. Foiz maydonlari bilan ikki tomonlama bogʻliq; maydonga slayddan chiqadigan yoki kichik qiymat yozilsa ramka oʻzgartirilmaydi — xato koʻrsatiladi va «Saqlash» oʻchadi (server ham 400 bilan rad etadi).
- Har oʻzgarishda (kechiktirib) shu hududdagi har tur eng uzun (limitgacha) matn bilan chiziladi; sigʻmasa ogohlantirish chiqadi, ramka avtomatik kattalashmaydi.
- Tugmalar: «Saqlash» (dizaynni saqlaydi), «Bekor qilish» (shu hudud saqlangan holiga), «Avtomatikka qaytarish» (bezaklardan hisoblanadi).
- Test (`test/safe-area-output.test.ts`): admin saqlagan hudud bilan bot ish yasaydi, .pptx dagi har bir matn shakli (sahifa raqamidan tashqari) aynan shu hudud ichida, hudud kattalashtirilmagan; PDF aynan shu saqlangan .pptx dan yasaladi (LibreOffice chaqiruvi testda almashtirilgan).

## Xavfsiz hudud minimumi 45×45% va shablonga xos limitlar (2026-12-09)
- `MIN_SAFE` 80×76% → 45×45% (muharrir, server tekshiruvi, render). Bezakli shablonlarda (masalan Biologiya — 68×74%) matn rasm ustiga chiqmasin.
- Ixcham maket (`Kit.compact`: hudud 9,6×5,3 duymdan kichik): shrift chegarasi 2 pt past (14 → 12; sarlavha va belgilar oʻzgarmaydi), sarlavha qatori va ichki chekinishlar kichikroq, ustun sarlavhasi pastroq; 4 ta karta tor hududda 2×2.
- `fitLimits(theme)` (shared): har tur shu shablonda eng uzun matn bilan chiziladi; sigʻmasa maydon limitlari 85/70/55/45% gacha kichraytiriladi (`scaleField`: matn uzunligi, bandlar soni √ bilan; qisqa maydonlar 12 belgidan kam emas). Eng kichigida ham sigʻmagan asosiy tur shu shablonda ishlatilmaydi (kamida 6 tur qolsa); titul, reja, xulosa, rahmat tashlanmaydi (`tight`). Natija botda: AI katalogi kichik limit bilan, ishlatilmaydigan tur katalog va promptlarda yoʻq, tekshiruv/qisqartirish shu limit bilan; AI shunday turni bersa roʻyxatga aylanadi. Natija hudud va dizayndan har safar qayta hisoblanadi (saqlanmaydi).
- Oʻlchov (neytral dizayn): 68×74% — faqat jadval 85%; 55×60% — 27 tur qisqaroq, `code` ishlatilmaydi; 45×45% — 9 tur ishlatilmaydi.
- Admin: ramka oʻzgarganda qaysi tur ishlatilmasligi, qaysi biri qisqaroq yozilishi (foizi bilan) va qaysi biriga eng qisqa matn ham sigʻmasligi koʻrsatiladi.

## Element ranglarini alohida oʻzgartirish (2026-12-09)
- Render elementlariga rol (`DeckElement.role`) va karta/ustun/boʻlak raqami (`item`, 1 dan) yoziladi: sarlavha, sarlavha osti chizigʻi, kichik sarlavha, oddiy matn, raqamli doira va ichidagi raqam, karta chizigʻi, ajratuvchi chiziq, bullet, jadval sarlavhasi, diagramma (`COLOR_ROLES`). Bezaklar va sahifa raqamida rol yoʻq — ular oʻzgarmaydi.
- Saqlash: `design.colors = { cover?, content? }` — titul («Rahmat» bilan) va kontent slaydlari alohida. Kalit `rol` (shu turdagi hamma element) yoki `rol.N` (faqat N-karta), qiymat hex. Server `COLOR_KEY` regex va hex bilan tekshiradi; `colors: null` — hammasi standartga.
- Qoʻllash render oxirida (`applyColors`), shuning uchun preview (SVG), botdagi .pptx va undan yasalgan PDF bir xil. Doira yoki jadval sarlavhasi rangi oʻzgarsa, ichidagi matnga alohida rang berilmagan boʻlsa u oʻqiladigan rangga oʻtadi.
- Bullet rangi: pptxgenjs bullet rangini yozolmaydi; har rangga xususiy belgi (U+E000…) beriladi, fayl yozilgach `<a:buClr>` + «•» ga almashtiriladi — PowerPoint da tahrirlanadigan haqiqiy bullet.
- Admin: preview dagi elementga 3 marta tez bosish (telefonda ~0,5 s uzoq bosish) rang oynasini ochadi. SVG elementlarida `data-role`/`data-item`; xavfsiz hudud ramkasi ostidagi element ham topiladi (`elementsFromPoint`). Tanlangan rol (yoki faqat shu karta) koʻk ramka bilan belgilanadi. Oynada: tayyor ranglar, fondan olingan ranglar (bezak palitrasi, urgʻu, sarlavha/matn), hex, «Faqat N-karta» belgisi, «Standartga qaytarish», «Hammasini standartga qaytarish». Rang preview da darrov koʻrinadi, «Saqlash» bilan shablonga yoziladi.

## Foydalanuvchi shablonni koʻradi va almashtiradi (2026-12-09)
- Wizard: shablon kartasi bosilsa katta koʻrinish oynasi (titul + 2 namuna slayd; telefonda ustma-ust), «Tanlash» va «Yopish». «Tasodifiy» darrov tanlanadi. Namuna rasmlar shablon saqlanganda (import tugaganda va har «Saqlash» da) serverda bir marta yasaladi (`templates/previews.ts`, 960×540 JPEG, shablonning haqiqiy foni, rangi, xavfsiz hududi va admin ranglari bilan) va `FILES_DIR/templates/<id>/previews/` da keshlanadi; soʻrovlarda faqat fayl oʻqiladi. Yangi fayllar vaqtinchalik nomda yoziladi va almashtiriladi. Preview manzili `?v=<updatedAt>` bilan: dizayn oʻzgarsa brauzer keshi yangilanadi. Cheklov: serverda (sharp/librsvg) faqat oʻrnatilgan shriftlar chiziladi, shuning uchun namuna rasmda admin tanlagan shrift oʻxshash shrift bilan chiqishi mumkin; .pptx va brauzer preview da aniq shrift.
- Tayyorlanayotgan ish (queued/processing): sahifada shablonning titul foni, mavzu nomi va holat (Navbatda / Matn yozilmoqda / Slaydlar chizilmoqda — generator progressi 45% dan keyin «chizilmoqda»). Dizayn `GET /api/templates/:slug/theme` dan: yoqilgan shablon hammaga, nofaol faqat uni ishlatgan foydalanuvchiga, oʻchirilgani 404 (neytral dizayn). Tayyor boʻlgach slaydlar shu sahifada paydo boʻladi.
- «Shablonni almashtirish» (`POST /api/jobs/:id/template`): tayyor, yangi turdagi (v2) taqdimot; yangi shablon tayyor va yoqilgan boʻlishi shart (`template_unavailable`), eski (layout) taqdimot `template_unsupported`, tayyor boʻlmagan ish `job_active`. Matn JSON oʻzgarmaydi, AI chaqirilmaydi, ledger va balansga tegilmaydi; `result.theme/themeData` va `input.template` yangilanadi (shablon oʻchirilganda `themeData` olib tashlash shu bilan toʻgʻri ishlaydi).
- Fayllar: variant — «oʻrniga yozish». Yangi .pptx saqlanadi, baza bitta tranzaksiyada yangilanadi (PPTX qatori yangi yoʻlga, eskirgan PDF qatori oʻchadi), shundan keyingina eski fayllar diskdan oʻchadi (yarim yoʻlda uzilsa foydalanuvchida fayl qoladi). Versiya saqlanmadi: matn bir xil va chizish deterministik, foydalanuvchi istalgan shablonga (avvalgisiga ham, agar u hali yoqilgan boʻlsa) qaytishi mumkin; har almashtirishda eski fayllarni saqlash disk va «qaysi fayl hozirgi» chalkashligini oshiradi. Keyingi PDF soʻrovi yangi .pptx dan yasaladi. Bir ish uchun bir vaqtda bitta almashtirish.
- Sigʻmaslik: `deckWarnings(deck)` (shared) har slaydni yangi shablon hududida chizib, minimal shriftda ham sigʻmaganlarini qaytaradi; taqdimot sahifasida shunday slaydlar belgilanadi va tepada tushuntirish chiqadi (brauzerda hisoblanadi, saqlanmaydi). Matn avtomatik qisqartirilmaydi.
- Admin shablonni nofaol qilsa: mavjud taqdimotlar, rasmlar va fayllar oʻzgarmaydi (ish oʻz `themeData` nusxasini saqlaydi); yangi taqdimot va almashtirish uchun tanlab boʻlmaydi. Oʻchirsa: avvalgi qaror (neytral dizayn, fayllar joyida).

## Taqdimot oqimi: avval toʻlov va matn, shablon oxirida; admin balansi (2026-12-10)

- Yangi tartib: wizard (mavzu, til, slaydlar soni, matn hajmi — shablon qadami yoʻq) → narx va «Toʻlash va yaratish» → AI matni → taqdimot sahifasi → shablonni almashtirib koʻrish → «Tasdiqlash» → .pptx va PDF.
- Toʻlov: pul ish yaratilganda ushlanadi (`holdFunds`, bitta tranzaksiya); balans yetmasa 402, ish ochilmaydi, AI chaqirilmaydi, wizardda «Balansni toʻldirish» havolasi. AI xato bersa pul qaytadi (avvalgi qoida). Bu qism oldin ham shunday edi, testlar bilan mustahkamlandi.
- Shablon tanlanmagan holat = `input.template` yoʻq. Matn tayyor boʻlganda ish `DONE`, lekin fayllar yoʻq (`awaitingTemplate`). Birinchi koʻrinish: birinchi faol shablon, faol shablon yoʻq boʻlsa neytral dizayn.
- Shablonlarni almashtirib koʻrish brauzerda (server, AI va pulsiz): `GET /api/jobs/:id/templates` har faol shablon uchun qaysi slaydlarga matn sigʻmasligini beradi (`deckWarnings`), tanlangan shablonning dizayni `/templates/:slug/theme` dan olinib slaydlar qayta chiziladi.
- «Tasdiqlash» (`POST /api/jobs/:id/confirm`): tanlangan shablonda .pptx yasaladi, `input.template` yoziladi — shundan keyin yuklab olish, PDF va Telegramga yuborish ochiladi. Ikki marta tasdiqlash 409 `already_confirmed`. Tasdiqlashdan oldin PDF/Telegram/almashtirish `template_pending`.
- Tasdiqlangandan keyin ham shablonni almashtirish mumkin (oldingi «Shablonni almashtirish», fayl ustiga yoziladi, AI va pulsiz).
- AI matn limitlari shablonga bogʻliq emas: `commonLimits` hamma faol shablon limitlarining (`fitLimits`) eng kichigi; birorta shablonda ishlatilmaydigan tur umumiy ham ishlatilmaydi (turlar 6 tadan kam qolmasa). `fitLimits` natijasi shablon dizayni boʻyicha keshlanadi.
- Eski buyurtmalar: `input.template` bor ish (eski oqim, ham navbatdagi, ham tayyor) avvalgidek ishlaydi: fayl darrov yasaladi, tasdiqlash shart emas. Eski mijoz yuborgan `template` javobi `validateAnswers` da tashlab yuboriladi.
- Telegram: matn tayyor boʻlganda fayl oʻrniga «Shablonni tanlash» tugmali xabar.
- Admin balansi: `POST /api/admin/users/:id/balance` (summa ±, sabab majburiy ≥3 belgi, asosiy yoki bonus balans). `FOR UPDATE` qulfi tufayli parallel amallar ketma-ket bajariladi, manfiy balans 409 `balance_negative`; takroriy `requestKey` ikki marta ishlamaydi. `LedgerEntry` ga `adminId`, `realAfter`, `bonusAfter` (oldingisi = keyingi − delta) qoʻshildi; `AuditLog` da oldingi/keyingi balans. Foydalanuvchi oʻz tarixida «Admin tomonidan qoʻshildi/ayirildi» va sababni koʻradi, sayt bildirishnomasi va botga xabar ketadi.
- Admin API ruxsati: admin boʻlmaganga endi 403 (oldin 404 edi), kirmaganga 401.

## Element tahrirlagich (natija sahifasi)
- Har slaydning oʻz elementi (`kit.elements`) `renderTypedSlide` oxirida barqaror `id` oladi (`rol-karta`, takrorlansa `~n`); shablon bezaklari idsiz, tahrirlanmaydi. Preview (SVG) va .pptx bir xil `renderDeckSlide` maketidan chizadi.
- Override lar `TypedDeck.overrides` (`{slayd:{id:{dx,dy,w,h,color,fill,lineColor,lineWidth,fontFamily,fontSize,bold,italic,align,text}}}`) sifatida `Job.result` ichida: alohida ustun/migratsiya kerak emas, shablon almashtirilganda `{...deck}` bilan oʻzi saqlanadi. Qiymatlar `cleanOverrides` bilan tozalanadi, `applyOverrides` ranglardan (`design.colors`) keyin qoʻllanadi.
- `PATCH /api/jobs/:id/overrides` (faqat egasi, AI va pulsiz): tasdiqlangan boʻlsa .pptx qayta yasaladi va PDF oʻchadi; tasdiqlanmagan boʻlsa faqat saqlanadi.
- Brauzer: `slide-editor.tsx` — tanlash (Ctrl/Shift/«Koʻp tanlash»), sudrash, tutqichlar, strelkalar (0.5% / Shift 2%), undo/redo (50 qadam), ikki marta bosib matn tahriri, stil paneli, avtomatik saqlash (800 ms). Barmoq: tanlangan element ustida sudrash — harakat, boshqasida scroll.
- Tahrirlagich kengaytmasi: override ga `hidden` (oʻchirish), `copyOf` (Ctrl+D nusxa), `z` (qatlam tartibi), `group` (Ctrl+G) qoʻshildi; hammasi `applyOverrides` ichida, shuning uchun preview va .pptx bir xil. Panel ham endi alohida element. Eski (layout) taqdimotlar tahrirlanmaydi: .pptx ni qayta yasash uchun ularning saqlangan slayd rasmlari va boshqa maket mexanizmi kerak.
- Saqlash 1.5 s debounce; ketayotgan soʻrov paytida yana oʻzgarsa ketma-ket (parallel emas) yuboriladi, modal yopilganda darrov.
- Keng ekran (≥1024px + sichqoncha): «Tahrirlash» toʻliq ekran tahrirlagichni ochadi (`desktop-editor.tsx`: chapda miniaturalar, tepada ribbon, zoom, marquee, 8 tutqich + aylantirish, smart guides 1% va Alt, kontekst menyu, Ctrl+C/X/V/D/G/A, rich matn). Telefon/Mini App avvalgi modal tahrirlagichda qoladi.
- Override sxemasi orqaga mos qoʻshimchalar: `rot`, `runs` (matn boʻlaklari: rang/qalin/kursiv/tagiga chiziq/oʻlcham), `underline`. Preview (SVG `richText`, `rotate`) va .pptx (`rotate`, boʻlakli addText) bir xil `applyOverrides` maketidan.
- Tekshiruv: `e2e/editor.spec.ts` (haqiqiy sichqoncha, 10 band) + `e2e/tools` (python-pptx bilan .pptx joyi/rangi/aylantirishi editordagi maket bilan solishtiriladi).
- Fayl yetkazilgach shablon qotadi: `Job.deliveredAt` (migratsiya `20261218100000_job_delivered`) bot .pptx ni muvaffaqiyatli yuborganda yoki foydalanuvchi .pptx/.pdf ni yuklaganda bir marta yoziladi. `deliveredAt` bor boʻlsa shablon almashtirish va tahrir saqlash 409 `template_locked` (tranzaksiyada `FOR UPDATE` + jarayon ichidagi `busy` qulfi: yuborish va almashtirish bir vaqtda kelsa bittasi yutadi), UI da tugma oʻrniga yozuv; Telegram xatosida belgilanmaydi.
- Matn hajmi tanlovi (`density`) olib tashlandi: AI doim eng batafsil (limitning ~90–100%), izohlar 4–6 gap; eski soʻrovdagi `density` `validateAnswers` da tashlab yuboriladi.
- Admin shablon element sozlamalari: `Template.design.elements = { [slayd turi]: { [element id]: override } }` (mavjud `design` JSON ichida, migratsiya kerak emas). Tartib: tur layout i → shablon override lari → foydalanuvchi override lari (`renderTypedSlide`), shuning uchun preview va .pptx bir xil, shablon almashtirilganda yangisining sozlamalari qoʻllanadi. Admin sahifasida «Elementlar» rejimi (`DesktopEditor variant="admin"`, qizil punktir ramkalar); «Xavfsiz zona» rejimi alohida qoladi. Foydalanuvchi tahrirlagichi ham qizil punktir uslubga oʻtdi.
- Avtomatik urgʻu ranglari (`autoAccentsFor`): import yoki «Qayta hisoblash» da bir marta hisoblanib `theme.autoAccents` ga yoziladi — toʻyingan (kulrang/qora emas), fonga kontrasti ≥4.5 gacha HSL yorqinligi kamaytirilgan (tus saqlanadi), tuslari ≥40° (yoki yorqinligi ≥0.18) farqli. `paletteFor` shuni ishlatadi; admin qoʻlda bergan urgʻu rangi baribir ustun. `autoAccents` yoʻq eski shablonlar avvalgi hisobda qoladi.
- Urgʻu ranglari: `design.accentsManual` (qoʻlda berilgan; belgi yoʻq eski shablonda admin ranglari avtomatik palitraga teng boʻlmasa qoʻlda deb hisoblanadi, `templates/accents.ts`). `POST /admin/templates/recompute-accents` faqat avtomatik shablonlarni qayta hisoblaydi (qoʻldagilarga tegmaydi, kontrasti <4.5 boʻlsa hisobotda), `POST /admin/templates/:id/auto-accents` bitta shablonni avtomatikka qaytaradi. Tus farqi chegarasi 30° (≥0.18 yorqinlik farqi ham yetadi).
- Admin ommaviy rang (`BulkColors`, shablon sozlash sahifasi): «hamma matn rangi» (`design.text/title`, `colors` matn rollari, element `color` override lari) va «hamma belgi rangi» (1–3 aksent, belgi rollari, element `fill/lineColor`, panel) — barcha turga yoki tanlangan turga; «Tonlar saqlansin» aksent yorqinlik farqini saqlaydi; faqat formada oʻzgaradi (Saqlash bilan yoziladi, «Bekor qilish» qaytaradi), foydalanuvchi override lariga tegmaydi, aksent oʻzgarsa `accentsManual=true`.
- Slayd turlarini yoqish/oʻchirish: oʻchirilganlar `AiInstruction` jadvalidagi `slides.disabled` slotida (JSON, migratsiyasiz). Yangi taqdimotda `withDisabled(limits, …)` ularni `limits.excluded` ga qoʻshadi — AI katalogi, prompt va tekshiruv shu orqali ishlaydi; render funksiyalariga tegilmagan, eski taqdimotlar buzilmaydi. Qulflangan: title, plan, summary, thanks, bullets; kamida 6 asosiy tur yoqiq (server 400 `min_slide_types`). AI oʻchirilgan turni baribir yuborsa, mavjud zaxira: oddiy roʻyxat slaydi (xato yoʻq).
- Shablon bezaklari (fondagi alohida rasm/shakllar): maketdagi `premium.cover|content.deco` elementlari renderda nusxalanib `decor-N` (N — maketdagi tartib) id oladi, katta fon rasmi (≥70% maydon) olinmaydi. Sozlama `design.decor[cover|content][decor-N] = { hidden, dx, dy, w, h, rot }` (mavjud design JSON ichida), `renderTypedSlide` da tur layout i bilan birga qoʻllanadi — shuning uchun preview va .pptx bir xil, asl shablon fayli/JSON tegilmaydi. Foydalanuvchi tahrirlagichida bezaklar tanlanmaydi (`editableOf(layout, withDecor)`), faqat admin «Elementlar» rejimida + «Bezaklar» roʻyxati (koʻz belgisi). Fon rasmiga qoʻshilgan boʻlsa admin sahifasi shuni yozadi. Fon rasmini inpaint qilish (4-band) qilinmadi.
- Shablon ichida tur oʻchirish: `design.disabledTypes` (design JSON, migratsiyasiz). `renderTypedSlide` oʻchirilgan (majburiy boʻlmagan) turni `toList` orqali `bullets` slaydiga aylantiradi va `KIND_OFF` ogohlantirishini qoʻshadi — preview, .pptx va shablon almashtirish bir xil, sariq belgi izoh bilan chiqadi. `fitLimits` oʻchirilgan turni oʻlchamaydi va `off` ga yozadi; `commonLimits` shu tur uchun oʻsha shablonni hisobga olmaydi. AI roʻyxati (global `slides.disabled`) oʻzgarmaydi. Server: majburiy turlar rad, kamida 6 asosiy tur (`min_slide_types`).
- Roʻyxatdan oʻtish bonusi (3 000) olib tashlandi: `signup.bonus` sozlamasi, bosh sahifadagi bir martalik banner (`bonusBannerSeenAt`) va `/auth/config`/`/dashboard` dagi `signupBonus` yoʻq. Mavjud balanslarga tegilmadi; `SIGNUP_BONUS` tarix turi faqat eski yozuvlarni koʻrsatish uchun qoldi. Referal mukofoti, promokod bonusi, admin qoʻlda bonusi va ikki balans (real/bonus) oʻzgarmadi.
- **Birinchi ish bepul**: `User.freeUsed` + `Job.free`. Ish yaratilganda (`createJob` → `holdFunds`, bitta tranzaksiya, `FOR UPDATE` qulfi ostida) huquq bor boʻlsa narx 0, balansdan yechilmaydi, 402 chiqmaydi. Huquq "band" = shu foydalanuvchining `free` ishi `HELD`; ish muvaffaqiyatli tugaganda (`completeJob`) `freeUsed=true`, xato boʻlsa yoki admin qaytarsa (`refundCharge`) `freeUsed=false`/band boʻshaydi. Parallel ikki ish: bittasi 201, ikkinchisi 409. Ekrandagi narx (0) serverdagi bilan mos kelmasa `price_changed`. Statistikada bepul ish `serviceSales` ga 0, AI xarajati odatdagidek. Referal mukofoti (1 500) doʻstning birinchi ishi bepul boʻlsa ham beriladi.

## UX qayta ishlash (2026-12-17, foydalanuvchi yoʻqligida mustaqil bajarildi)

- **Rollback tegi** → `pre-ux-redesign` (a9d439b, referal ishidan oldingi ishlaydigan holat). Referal commiti (9d3f494) alohida deploy qilingan.
- **Bosh sahifa sarlavhasi** → h1 "Nima tayyorlaymiz?" (oldin "Xizmatlar"); e2e dagi sarlavha tekshiruvlari yangilandi. → Topshiriq shuni talab qiladi.
- **Mobil ostki menyu** → Asosiy, Fayllarim, Yaratish (markazda), Balans, Profil. "Yana" oynasi olib tashlandi; Referal, AI yordamchi, Bildirishnomalar, Yordam Profil sahifasidagi roʻyxatga koʻchirildi (kompyuter yon paneli oʻzgarmadi). → Topshiriq 3-band.
- **"Vazifalarim"** → "Fayllarim" deb nomlandi (URL /tasks oʻzgarmadi, havolalar buzilmaydi).
- **Statistika kartalari** → bosh sahifadan olib tashlandi; "jarayonda" soni faqat 0 dan katta boʻlsa, bitta ixcham xabar sifatida chiqadi.
- **Yangi `/create` sahifasi** → markaziy "Yaratish" tugmasi xizmatlar roʻyxatiga olib boradi (mavjud `/create/[service]` oqimi oʻzgarmadi).
- **Ostki menyu "Referal" boʻlmasligi** → tabda 5 joy band; Referal Profil roʻyxatida va kompyuter yon panelida, bildirishnoma havolasi ham /referal. 
- **Yaratish oqimi 3 bosqichda** → mavjud qadamlar (wizard konfiguratsiyasi, server tekshiruvi, qoralama) oʻzgarmadi; faqat sarlavha 3 bosqichga (Mavzu / Sozlamalar / Tasdiqlash) guruhlanadi: mavzu/aniqlashtirish/manba qadamigacha — 1, summary — 3, qolgani — 2. → Server va chat yordamchisi bir xil konfigni ishlatadi, uni qayta yozish xavfli.
- **"Qoʻshimcha sozlamalar" ostiga yigʻish qilinmadi** → ixtiyoriy qadamlar (muallif, oʻqituvchi, fan) oʻz oʻrnida qoldi, "Oʻtkazib yuborish" bor. → Bir ekranga birlashtirish qoralama/validatsiya mantiqiga tegadi.
- **Create tugmasi matni** → "Tasdiqlash va yaratish" (oldin "Toʻlash va yaratish"); narx va yechilishi haqida jumla xulosa ekranida. → Birinchi ish bepul boʻlsa "toʻlash" notoʻgʻri.
- **Taxminiy vaqt** → xizmat boʻyicha qat'iy matn (1–3 daqiqa va h.k.), real oʻlchovga emas. → Server vaqt bermaydi; qoʻpol baho yetarli.
- **Telegram MainButton** → ishlatilmadi; BackButton oldindan bor. → Sahifa ichidagi katta tugmalar har yerda ishlaydi, ikkinchi asosiy tugma chalkashtiradi.
- **Balans** → faqat koʻrinish: katta karta + 3 qadamli izoh; avtomatik toʻlov komponenti va matnlari oʻzgarmadi.
- **Fayllarim** → qidiruv va tur filtri brauzerda (yuklangan roʻyxat ichida). → API oʻzgarmasin.
- **E2E da topup yiqilishi** → `pre-ux-redesign` tegida ham toʻliq yurishda xuddi shu 4 ta topup testi yiqiladi (yakka oʻzi oʻtadi): oldingi testlardan qolgan holat. Men tegmadim.

## 2026-12-17 — Eʼlonlarni botga ulash

- **Eʼlon avval qoralama** → `POST /admin/announcements` endi hech kimga yubormaydi; "Hammaga yuborish" alohida (`/:id/send`). Oldin yaratish bilan darrov ilovaga ketardi. → Topshiriq: sinovdan keyin tasdiq bilan yuborish. Eski `admin.test` yangi oqimga moslandi. Eski eʼlonlar migratsiyada `SENT` deb belgilandi.
- **Matn belgilash** → HTML emas, oddiy belgilar: `**qalin**`, `_kursiv_`, `[matn](https://…)`. Server hammasini escape qilib, soʻng Telegram HTML ga oʻgiradi. → Admin kiritgan HTML orqali begona teg/havola kirmasligi uchun.
- **Rasm** → faqat https havola (yuklash yoʻq). Telegram birinchi yuborishdan keyingi `file_id` ni saqlab, keyingilarga shuni beradi. → Yangi fayl saqlash qatlami qoʻshmaslik uchun. Rasm bilan matn 1024 belgidan oshmaydi (belgisiz uzunlik), rasmsiz 4096.
- **Tugma** → matn + https havola, turi `url` yoki `webapp`.
- **Tezlik** → soniyasiga 20 xabar (`DEFAULT_RATE`), bitta ishchi (umumiy chegara). 429 da `retry_after` kutiladi, xabar PENDING qoladi. 403 va "chat not found" → BLOCKED va `AuthAccount.botBlockedAt` (qayta urinilmaydi, keyingi eʼlonlarga kirmaydi; foydalanuvchi botga yozsa tozalanadi). Boshqa 4xx → darrov FAILED; tarmoq xatosi → 3 urinishdan keyin FAILED.
- **Botga hech yozmaganlar** ham Telegram 403 beradi: ular "botni bloklagan" hisobida chiqadi (ikkisini ajratib boʻlmaydi).
- **Takrorlanmaslik** → `AnnouncementDelivery(announcementId, userId)` unikal; ommaviy yaratish `skipDuplicates`. Resume: holat bazada (SENDING/DELETING + PENDING qatorlar), ishchi server ishga tushganda va har 30 soniyada qaraydi. Chekka holat: xabar Telegramga ketib, bazaga yozishdan oldin server oʻchsa, shu bitta xabar qayta yuborilishi mumkin (at-least-once).
- **Auditoriya** → Telegram hisobi bor, `User.blockedAt` boʻsh, `botBlockedAt` boʻsh. Majburiy obuna tekshirilmaydi (bu xabar, ilova emas). Ilova ichidagi bildirishnoma bloklanmagan hamma foydalanuvchiga.
- **Oʻchirish** → ilovadagi bildirishnomalar darrov oʻchadi (`Notification.announcementId`); chatlardagilar fonda `deleteMessage`. Topilmadi/403 → GONE (xato emas). 48 soatdan eski (yoki Telegram "can't be deleted" desa) → UNDELETABLE, soʻrov yuborilmaydi. Admin panelda "X ta xabarni Telegram oʻchirishga ruxsat bermadi…" va eski eʼlonda oldindan ogohlantirish. Takroriy bosish zarar qilmaydi.
- **Ruxsat** → yangi ruxsat qoʻshilmadi: `announcements` ruxsati allaqachon bor (`SECTIONS`), asosiy adminda doim bor. Sinov yuborish: faqat soʻrov bergan adminning Telegramiga, yetkazish yozuvi yozilmaydi.
- **Migratsiya** → `20261226100000_announcement_bot`: faqat ustun/jadval/enum qoʻshadi; hech narsa oʻchirilmaydi.
- **Testlar** → haqiqiy Telegramga chiqilmaydi: API testlarda soxta transport va soxta soat; e2e da `TELEGRAM_API_URL` dagi soxta server (4299). Productionda ommaviy yuborish sinalmadi.

## 2026-12-17 — Tanishtiruv olib tashlandi

- Birinchi kirishdagi tanishtiruv oynasi (komponent, layout ulanishi, `ux.tour*` va `ux.start` matnlari, e2e, skrinshot) butunlay olib tashlandi. Bazada bu funksiya uchun ustun yoʻq edi (faqat brauzerdagi `ab.onboarded` belgisi, u endi oʻqilmaydi). Boshqa joylarga tegilmadi.

## 2026-12-17 — Telegram havolalari referal sahifasiga

- **Mini App startapp** → `lib/start-param.ts` jadvali (`referal`, `balans`, `fayllar`, `yaratish`, `profil`); yangisi bitta qator. Qiymat `initDataUnsafe.start_param`, boʻlmasa hashdagi `tgWebAppStartParam`. Nomaʼlum qiymat → oddiy bosh sahifa. Yoʻnaltirish `MiniAppProvider` da, login tugagach, faqat bosh sahifada va sessiya boʻyicha bir marta (`ab.startHandled`), `router.push` (Telegram "Orqaga" bosh sahifaga qaytaradi).
- **Majburiy obuna** → blok ekrani barcha sahifalar ustida turadi, shuning uchun yoʻnaltirish uni chetlab oʻtmaydi; "Tekshirish"dan keyingi qayta yuklashda manzil allaqachon `/referal`.
- **Bot** → `/start referal` (`START_TARGETS` jadvali): qisqa xabar + "👥 Referal sahifasini ochish" (web_app `/referal`), `BotUser` yoziladi. Obunasiz foydalanuvchida parametr "Obunani tekshirish" tugmasining `callback_data` ida (`sub:check:referal`) olib yuriladi, holat saqlanmaydi; obunadan keyin "Rahmat" ortidan referal tugmasi keladi. Eski `sub:check` va `/start ref_<kod>` oʻzgarmadi.
- **Referal sahifasi** → ulashiladigan havola avvalgidek `ref_<kod>`; oʻzgartirilmadi.
- **Eʼlon tugmasi** → `web_app` turi allaqachon bor, `/referal` manzili bilan ishlashi testda tasdiqlandi.

## 2026-12-17 — Eʼlon rasmini fayl sifatida yuklash

- **Yuklash** → `POST /admin/announcements/image` (faqat `announcements` ruxsati): jpg/png/webp, 5 MB gacha; tur kengaytmaga emas fayl boshidagi baytlarga qarab tekshiriladi (SVG, GIF, soxta kengaytma rad). `FILES_DIR/announcements/<tasodifiy>.<tur>` ga saqlanadi, bazada nisbiy yoʻl (`Announcement.imageFile`, additive migratsiya `20261227100000`). Yaratishda yoʻl faqat shu papka va nom shakliga mos boʻlsa qabul qilinadi.
- **Botga yuborish** → birinchi paket rasm baytlarini `sendPhoto` (multipart) bilan yuboradi, Telegram bergan `file_id` saqlanadi va keyingilar shu bilan ketadi (qayta yuklanmaydi). Sinov yuborish ham file_id ni saqlaydi. Rasm bilan matn 1024 belgigacha (caption).
- **Havola varianti qoldi** → yuklangan rasm boʻlsa havola maydoni yashiriladi va rasm ustun.
- **Koʻrish** → forma oldindan koʻrinishi brauzerdagi nusxadan; roʻyxat va tasdiq oynasida `GET /admin/announcements/:id/image` (Bearer bilan, Mini App da ham ishlaydi). Eʼlon oʻchirilganda rasm fayli saqlanadi (eʼlon yozuvi ham saqlanadi).
- **Yetim fayllar** → rasm yuklab, eʼlon saqlanmasa, fayl diskda qoladi (kichik, tozalash qoʻshilmadi).

## 2026-12-23 — Ochiq sayt va SEO

Hisobot: `SEO_REPORT.md`. To'lov, referal, obuna, ruxsat va admin mantig'iga tegilmadi.

- **"/" ikki xil** → Mini App `/` da ochiladi (bot tugmalari, `e2e/miniapp.spec.ts` shuni kutadi), qidiruv boti esa shu manzilda ochiq sahifa ko'rishi kerak. → `/` `(app)` guruhida qoldi; server ochiq landing chizadi, `RootHome` Mini App ichida (`useMiniApp().active`) o'rniga ilova bosh sahifasini ko'rsatadi. Kirgan brauzer foydalanuvchisiga `middleware` (cookie `ab_session` bor bo'lsa) `/` ni `/home` ga yozadi (URL o'zgarmaydi), shuning uchun kirish/Google/bot "Saytga o'tish" oqimlari o'zgarmadi. Ilova bosh sahifasi komponenti `components/dashboard.tsx` ga ko'chdi (`/home` ham shu).
- **Obuna/login bloki ochiq sahifani to'smasligi** → `AppFrame` (`(app)` layout): `/` da Mini App bo'lmasa kirish va obuna bloki ulanmaydi. Qolgan hamma `(app)` sahifalar avvalgidek blok ichida. Ochiq sahifalar (`(site)` guruhi) provayderlarsiz, sof server HTML.
- **Provayderlar ildizdan olib tashlandi** → `PreferencesProvider`/`MiniAppProvider` endi `Providers` orqali `(app)`, `(admin)`, `login` layoutlarida. → Ochiq sahifalar 112 kB JS (faqat Next/React), oldin hammasi ~180 kB edi. `MiniAppProvider` faqat `/` da aniqlash tugaguncha bolalarni ko'rsatadi (SSR uchun); Mini App da darrov "login" holatiga o'tadi.
- **Katalog uchun yangi ochiq API** → `GET /api/public/catalog` (sessiyasiz, obuna tekshiruvidan oldin): faqat yoqilgan shablonlar (nomi, kategoriya, tavsif, preview) va narxlar. Maxfiy narsa yo'q, 5 daqiqa kesh. Shablon sahifalari va sitemap shundan; admin shablon qo'shsa/yashirsa sayt 10 daqiqada yangilanadi.
- **Narx matnlarda** → bosh sahifa va xizmat sahifalarida aniq summa yo'q (admin o'zgartiradi, matn eskirmasin); summa faqat `/narxlar` da (katalogdan, API ishlamasa zaxira qiymatlar). Barqaror chegaralar (8–30 slayd, 5–40 bet, 1–3 / 2–4 daqiqa) kod va `ux.eta` dan olindi.
- **"Birinchi ish bepul"** → matnda "bepul bo'lishi mumkin" deb yozildi; funksiya kodda bor (`freeJobAvailable`), olib tashlansa matnlarni yangilash kerak (`lib/site/content`, `faq.ts`).
- **Brend** → sayt nomi AkademBot (mavjud), bot `@OsonDarssBot`. "Botda boshlash" → `https://t.me/OsonDarssBot`, "Saytga kirish" → `/home` (kirmagan bo'lsa ilova o'zi `/login` ga yuboradi, kirgan bo'lsa to'g'ri ilovaga).
- **Domen** → hozircha `akadembotweb-production.up.railway.app`; `SITE_URL` (Railway o'zgaruvchisi, build paytida o'qiladi, `Dockerfile` da `ARG SITE_URL`) o'zgarsa canonical, sitemap, robots, OG hammasi o'zgaradi. Kod ichida boshqa joyda domen yozilmagan.
- **Yo'naltirish** → `middleware`: `www.` → www'siz va `x-forwarded-proto: http` → https (308), **faqat `SITE_URL` domeni uchun**. Birinchi deployda barcha Host'ga qo'llangan edi: Railway healthcheck (`/login`, http) 308 oldi, yangi versiya "healthcheck failed" bo'lib ko'tarilmadi (eski versiya ishlashda davom etdi). Endi boshqa Host (healthcheck, ichki manzil, localhost) tegilmaydi; e2e shuni tekshiradi.
- **noindex** → `(app)` va `(admin)` layout metadata `noindex, nofollow`, `login` `noindex, follow`; `/home` ham. `/` o'z metadata bilan indekslanadi. `robots.txt` ilova yo'llarini, `/api/` va `/auth/` ni yopadi.
- **Streaming metadata** → Next 15.5 dinamik sahifalarda title/description ni `<body>` da oqim bilan beradi (Lighthouse "meta description yo'q" dedi). `htmlLimitedBots: /.*/` bilan hamma uchun `<head>` ga qo'yildi.
- **Dinamik sahifalar** → `/narxlar`, `/shablonlar`, `/shablonlar/[slug]`, `sitemap.xml` `force-dynamic`: build paytida API yo'q, statik qilinsa bo'sh ro'yxat 1 soatga kesh bo'lib qolardi. API javobi esa Next ichki keshida (10 daqiqa), xato keshlanmaydi.
- **Shablon sahifalari** → har biri uchun 600+ so'zli noyob matn yozib bo'lmaydi (nomi/tavsifi bazadan). Kategoriya bo'yicha (5 xil) ajratilgan matn + umumiy ko'rsatma + shablon nomi bilan to'ldirilgan bo'limlar (~600 so'z). Bir kategoriyadagi sahifalar o'zaro o'xshash: qidiruv tizimi "yupqa/takroriy" deb baholashi xavfi bor (hisobotda). Slug — bazadagi `slug`.
- **Matnlar** → o'zbekcha, o'zim yozdim; blog sanalari 2026-12-10…18 deb qo'yildi (sayt yangi, tarixiy sana uydirilmadi, bugundan oldingi hafta ichida). Da'volar faqat kodda bor narsaga tayanadi (slaydlar 8–30, referat 5–40 bet, .pptx/.docx, 5 tagacha manba fayl, tillar).
- **OG rasm** → `public/og.png` (1200×630), bir marta `sharp` bilan yasalgan statik fayl.
- **JSON-LD** → Organization, WebSite (hamma ochiq sahifada), SoftwareApplication (bosh sahifa), FAQPage (savol-javob, matn `faq.ts` bilan bir manba), BreadcrumbList (ichki sahifalar), Article (blog).
- **Ochiq muammo** → `ab_session` cookie bo'lgan, lekin eskirgan foydalanuvchi `/` da ilova bosh sahifasini ko'radi va `/login` ga yo'naltiriladi (oldingi xatti-harakat bilan bir xil). Mehmon landing'ni faqat cookie'siz ko'radi.
