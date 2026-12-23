# Deploy (Railway)

Sayt: https://akadembotweb-production.up.railway.app

## Tuzilma

| Servis | Nima | Ochiq domen | Volume |
|---|---|---|---|
| `Postgres` | baza | yoʻq | `/var/lib/postgresql/data` |
| `@akadembot/api` | `apps/api/Dockerfile` | yoʻq (ichki: `akadembotapi.railway.internal:4000`) | `/data` |
| `@akadembot/web` | `apps/web/Dockerfile` | `akadembotweb-production.up.railway.app` (port 3000) | yoʻq |

Loyiha: `a469e0f4-c9e4-43fb-a74f-b41352b1b9f8`, environment `production`.

## Qanday deploy qilinadi

`main` ga push qilish kifoya: ikkala servis GitHub dan oʻzi deploy qiladi.

```bash
git push origin main
```

Qoʻlda, oʻsha kodni qayta ishga tushirish:

```bash
railway redeploy --service "@akadembot/api" --yes
```

Holat va loglar (bu buyruqlar tugaydi, kutib turmaydi):

```bash
railway deployment list --service "@akadembot/api" --json
railway logs --service "@akadembot/api" --build --latest --lines 100
railway logs --service "@akadembot/api" --deployment --latest --lines 100
```

Push qilinmagan koddan deploy kerak boʻlsa, `railway up --detach`. Uni ishchi papkadan emas,
`git archive HEAD` bilan olingan toza nusxadan ishga tushiring.

Migratsiyalar har deployda avtomatik qoʻllanadi (`prisma migrate deploy`, api Dockerfile `CMD`).

## Servis sozlamalari va sababi

| Sozlama | Qiymat | Nima uchun |
|---|---|---|
| `RAILWAY_DOCKERFILE_PATH` | `apps/api/Dockerfile`, `apps/web/Dockerfile` | Servislar avval Railpack bilan yaratilgan va yiqilgan edi |
| Build / Start command | boʻsh | Eski `npm run start …` Dockerfile `CMD` ni, demak migratsiyani chetlab oʻtardi |
| Root directory | boʻsh | Build konteksti repozitoriy ildizi |
| Watch paths | boʻsh | Toʻldirilsa, `railway up` va redeploy `SKIPPED` boʻlib qolgan edi |
| Healthcheck | api `/api/health`, web `/login` | |
| Restart policy | on failure, 5 | |

`apps/*/railway.json` ishlatilmaydi: Railway "Config as Code" ni eskirgan deb rad etadi.
Sozlamalar servisning oʻzida turadi.

## Oʻzgaruvchilar: api

| Nomi | Nima uchun |
|---|---|
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
| `NODE_ENV` | `production` (test kirish yopiq, cookie `secure`) |
| `PORT` | `4000`: web shu portga ulanadi |
| `WEB_URL` | web domeni: CORS, CSRF, Google redirect, bot havolalari |
| `TRUST_PROXY` | `2` (Railway edge + web proksi). Tekshirilgan: limit haqiqiy mijoz IP si boʻyicha, soxta `X-Forwarded-For` taʼsir qilmaydi |
| `FILES_DIR` | `/data/files` (Volume ichida). Yagona saqlash sozlamasi: foydalanuvchi fayllari, tayyor ishlar va admin yuklagan taqdimot shablonlari (`/data/files/templates/<id>/`: asl `.pptx`, bezak rasmlari, previewlar) |
| `SOFFICE_PATH` | `/usr/bin/soffice`: taqdimotni PDF qilish. LibreOffice api Dockerfile da oʻrnatiladi |
| `AI_PROVIDER`, `GROQ_API_KEY`, `GROQ_MODEL` | generatsiya. Productionda kalitsiz yangi ish qabul qilinmaydi |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | `AI_PROVIDER=anthropic` boʻlganda |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` | kirish va fayllarni botga yuborish (username `@` siz) |
| `TELEGRAM_BOT_POLLING` | `true`. Faqat bitta nusxada: lokal `.env` da `false` |
| `ADMIN_TELEGRAM_IDS` | admin panel |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google bilan kirish |
| `CARD_NUMBER`, `CARD_HOLDER` | balans toʻldirish |
| `SUPPORT_TELEGRAM_URL` | yordam havolasi |
| `WORKER_ENABLED` | `true`: navbat ishchisi |

## Oʻzgaruvchilar: web

| Nomi | Nima uchun |
|---|---|
| `API_URL` | `http://akadembotapi.railway.internal:4000`. **Build paytida** yoziladi |
| `PORT` | `3000` |
| `SITE_URL` | Ochiq sayt (SEO) manzili, masalan `https://domen.uz` (oxirida `/` siz). **Build paytida** yoziladi: canonical, `sitemap.xml`, `robots.txt`, Open Graph. Qoʻyilmasa Railway manzili. Oʻzgartirgach web qayta build qilinadi. Domen ulash va Search Console: `SEO_REPORT.md` |

Qiymatni oʻzgartirish: `railway variable set NOMI --stdin --service "@akadembot/api"`
(maxfiy qiymat buyruqlar tarixida qolmaydi). Qiymat maydoniga `NOMI=` ni qoʻshib yubormang:
`GROQ_API_KEY` bir marta shunday buzilgan edi.

## Deploydan keyin tekshirish

1. `https://akadembotweb-production.up.railway.app/api/health` → `{"ok":true}`
2. `https://akadembotweb-production.up.railway.app/` mehmon sifatida ochiq sahifa (H1 "Taqdimot tayyorlash AI yordamida, 1 daqiqada"), `/sitemap.xml` va `/robots.txt` ochiladi, `/shablonlar` da shablonlar koʻrinadi. Toʻliq tekshiruv: `node apps/web/scripts/seo-audit.mjs https://<sayt>`
3. api logida: `API: … (production, AI: groq)`, `telegram: bot xabarlarni tinglayapti`, `Conflict` yoʻq.
4. Botga `/start` yuboring → logda `telegram: /start ga javob yuborildi`.
5. Bitta taqdimot yarating, `.pptx` va PDF ni yuklab oling.

## Sinov natijasi (2026-12-06)

Health, bosh sahifa, `/login`: 200. Test kirish: 404. Taqdimot (8 slayd, Groq): 6 soniya,
PPTX va PDF yuklab olindi. Redeploydan keyin ikkala fayl oʻzgarmagan.

Sinov uchun bazada "Deploy sinovi" nomli bitta foydalanuvchi va bitta ish qolgan
(Telegram ID `1000000000000001`, haqiqiy odamniki emas).

## Zaxira

Postgres va `/data` Volume ni Railway sozlamalaridan muntazam zaxiralang.

## Taqdimot shablonlari

Kodda ichki shablon yoʻq: hamma shablon admin paneldan (**Admin → Shablonlar → Yangi shablon**, `.pptx`) qoʻshiladi va yoqiladi. Seed shablon yaratmaydi. Yangi muhitda birinchi shablon qoʻshilguncha wizard "Hozircha taqdimot dizaynlari yoʻq" deb yozadi va taqdimot buyurtmasi qabul qilinmaydi (pul yechilmaydi).

Fayllar `FILES_DIR/templates` ga yoziladi. Shuning uchun api servisida Volume `/data` ga ulangan va `FILES_DIR=/data/files` boʻlishi shart: aks holda har deployda shablon fayllari yoʻqoladi (bazadagi qator qoladi, rasmlar chiqmaydi).
