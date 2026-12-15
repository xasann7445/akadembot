# AkademBot

Oʻquvchi va talabalar uchun AI yordamida taqdimot, referat, mustaqil ish va insho yaratuvchi
platforma. Interfeys: oʻzbek, rus, ingliz; kunduzgi va tungi rejim; telefonga mos.

Qoʻshimcha hujjatlar: `REPORT.md` (nima qilindi va sinaldi), `DECISIONS.md` (qarorlar),
`TASK.md` (topshiriq).

## Lokal ishga tushirish

Kerak boʻladi: Node.js 22+, Docker Desktop. LibreOffice ixtiyoriy (PDF tugmasi uchun).

```bash
npm install
cp apps/api/.env.example apps/api/.env      # bir marta; ichida NODE_ENV=development
npm run db:up                               # PostgreSQL (127.0.0.1:5439)
npm run db:deploy -w @akadembot/api         # migratsiyalar
npm run db:seed                             # boshlangʻich narxlar
npm run dev                                 # web: http://localhost:3000, API: :4000
```

Hech qanday kalitsiz ishlaydi: kirish sahifasidagi **"Test kirish"** tugmasi (faqat
`NODE_ENV=development`), mock AI, mahalliy rasmlar, demo karta raqami. `ADMIN_TELEGRAM_IDS`
boʻsh boʻlsa, "Test kirish" foydalanuvchisi admin: `http://localhost:3000/admin`.

3000/4000 portlar band boʻlsa:

```bash
# apps/api/.env:  PORT=4100  WEB_URL=http://localhost:3100
npm run build -w @akadembot/shared
npm run dev -w @akadembot/api
API_URL=http://127.0.0.1:4100 npx -w @akadembot/web next dev -p 3100
```

## Tekshirish

```bash
npm run check                       # typecheck + lint + testlar + build
npx playwright install chromium     # bir marta
npm run e2e                         # brauzer testlari (3200/4200 portlar, akadembot_e2e bazasi)
```

Ikkalasiga ham ishlab turgan Postgres kerak. E2E `docs/screenshots` rasmlarini yangilaydi.

## AI sifatini tekshirish

```bash
npm run ai:samples    # apps/api/.env dagi AI_PROVIDER bilan 4 ta namunaviy ish
```

Fayllar va `summary.md` (vaqt, token, xarajat, soʻz soni) `samples/<provider>-<sana>/` ga yoziladi.
Papka git ga kirmaydi. Baza va balansga tegilmaydi; haqiqiy provayderda soʻrovlar hisobingizdan ketadi.

## Tuzilma

| Papka | Vazifasi |
|---|---|
| `apps/web` | Next.js 15 interfeysi. `/api` soʻrovlari backendga uzatiladi |
| `apps/api` | Express API, navbat ishchisi, hujjat yasash, Telegram bot, Prisma |
| `packages/shared` | Umumiy tiplar, wizard qadamlari, narx formulasi, shablonlar |
| `e2e` | Playwright testlari |

## Muhit oʻzgaruvchilari

### API (`apps/api/.env`)

| Nomi | Majburiy | Izoh va qayerdan olinadi |
|---|---|---|
| `DATABASE_URL` | ha | PostgreSQL ulanish satri |
| `WEB_URL` | ha | Sayt manzili (CORS, cookie, OAuth, referal havolasi). Oxirida `/` boʻlmasin |
| `NODE_ENV` | — | Berilmasa `production`. `development` faqat oʻz kompyuteringizda |
| `PORT` | — | Standart 4000 |
| `TRUST_PROXY` | — | API oldidagi proksilar soni (lokalda 1) |
| `TELEGRAM_BOT_TOKEN` | — | Telegramda @BotFather → `/newbot` |
| `TELEGRAM_BOT_USERNAME` | — | Bot username, `@` belgisisiz |
| `TELEGRAM_BOT_POLLING` | — | `true`. Bir nechta nusxada ishlasa, faqat bittasida |
| `ADMIN_TELEGRAM_IDS` | productionda | Admin Telegram ID lari, vergul bilan. ID ni @userinfobot beradi |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | — | Google Cloud Console (pastda) |
| `AI_PROVIDER` | productionda | `mock`, `groq` yoki `anthropic`. **Kalit yozishning oʻzi yetmaydi.** Productionda `mock` yoki kalitsiz boʻlsa yangi ishlar qabul qilinmaydi |
| `ANTHROPIC_API_KEY` | — | https://console.anthropic.com → API Keys |
| `ANTHROPIC_MODEL` | — | Standart `claude-haiku-5-5` |
| `GROQ_API_KEY`, `GROQ_MODEL` | — | https://console.groq.com/keys |
| `AI_MOCK_DELAY_MS` | — | Faqat mock uchun |
| `CARD_NUMBER`, `CARD_HOLDER` | productionda | Toʻlov qabul qilinadigan karta. Boʻsh boʻlsa toʻldirish oʻchiq |
| `SUPPORT_TELEGRAM_URL` | — | Yordam oynasidagi havola |
| `FILES_DIR` | — | Fayllar papkasi. Serverda doimiy disk boʻlishi shart |
| `SOFFICE_PATH` | — | LibreOffice yoʻli (boʻsh boʻlsa PATH dan qidiriladi) |
| `WORKER_ENABLED` | — | Navbat ishchisi shu nusxada ishlasinmi |

### Web

| Nomi | Izoh |
|---|---|
| `API_URL` | API manzili. **Build paytida** yoziladi: oʻzgarsa qayta build kerak |
| `PORT` | `next start` porti |

## Kirish usullarini ulash

**Telegram**
1. @BotFather → `/newbot`; token va username ni `.env` ga yozing.
2. @BotFather → `/setdomain` → botni tanlang → saytingiz domenini yuboring.
   Login Widget faqat shu ochiq domenda ishlaydi, `localhost` da ishlamaydi.
3. Tayyor fayllar Telegramga kelishi uchun foydalanuvchi botga `/start` bosishi kerak.

**Google**
1. https://console.cloud.google.com → loyiha yarating.
2. APIs & Services → OAuth consent screen ni toʻldiring.
3. Credentials → Create credentials → OAuth client ID → Web application.
4. Authorized redirect URI: `<WEB_URL>/api/auth/google/callback`.
5. Client ID va secret ni `.env` ga yozing.

Productionda kamida bittasi sozlanmasa, hech kim kira olmaydi.

## SMS orqali toʻlovni avtomatik tasdiqlash

Foydalanuvchi "⚡ Avtomatik toʻlov" ni bosganda tarif narxiga tasodifiy 1–99 soʻm qoʻshilgan **noyob summa** oladi (15 000 → 15 037) va 20 daqiqa ichida aynan shuni kartaga oʻtkazadi. Karta egasining telefoniga bank SMS keladi; telefon uni serverga yuboradi, server summa boʻyicha toʻlovni topib balansni oʻzi toʻldiradi. Chek yuborish va qoʻlda tasdiqlash zaxira sifatida qoladi.

1. Tasodifiy kalit yarating (kamida 24 belgi) va serverga qoʻying:
   ```
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
   Railway → API servisi → Variables: `SMS_WEBHOOK_SECRET=<kalit>` (`CARD_NUMBER` ham toʻldirilgan boʻlsin). Kalit boʻsh boʻlsa avto-tasdiqlash oʻchiq.
2. Telefonda (SMS kelayotgan raqam) SMS forwarder oʻrnating:
   - **Android**: "SMS Forwarder"/"SMS to URL" kabi ilova → qoida: jo'natuvchi bank, URL `https://<API-manzil>/api/payments/sms-webhook`, usul `POST`, sarlavha `Authorization: Bearer <kalit>`, tana JSON: `{"text":"%text%","sender":"%from%","receivedAt":"%sentStamp%"}` (oʻzgaruvchi nomlari ilovaga qarab boshqacha boʻladi).
   - **iPhone**: Shortcuts → Automation → Message (jo'natuvchi bank) → "Get Contents of URL": POST, sarlavha `Authorization: Bearer <kalit>`, JSON tana `text` = Message, `sender` = Sender.
   Server `text`/`message`/`body`, `sender`/`from`/`address`, `receivedAt`/`timestamp`/`date`, `id` kabi nomlarni qabul qiladi; oddiy matn (`text/plain`) ham boʻladi.
3. Sinash: `curl -X POST https://<API-manzil>/api/payments/sms-webhook -H "Authorization: Bearer <kalit>" -H "Content-Type: application/json" -d '{"text":"Popolnenie: +15 037.00 UZS. Balans: 1 000 UZS","id":"test-1"}'` — mos kutilayotgan toʻlov boʻlmasa adminga "Moslanmagan kirim" xabari boradi (pul berilmaydi).

Qoidalar: faqat aynan 1 ta mos, muddati oʻtmagan toʻlov boʻlsa avtomatik beriladi; moslik yoʻq yoki 2+ boʻlsa adminga Telegramda xabar (SMS matni bilan) boradi va qoʻlda tasdiqlanadi. Tushunilmagan SMS ham adminga yuboriladi. Webhook daqiqasiga 30 soʻrov bilan cheklangan, takroriy SMS (id yoki matn+vaqt) eʼtiborsiz qoldiriladi.

### Telegram orqali (@CardXabarBot) avto-tasdiqlash

SMS forwarder oʻrniga karta egasining Telegram akkauntidagi @CardXabarBot xabarlari API ichida oʻqiladi (faqat oʻqiydi: hech narsa yubormaydi, oʻchirmaydi). Har kirim xabari ("➕ 15 000.00 UZS") yuqoridagi SMS bilan bir xil moslashtirishdan oʻtadi. Summa faqat "➕" qatoridan olinadi ("💵" qoldiq), karta oxiri `CARD_LAST4` (yoki `CARD_NUMBER`) bilan solishtiriladi, xabar vaqti (Toshkent) toʻlov yaratilgandan keyin va muddatidan oldin boʻlishi shart.

Noyob summa: birinchi soʻragan aynan tarif narxini toʻlaydi; shu summa boshqaning kutilayotgan toʻlovida band boʻlsa narx+100, +200 … (20 qadamgacha) taklif qilinadi. Balansga haqiqiy tushgan summa qoʻshiladi.

1. https://my.telegram.org → API development tools → `api_id` va `api_hash` oling.
2. Railway (API servisi) oʻzgaruvchilari: `TG_API_ID`, `TG_API_HASH`, `TG_SESSION_ENC_KEY` (`openssl rand -base64 32`), `SMS_WEBHOOK_SECRET` (yuqoridagi bilan bir xil).
3. Admin panel → **Telegram akkaunt**: telefon raqam → Telegram kodi → (bor boʻlsa) 2 bosqichli parol. Kod faqat shu sahifada kiritiladi (botga yozilsa Telegram uni bekor qiladi).
4. Sessiya bekor boʻlsa holat "Uzilgan" boʻladi va adminlarga "Akkaunt qayta ulanishi kerak" xabari boradi: sahifadan qayta ulang. Server qayta ishga tushganda yoki ulanish uzilganda oxirgi 50 xabar qayta oʻqiladi (takroriylar id boʻyicha tashlanadi). Loglarda faqat id, natija chiqadi.

## GitHub ga ulash

GitHub da **boʻsh, private** repozitoriy yarating (README qoʻshmang), keyin:

```bash
git remote add origin https://github.com/<login>/<repo>.git
git push -u origin HEAD
```

`.env`, yuklangan fayllar va build papkalari `.gitignore` da. Push qilishdan oldin
`git ls-files | grep "\.env"` faqat `.env.example` ni koʻrsatishini tekshiring.

## Railway ga deploy

Sozlamalar, oʻzgaruvchilar va tekshirish tartibi: [DEPLOY.md](DEPLOY.md).

### Antivirus ortida lokal Docker build

Avast kabi dasturlar HTTPS ni tekshirsa, `docker build` ichida npm
`UNABLE_TO_VERIFY_LEAF_SIGNATURE` beradi. Bu faqat lokal muammo: TLS tekshiruvini
oʻchirmang, antivirus ildiz sertifikatini vaqtinchalik image ga qoʻshing yoki shu domenlarni
tekshiruvdan chiqaring.

## Xavfsizlik

- Sessiya: tasodifiy token, bazada faqat xeshi; `httpOnly`, `sameSite=lax`, productionda `secure`.
- CSRF: oʻzgartiruvchi soʻrovlar faqat `WEB_URL` origin idan.
- Rate limit, helmet, web da xavfsizlik sarlavhalari.
- Fayl turi baytlar boʻyicha tekshiriladi; hajm chegarasi; chek va natijalar faqat egasiga/adminga.
- Admin yoʻllari serverda himoyalangan; har oʻzgarish audit jurnaliga yoziladi.
- Pul butun soʻmda, har harakat `LedgerEntry` da, takroriy soʻrov ikki marta yechmaydi.
#   a k a d e m b o t  
 

## Premium shablonlar (templates:import)

Premium taqdimotlar `templates/premium/*.pptx` fayllaridan olingan shablonlar bilan yasaladi.
Yangi shablon qoʻshish:

1. `.pptx` faylni `templates/premium/` ga qoʻying (fayl nomi shablon nomiga aylanadi; Canva yoki PowerPoint eksporti boʻlishi mumkin).
2. `npm run templates:import` ni ishga tushiring. Skript har bir faylning XML ini oʻqib fon, rasm va shakllarni,
   ranglarni, shriftlarni va sarlavha joylarini ajratadi, ularni pptxgenjs shablonlariga aylantiradi va har biriga 3 ta preview rasm yasaydi.
3. Natijani commit qiling: `packages/shared/src/premium-themes.generated.ts`, `apps/api/assets/premium/` va `apps/web/public/premium/`.
   Manba `.pptx` lar katta, shuning uchun git ga kirmaydi (`.gitignore`). Papkada boʻlmagan eski shablonlar saqlanib qoladi.

Shablonga uz/ru/en nom berish uchun `apps/api/scripts/import-templates.ts` dagi `NAMES` roʻyxatiga qoʻshing (aks holda fayl nomi ishlatiladi).
Shrift nomi shablondan olinadi (masalan "Poppins"); kompyuterda oʻrnatilmagan boʻlsa PowerPoint oʻxshash shriftga almashtiradi.

Taqdimot darajalari: **Standart** (3 000 soʻm, 8 ta dizayn, bonus bilan toʻlash mumkin) va **Premium** (6 000 soʻm, faqat asosiy balansdan:
alohida shablonlar, vaqt chizigʻi / taqqoslash jadvali / iqtibos / jarayon slaydlari, deyarli har slaydda rasm, batafsil matn va ma'ruzachi izohlari).
Narxlar admin panelda: Admin → Narxlar.

## Admin panel orqali shablon qo'shish

Yangi taqdimot shablonini qo'shish uchun kod, commit yoki deploy kerak emas.

1. Admin sifatida kiring va **Admin → Shablonlar** bo'limini oching.
2. **Shablon yuklash** blokida `.pptx` faylni tashlang yoki «Fayl tanlash» ni bosing (60 MB gacha).
3. Nomi (fayl nomidan olinadi), darajasi (Premium yoki Standart), manba, litsenziya va muallifni to'ldiring. **Yuklash** ni bosing; progress ko'rinadi.
4. Shablon ro'yxatda «Import qilinmoqda…» holatida paydo bo'ladi. Sahifa o'zi yangilanadi: bir necha soniyadan 1–2 daqiqagacha. Tayyor bo'lsa 3 ta preview chiqadi.
5. Previewni tekshiring va **Saytda ko'rsatish** ni bosing. Yangi shablon sukut bo'yicha yashirin: foydalanuvchilar uni ko'rmaydi.
6. Xato bo'lsa sabab ko'rsatiladi; faylni to'g'rilab qayta yuklang yoki **Qayta urinish** ni bosing.
7. Ichki (git dagi) shablonlar ham shu ro'yxatda: ularni yashirish/ko'rsatish va tartibini o'zgartirish mumkin, o'chirib bo'lmaydi. Yuklanganlarni tahrirlash va o'chirish mumkin.

Fayllar `FILES_DIR/templates/<id>/` da (Railway Volume): asl `.pptx`, bezak rasmlari, previewlar. Xavfsizlik: faqat admin (server tekshiradi), ZIP va `ppt/presentation.xml` tekshiriladi, ochilgan hajm 300 MB va fayllar soni 3000 dan oshmasligi kerak, XML da DOCTYPE/ENTITY rad etiladi, import 5 daqiqa bilan cheklangan va bir vaqtda bittadan bajariladi. Har harakat audit jurnaliga yoziladi.

Shablon shriftlari standart shriftlarga (Arial, Calibri, Century Gothic, Georgia, Segoe UI, Trebuchet MS va boshqalar) moslashtiriladi: `apps/api/src/templates/fonts.ts`.

