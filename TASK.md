Avval bu xabarning to'liq matnini o'zgartirmasdan TASK.md fayliga saqlab qo'y va commit qil. Keyin ishni boshla.

Sen "AkademBot" veb-saytini oxirigacha qurasan. Ishlash papkang — hozir ochiq turgan shu papka.

# 0. LOYIHANI TOPISH
- Agar shu papkada loyiha bo'lsa (apps/web, apps/api, packages/shared) — uni to'liq o'qib chiq va davom et.
- Agar papka bo'sh bo'lsa: 1-bosqichi tayyor bo'lgan eski loyiha C:\Users\ACER\OneDrive\Desktop ichidagi papkalardan birida (apps/web, apps/api, packages/shared va docker-compose.yml bor papka). Uni top va node_modules, .next, dist va boshqa build papkalarisiz shu papkaga ko'chir. .env fayllarini ham ko'chir. Keyin npm install, docker bazani ishga tushir (port 5439, volume nomi o'zgarmasin), sayt ishlayotganini tekshir. Eski papkani o'chirma.
- Agar eski loyiha topilmasa — 1-bosqichni ham noldan qur: monorepo (apps/web — Next.js 15 + TS + Tailwind, apps/api — Express + TS + Prisma, packages/shared), PostgreSQL docker'da (5439 port), auth (Telegram Login, Google OAuth, hisoblarni bog'lash, faqat development'da test kirish), layout (sidebar, yuqori panel, mobil tab-bar), tungi rejim, uz/ru/en, bosh sahifa, profil, yangi foydalanuvchiga 3000 so'm bonus.
- git init qilinmagan bo'lsa qil, .gitignore'ni tekshir (.env, node_modules, yuklangan fayllar, build papkalari kirmasin) va commit qil.

# ENG MUHIM QOIDA — TO'LIQ AVTONOM ISHLA
- Mendan HECH QACHON savol so'rama, AskUserQuestion ishlatma, "davom etaymi?" deb to'xtama, tasdiq kutma. Men kompyuter yonida bo'lmayman.
- Har bir noaniqlikda eng oqilona variantni o'zing tanla va DECISIONS.md ga yoz: savol → tanlov → sabab.
- PROGRESS.md ni doim yangilab bor: tugagan bosqichlar, hozirgi ish, keyingi qadam. Sessiya uzilsa, yangi sessiya faqat shu fayldan davom etadi.
- Bosqichlar orasida to'xtama. Ketma-ket oxirigacha bajar va faqat hammasi tugagach yakuniy hisobot ber.
- Har bosqich oxirida: typecheck + lint + build + testlar. Xato bo'lsa tuzat, keyin `git commit -m "Bosqich N: ..."`. Yashil bo'lmaguncha keyingi bosqichga o'tma.
- Biror narsa 3 urinishda ishlamasa, muqobil yechim tanla, DECISIONS.md ga "ochiq muammo" deb yoz va davom et.
- Faqat shu papka ichida ishla (eski loyihadan nusxa olishdan tashqari). Boshqa docker konteynerlar (masalan diesel-parts-staging) va boshqa loyihalarga tegma.
- Railway'ga deploy qilma, GitHub'ga push qilma, haqiqiy to'lov yoki tashqi xizmatlarga ro'yxatdan o'tma.

# AI QATLAMI
- AI_PROVIDER = mock | groq | anthropic, default mock. Barcha generatorlar bitta umumiy interfeys orqali ishlaydi.
- mock: kalitsiz, har xizmat uchun real ko'rinishdagi o'zbekcha javob (mavzu taklifi, insho, taqdimot JSON, referat mundarijasi va bo'limlari, chat javoblari), sun'iy kechikish va stream bilan.
- groq: GROQ_API_KEY, bepul tarifdagi eng yaxshi model; JSON'ni qat'iy validatsiya qil (zod), xato bo'lsa bir marta qayta so'ra.
- anthropic: claude-haiku-5-5, tool use bilan qat'iy sxema; har xizmatga alohida max_tokens.
- Har chaqiruvda ApiUsage'ga provayder, model, input/output token va $ xarajat yoziladi (mock va groq uchun 0).
- System promptlarda o'zbek lotin imlosi: oʻ, gʻ uchun ʻ, tutuq uchun ʼ.
- Hammasini mock rejimida sinab chiq.

# KALITLAR
Telegram bot token, Google OAuth, ANTHROPIC_API_KEY, GROQ_API_KEY, PEXELS_API_KEY, karta raqami, admin Telegram ID — hammasi .env.example da izoh bilan tursin. Kalit bo'lmasa sayt baribir ishlasin: Pexels yo'q → mahalliy placeholder rasmlar; Telegram bot yo'q → faylni chatga yuborish o'chiq; admin ID yo'q → dev rejimida test foydalanuvchi admin.

# KELISHILGAN QARORLAR
- Narxlar (so'm, bazada, admin'dan o'zgaradi): taqdimot 3000; insho 2000 (600 so'zgacha) + har 100 so'z +300; referat/mustaqil ish 3000 (15 betgacha) + har bet +200; yangi foydalanuvchiga 3000 bonus.
- Balans ikki xil: real va bonus. Premium/PRO faqat real balansdan va hozircha YOPIQ — tanlash ekranida "Tez orada" belgisi bilan.
- "Testlar" bo'limi — "Tez orada" sahifasi.
- Test kirish faqat NODE_ENV=development da; production'da route umuman ro'yxatdan o'tmaydi.
- Pul butun so'mda, har harakat LedgerEntry'ga yoziladi, ikki marta yechilmaydi; generatsiya xato bo'lsa avtomatik qaytariladi.

# BOSQICHLAR

## 2. Wizard va balans yadrosi
- Umumiy wizard komponenti, steps JSON config orqali (packages/shared): choice, multi-choice, text, textarea, slider, languages (70+ til, o'zbek lotin/yangi alifbo/kirill birinchi), templates (preview bilan), file, summary.
- Progress bar, Orqaga/Davom etish, ixtiyoriy qadamlarni o'tkazib yuborish, majburiy maydon validatsiyasi.
- Har o'zgarish Draft'ga saqlanadi; qayta kirganda "Davom etish / Yangisini boshlash" modali; bosh sahifada "Tugallanmagan" kartalari.
- Mavzu kiritilgach AI aniqroq mavzu taklif qiladi: modal "Siz shuni nazarda tutdingizmi?" → "Ha, shu bo'lsin" / "O'zimniki qolsin".
- Summary: barcha tanlovlar jadvali, narx (shared'dagi narx formulasi), balans; yetmasa "Balansni to'ldirish".
- Balans yadrosi: hold → capture → refund, tranzaksiyada, idempotent.

## 3. Insho + navbat
- Job navbati PostgreSQL'da (FOR UPDATE SKIP LOCKED), worker apps/api ichida; bir foydalanuvchiga bitta faol ish; status SSE orqali.
- Insho wizard: turi (maktab/OTM, IELTS/SAT, argumentativ, ijodiy, erkin, adabiy) → til → mavzu (+AI taklif) → so'z soni slider (narx jonli o'zgaradi) → shaxsiy tajriba (ixtiyoriy) → muallif (ixtiyoriy) → daraja (oson/o'rtacha/qiyin) → summary.
- Matn sahifada stream bo'lib chiqadi; tayyor .docx (sarlavha, muallif, Times New Roman 14, 1.5 interval).
- "Vazifalarim": barcha ishlar, status (navbatda/jarayonda/tayyor/xato), qayta yuklab olish, o'chirish. Fayllar FILES_DIR ga (Railway Volume uchun).

## 4. Taqdimot
- Wizard: til → mavzu → "AI aniqlashtirsinmi?" → fan → o'qituvchi → reja (AI tuzsin / o'zim yozaman) → daraja (Standart ochiq; Premium/PRO "Tez orada") → bob soni → matn hajmi (juda qisqa/qisqa/batafsil/juda batafsil) → dizayn (8 ta shablon + "Tasodifiy", har birining 3 slaydli preview rasmi) → sahifa soni 8–30 → summary.
- AI qat'iy JSON qaytaradi: titul + [{layout, title, bullets[], imageQuery, notes}]. pptxgenjs bilan 8 ta shablon, har birida 5–6 xil slayd maketi (titul, matn+rasm, ikki ustun, raqamlar, xulosa, rahmat). Rasmlar Pexels'dan (yo'q bo'lsa placeholder).
- Brauzerda slaydlar preview; .pptx yuklab olish. PDF konvertatsiya: LibreOffice headless; mavjud bo'lmasa tugma yashiriladi. Railway'da qanday o'rnatilishini README va DECISIONS.md ga yoz.

## 5. Referat / Mustaqil ish
- Wizard: til → muassasa + vazirlik qatori → fan → mavzu (+AI taklif) → talaba → o'qituvchi → bet soni → reja (AI/o'zim) → manba fayl (PDF/DOCX/TXT, 5 tagacha, 20 MB; matni ajratilib kontekstga beriladi; skanerlangan PDF uchun ogohlantirish) → hujjat shabloni (Klassik, Ramka, Akademik ko'k, Minimal — preview bilan) → summary.
- Avval mundarija, keyin har bo'lim alohida AI so'rovi. .docx: titul varag'i (muassasa, vazirlik, mavzu, talaba, o'qituvchi, shahar va yil), mundarija, kirish, bo'limlar, xulosa, adabiyotlar ro'yxati, sahifa raqamlari. Times New Roman 14, 1.5 interval, standart hoshiyalar.

## 6. To'ldirish
- Balans sahifasi: Click/Payme/Uzum kartalari "Tez orada"; ishlaydigani — karta orqali: summa (10k/25k/50k/100k/boshqa) → karta raqami + "Nusxalash" (env'dan) → chek rasmi yoki PDF yuklash (drag&drop, Ctrl+V, kamera) → TopUpRequest.
- Admin tasdiqlasa real balansga tushadi, rad etsa sabab bilan bildirishnoma.
- Promokod: summa yoki foiz bonus, limit, muddat, bir foydalanuvchiga bir marta.
- Click/Payme uchun PaymentProvider interfeysi (implementatsiyasiz).
- "Narxlar ro'yxati" bloki.

## 7. AI yordamchi
- Chat sahifasi: foydalanuvchi erkin yozadi, AI qaysi xizmatligini aniqlaydi, wizard savollarini chatda birma-bir beradi (tugmali javoblar bilan), narxni ko'rsatadi, "Tasdiqlash"dan keyin oddiy Job yaratadi. Suhbatlar saqlanadi (ChatThread/ChatMessage).
- Bosh sahifadagi "Nima yaratamiz?" input va qidiruv shu chatga olib boradi. Namuna chiplari: "Biologiyadan referat", "Fizikadan 10 sahifalik taqdimot".

## 8. Referal, bildirishnomalar, yordam
- Referal: ?ref=ID (sayt) va t.me/BOT?start=ref_ID (bot) havolalari, nusxalash va ulashish. Do'st ro'yxatdan o'tib birinchi ishini olsa: taklif qilganga 1500, do'stga odatdagi bonus. Do'stlar to'lovidan foiz (default 20%, 12 oy, admin'dan sozlanadi). Profilda "Do'stlarni taklif qilish" va statistika.
- Bildirishnomalar: admin e'lonlari, to'lov tasdiqlari, ish tayyor bo'ldi; o'qilmaganlar soni qo'ng'iroqchada.
- Yordam: modal → SupportMessage → admin javobi bildirishnomaga keladi; "Telegramda yozish" havolasi env'dan.
- Telegram bot (token bo'lsa): tayyor faylni foydalanuvchiga yuboradi; foydalanuvchi botga /start bosmagan bo'lsa, buni saytda tushuntiradi.

## 9. Admin panel (/admin)
- Kirish: faqat ADMIN_TELEGRAM_IDS dagi foydalanuvchilar (server tomonda tekshiruv).
- Bo'limlar: Dashboard (bugun/hafta/oy: yangi foydalanuvchilar, ishlar, daromad, AI xarajati, sof foyda — grafiklar bilan), Foydalanuvchilar (qidiruv, balansni qo'lda o'zgartirish sabab bilan, bloklash), To'lov so'rovlari (chek rasmi, tasdiqlash/rad etish), Ishlar (status, xatolar, qayta ishga tushirish, pul qaytarish), Narxlar, Promokodlar, E'lonlar, Yordam xabarlari, Referal sozlamalari, API sarfi (provayder/model/xizmat bo'yicha).
- Har admin harakati audit log'ga yoziladi.

## 10. Yakunlash
- Railway deploy konfiguratsiyasi: web va api alohida servis, Postgres, Volume (FILES_DIR), LibreOffice uchun Dockerfile yoki nixpacks sozlamasi, migratsiyalar deployda avtomatik.
- README: lokal ishga tushirish, barcha env'lar va ularni qayerdan olish (BotFather /setdomain, Google Cloud Console, Anthropic Console, Groq, Pexels), Railway'ga qadam-baqadam deploy, GitHub'ga ulash.
- Xavfsizlik: rate limit, helmet, CORS, fayl turi/hajmi tekshiruvi, cookie sozlamalari, admin route'lari himoyasi, npm audit (major yangilanishsiz tuzatiladiganlarini tuzat).
- Yakuniy end-to-end tekshiruv (Playwright, mock rejimida): ro'yxatdan o'tish → bonus → insho → taqdimot → referat → chek yuborish → admin tasdiqlashi → balans → referal → admin dashboard. Mobil (390px) va tungi rejim skrinshotlari docs/screenshots ga.
- REPORT.md: nima qilindi; nima sinaldi va qanday; nima sinalmadi (haqiqiy kalitlar talab qiladiganlar); menga kerak bo'ladigan barcha kalitlar va ularni olish yo'li; ochiq muammolar; keyingi versiya uchun takliflar (Testlar, kurs ishi, tezis, dars rejasi, krossvord, konspekt, tarjima, rezyume, AI rasmlar bilan Premium/PRO, taqdimotni chat orqali tahrirlash, Click/Payme).

# DIZAYN
Zamonaviy, toza, mobilga birinchi navbatda mos, o'zbekcha interfeys (ru/en tarjimalari ham), tungi rejim, yumshoq animatsiyalar, bo'sh holatlar va yuklanish skeletlari, tushunarli xato xabarlari. Nom, logotip va matnlar o'zimizniki — boshqa saytdan nusxa emas.

Boshla. Oxirida faqat REPORT.md xulosasini yoz.
