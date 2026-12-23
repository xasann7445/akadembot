# SEO hisoboti (2026-12-23)

Maqsad: sayt Google'da "taqdimot", "taqdimot tayyorlash", "prezentatsiya yaratish", "referat", "mustaqil ish", "AI taqdimot", "taqdimot bot" kabi so'rovlarda chiqishi. Qarorlar va sabablar: `DECISIONS.md` → "Ochiq sayt va SEO". To'lov, referal, obuna, ruxsat va admin mantig'iga tegilmadi.

## 1. Yaratilgan ochiq sahifalar

Hammasi server tomonda chiziladi (login yo'q, obuna bloki yo'q, har birida bitta H1, mantiqiy H2/H3, ichki havolalar, "Botda boshlash" → `t.me/OsonDarssBot` va "Saytga kirish" tugmalari).

| Sahifa | Nima | So'z* | Mo'ljallangan so'rovlar |
|---|---|---|---|
| `/` | Bosh sahifa: "Taqdimot tayyorlash AI yordamida, 1 daqiqada" | ~670 | taqdimot, AI taqdimot, taqdimot bot, prezentatsiya yaratish |
| `/taqdimot-tayyorlash` | Taqdimot qanday tayyorlanadi, qadamlar, tahrir, maslahatlar | ~620 | taqdimot tayyorlash, taqdimot yaratish, prezentatsiya yaratish, AI taqdimot |
| `/referat-yozish` | Referat tuzilmasi, bosqichlar, reja, qoralamani o'zingizniki qilish | ~660 | referat, referat yozish, referat tayyorlash |
| `/mustaqil-ish` | Mustaqil ish nima, tuzilma, manbalar, taqdimot bilan birga | ~675 | mustaqil ish, mustaqil ish yozish, mustaqil ish namunasi |
| `/shablonlar` | Barcha shablonlar (rasm, tavsif, kategoriya) | ~600+ | taqdimot shablonlari, taqdimot dizayni |
| `/shablonlar/[slug]` | Har bir shablon: namuna rasmlar, kimlar uchun, qadamlar, savollar | ~620 | "<shablon nomi> taqdimot shabloni" |
| `/narxlar` | Joriy narxlar (katalogdan), hisoblash misollari | ~645 | taqdimot narxi, referat narxi |
| `/savol-javob` | 16 savol-javob + FAQPage | ~640 | taqdimot bot savollari, referat AI |
| `/blog` | Blog bosh sahifasi | ~610 | — (ichki havolalar markazi) |
| `/blog/taqdimotni-qanday-chiroyli-qilish` | maqola | ~650 | taqdimotni qanday chiroyli qilish |
| `/blog/referat-rejasi-namunasi` | maqola | ~620 | referat rejasi namunasi |
| `/blog/mustaqil-ish-nima-va-qanday-yoziladi` | maqola | ~610 | mustaqil ish nima, mustaqil ish qanday yoziladi |
| `/blog/powerpointsiz-taqdimot-qilish` | maqola | ~635 | powerpointsiz taqdimot, onlayn taqdimot |
| `/blog/maktab-uchun-taqdimot-mavzulari` | maqola (36 mavzu) | ~620 | maktab uchun taqdimot mavzulari |

\* `apps/web/scripts/seo-audit.mjs` hisoblagan, `<main>` ichidagi so'zlar. Skript sitemap'dagi har bir sahifani tekshiradi: title ≤60, description ≤155, bitta H1, ≥600 so'z, canonical, `lang="uz"`, OG/Twitter, JSON-LD, alt, ichki havolalar soni, takroriy title, buzilgan ichki havolalar. Oxirgi yurish: **15 sahifa, hammasi o'tdi**. Ishga tushirish: `node apps/web/scripts/seo-audit.mjs https://<sayt>`.

Shablon sahifalari soni bazadagi yoqilgan shablonlar soniga teng. Jonli saytda `sitemap.xml` da 52 ta URL (9 ta asosiy + 5 ta maqola + 38 ta shablon); `seo-audit.mjs` hammasini tekshirdi va o'tdi (shablon sahifalari 620–650 so'z).

## 2. Texnik SEO

- Har sahifada noyob `<title>` (≤60) va description (≤155), canonical, Open Graph, Twitter card (`/og.png`, 1200×630 brend rasm), `lang="uz"`.
- `sitemap.xml` (barcha ochiq sahifa, blog va shablonlar), `robots.txt` (admin, api, balance, profile va boshqa ilova yo'llari yopiq; sitemap ko'rsatilgan).
- JSON-LD: Organization + WebSite (hammada), SoftwareApplication (bosh), FAQPage (savol-javob), BreadcrumbList (ichki), Article (blog).
- Rasmlar `next/image` (AVIF/WebP, lazy, o'lchamli, alt matnli); bosh sahifada tashqi rasm yo'q (SVG), shuning uchun LCP matn.
- Ochiq sahifalar ~112 kB JS (Next/React xolos, hech qanday provayder). `/` ~180 kB: Mini App provayderlari shu yerda, lekin ilova shell va dashboard faqat Mini App ichida dinamik yuklanadi.
- `www.` → www'siz, `http` → `https` (308, `middleware.ts`), faqat `SITE_URL` domeni uchun (aks holda Railway healthcheck ham yo'naltirilib, deploy yiqilardi: birinchi deployda shunday bo'lgan, tuzatilgan va e2e bilan qoplangan).
- Ilova ichki sahifalari (`(app)`, `/home`, `(admin)`, `/login`) `noindex`, `robots.txt` da ham yopiq.
- favicon, `manifest.webmanifest` (lang, tavsif, ranglar), 404 sahifa (`noindex`, bosh sahifa havolalari).

## 3. Lighthouse (mobil)

Lighthouse 13 (Chrome 159), standart mobil profil (4x CPU, sekin 4G simulyatsiyasi). Bu kompyuterda fonda doim og'ir jarayonlar ishlab turdi (o'yin va boshqalar), shuning uchun **simulyatsiyali ballar yukga qarab o'zgardi** — shuni yashirmay yozaman.

**A. Tinch paytdagi lokal production build (3 ta alohida seriya, 100 ball):**

| Sahifa | Performance | SEO | Accessibility | Best Practices | LCP | CLS | TBT |
|---|---|---|---|---|---|---|---|
| `/` | 100 | 100 | 100 | 100 | 0.8 s | 0 | 30 ms |
| `/taqdimot-tayyorlash` | 100 | 100 | 100 | 100 | 0.8 s | 0 | 30 ms |
| `/shablonlar` | 98 | 100 | 100 | 100 | 0.9 s | 0 | 160 ms |
| `/shablonlar/[slug]` | 100 | 100 | 100 | 100 | 1.1 s | 0 | 70 ms |
| `/narxlar` | 100 | 100 | 100 | 100 | 0.9 s | 0 | 40 ms |
| `/savol-javob` | 100 | 100 | 100 | 100 | 0.8 s | 0 | 40 ms |
| `/blog/taqdimotni-qanday-chiroyli-qilish` | 100 | 100 | 100 | 100 | 0.8 s | 0 | 90 ms |

**B. Jonli sayt (Railway) deploydan keyin, kompyuter yuki ostida:** SEO **100**, Accessibility **100**, Best Practices **100**, LCP **1.0–1.5 s**, CLS **0** barcha o'lchangan sahifalarda (`/`, `/taqdimot-tayyorlash`, `/shablonlar`, `/shablonlar/biznes-startap`, `/narxlar`). **Performance 73–85** chiqdi: farq faqat TBT dan (680–1600 ms), uning ichida 1.4 s Lighthouse "Unattributable" deb belgilagan brauzer ichki vazifalari. Xuddi shu build'ni simulyatsiyasiz (`--throttling-method=provided`) o'lchaganda: **Performance 100, TBT 0 ms, LCP 0.3–0.5 s**, asosiy oqimdagi umumiy ish 0.2–0.3 s. Skriptlar: faqat Next/React (~112 kB), sahifada o'zimizning JS deyarli yo'q. Ya'ni kod tomonidan muammo ko'rinmaydi, lekin **90+ Performance'ni jonli saytda men tinch mashinada tasdiqlay olmadim**.

Siz qiladigan tekshiruv: https://pagespeed.web.dev da `/`, `/taqdimot-tayyorlash` va `/shablonlar` ni mobil rejimda tekshiring (Google'ning o'z serverida, sizning kompyuteringiz yukisiz). Agar Performance 90 dan past chiqsa, birinchi navbatda shrift (Onest, 3 ta fayl, ~77 kB) va `backdrop-blur` li sticky sarlavhani yengillashtirish mumkin; buni o'lchab ko'rmay o'zgartirmadim.

Birinchi o'lchovda `/shablonlar` SEO 92 chiqqan edi: Next 15.5 dinamik sahifada `<meta name="description">` ni `<body>` ga oqim bilan berayotgan edi. `htmlLimitedBots: /.*/` bilan tuzatildi (hamma uchun `<head>` da). Jonli saytda tekshirilgan: SEO 100.

## 4. Mavjud ishlar buzilmasligi

- Mini App `/` da avvalgidek ilova bosh sahifasini ochadi (`e2e/miniapp.spec.ts` shu kutadi). Majburiy obuna bloki, admin va boshqa ilova sahifalari avvalgidek.
- Tekshiruvlar (2026-12-23):
  - `npm run lint`, `npm run typecheck`: toza.
  - API (vitest, 41 fayl): 593 o'tdi, 4 yiqildi (`chat`, `slide-pipeline`, `template-switch`, `templates-crud`). Bu 4 tasi o'zgarishlarimsiz (`apps/api/src/app.ts` qaytarilganda) ham xuddi shunday yiqiladi: avvaldan bor. Yangi `public-catalog.test.ts` o'tdi.
  - E2E (playwright, 76 test): 69 o'tdi, 7 yiqildi: `admin-elements`, `assistant`, `template-switch` (toza HEAD'da ham yiqiladi, tekshirilgan) va 4 ta `topup` (`DECISIONS.md` da avvaldan yozilgan muammo). Mini App (`miniapp.spec.ts`, 19 test, jumladan `/` va startapp), `subscription`, `login`, `referal` va yangi `site.spec.ts` (7 test) o'tdi.
  - E2E birinchi yurishida `referal.spec` da React hydration xatosi (#418) chiqdi: middleware `/` ni `/home` ga yozganda `usePathname()` server va brauzerda farq qilardi. `useSelectedLayoutSegment()` ga o'tkazib tuzatildi; toza HEAD'da u test o'tadi, hozir ham o'tadi.
  - E2E testlari `docs/screenshots` ni qayta yozadi; ular commitga kiritilmadi.

## 5. Siz qiladigan ishlar

1. **Domen.** Hozir canonical/sitemap `akadembotweb-production.up.railway.app` da. Domen olsangiz: Railway → `@akadembot/web` → Custom Domain qo'shing (ham `domen.uz`, ham `www.domen.uz`), DNS yozuvlarini Railway ko'rsatganicha kiriting, so'ng **`SITE_URL=https://domen.uz`** o'zgaruvchisini qo'ying va servisni qayta build qiling (`SITE_URL` build paytida o'qiladi). Shundan keyin `www` avtomatik `www`siz manzilga yo'naltiriladi.
2. **Google Search Console.** https://search.google.com/search-console → "URL prefix" yoki "Domain" mulkini qo'shing (Domain bo'lsa DNS TXT, URL prefix bo'lsa HTML-teg/fayl). Tasdiqlangach: Sitemaps → `https://<domen>/sitemap.xml` yuboring; "URL tekshirish" orqali `/` va `/taqdimot-tayyorlash` ni "Indekslashni so'rash" qiling.
3. **Yandex Webmaster** (O'zbekistonda ko'pchilik ishlatadi): https://webmaster.yandex.com → sayt qo'shing, sitemap yuboring. Bing Webmaster Tools ham xuddi shunday (Search Console'dan import qiladi).
4. **Telegram bot profili.** @BotFather → `/setdescription`, `/setabouttext`: saytga havola va "taqdimot, referat, mustaqil ish" so'zlarini qo'shing; `/setdescription` Google'da botning t.me sahifasi uchun ham ahamiyatli.
5. **Orqaga havolalar.** Telegram kanalingiz, ijtimoiy tarmoq profillari va hamkor saytlarga saytga havola qo'ying: yangi domen uchun eng kuchli signal.
6. **Matnni ko'zdan kechirish.** Matnlarni o'zbek tilini yaxshi biladigan kishi bir marta o'qib chiqsa yaxshi (`apps/web/src/lib/site/content/*.ts`). Ayniqsa narx, "birinchi ish bepul" va vaqtga oid gaplar real shartlarga mos ekanini tekshiring.
7. **Haqiqiy shablonlar.** Admin paneldan kamida bir nechta shablon yoqilgan bo'lishi kerak: `/shablonlar` va uning sahifalari shundan to'ladi. Har shablonga **tavsif va kategoriya** yozing (admin → Shablonlar): sahifa matni shunga tayanadi, tavsifsiz shablon sahifasi kuchsizroq.
8. **Natijani kuzatish.** 2–4 haftadan keyin Search Console → Performance: qaysi so'rovlar kelayotganini ko'ring; indekslanmagan sahifa bo'lsa "Pages" hisobotidan sababini toping.
9. (Ixtiyoriy) Har oy 1–2 yangi blog maqolasi: `apps/web/src/lib/site/content/blog.ts` ga bitta obyekt qo'shish yetarli, sitemap va sahifa o'zi paydo bo'ladi.

## 6. Ma'lum xavflar va cheklovlar

- **Shablon sahifalari bir-biriga o'xshash**: nomi/tavsifi bazadan, qolgan matn kategoriya bo'yicha. Google ularni "takroriy/yupqa" deb baholab indekslamasligi mumkin; tavsiflarni noyob yozish eng yaxshi davo.
- Blog va xizmat matnlari kodda: o'zgartirish uchun deploy kerak.
- Lighthouse lokal o'lchov; real saytda (PageSpeed Insights, Railway) bir xil bo'lmasligi mumkin.
- Yangi domen uchun Google'da birinchi natijalar odatda bir necha hafta oladi; raqobatli so'rovlarda ("taqdimot", "referat") yuqoriga chiqish uchun matn sifatidan tashqari havolalar va vaqt kerak. Reytingni kafolatlab bo'lmaydi.
