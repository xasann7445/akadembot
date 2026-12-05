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
| `PEXELS_API_KEY` | — | https://www.pexels.com/api/ — taqdimot rasmlari |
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

## GitHub ga ulash

GitHub da **boʻsh, private** repozitoriy yarating (README qoʻshmang), keyin:

```bash
git remote add origin https://github.com/<login>/<repo>.git
git push -u origin HEAD
```

`.env`, yuklangan fayllar va build papkalari `.gitignore` da. Push qilishdan oldin
`git ls-files | grep "\.env"` faqat `.env.example` ni koʻrsatishini tekshiring.

## Railway ga deploy (qadam-baqadam)

Bitta loyihada uchta servis: **Postgres**, **api**, **web**.

1. https://railway.com → New Project → **Deploy PostgreSQL**.
2. **api** servisi: New → GitHub Repo → shu repozitoriy.
   - Servis nomi: `api` (ichki manzil `api.railway.internal` shundan olinadi).
   - Settings → Root Directory: boʻsh (repozitoriy ildizi).
   - Settings → Config-as-code file: `/apps/api/railway.json`.
   - Servisga **Volume** ulang, mount path: `/data`.
   - Variables:
     ```
     DATABASE_URL=${{Postgres.DATABASE_URL}}
     NODE_ENV=production
     PORT=4000
     WEB_URL=https://<web domeni>
     FILES_DIR=/data/files
     TRUST_PROXY=2
     AI_PROVIDER=anthropic
     ANTHROPIC_API_KEY=...
     ADMIN_TELEGRAM_IDS=...
     TELEGRAM_BOT_TOKEN=...
     TELEGRAM_BOT_USERNAME=...
     CARD_NUMBER=...
     CARD_HOLDER=...
     ```
     (qolganlari yuqoridagi jadvaldan)
   - api ga ochiq domen **kerak emas**.
3. **web** servisi: New → GitHub Repo → yana shu repozitoriy.
   - Config-as-code file: `/apps/web/railway.json`.
   - Variables: `API_URL=http://api.railway.internal:4000`, `PORT=3000`.
   - Settings → Networking → Generate Domain (port 3000).
4. Web domenini api ning `WEB_URL` iga yozing va api ni qayta deploy qiling.
5. Telegram `/setdomain` va Google redirect URI ni shu domenga moslang.
6. Tekshiring: `https://<domen>/api/health` → `{"ok":true}`; kirish; bitta insho yarating;
   api logida `DIQQAT: AI sozlanmagan` ogohlantirishi va saytda "Xizmat vaqtincha ishlamayapti" yozuvi
   **yoʻqligiga** ishonch hosil qiling.

Migratsiyalar har deployda avtomatik qoʻllanadi (`prisma migrate deploy`). LibreOffice va
shriftlar `apps/api/Dockerfile` da oʻrnatiladi. Narxlar admin paneldan oʻzgartiriladi;
yozilmagan sozlama uchun kod ichidagi standart qiymat ishlaydi, seed shart emas.

`TRUST_PROXY=2` Railway da sinab koʻrilmagan: rate limit hamma foydalanuvchini bitta deb
hisoblasa (tez-tez `429`), shu qiymatni tekshiring.

Zaxira: Postgres va `/data` Volume ni Railway sozlamalaridan muntazam zaxiralang.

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