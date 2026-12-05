# AkademBot

Oʻquvchi va talabalar uchun AI yordamida taqdimot, referat va insho yaratuvchi platforma.
Toʻliq qoʻllanma va deploy yoʻriqnomasi 10-bosqichda yoziladi.

## Lokal ishga tushirish

Kerak boʻladi: Node.js 22+, Docker Desktop.

```bash
npm install
cp apps/api/.env.example apps/api/.env   # bir marta
npm run db:up                            # PostgreSQL (localhost:5439)
npm run db:migrate
npm run db:seed
npm run dev                              # web: http://localhost:3000, API: :4000
```

`NODE_ENV=development` boʻlsa, kirish sahifasida "Test kirish" tugmasi chiqadi.
Boshqa muhitda bu API yoʻli umuman roʻyxatdan oʻtmaydi.

## Tekshirish

```bash
npm run typecheck
npm test
npm run build
```

## Tuzilma

| Papka | Vazifasi |
|---|---|
| `apps/web` | Next.js 15 interfeysi. `/api` soʻrovlari backendga uzatiladi |
| `apps/api` | Express API, Prisma sxema va migratsiyalar |
| `packages/shared` | Ikkalasi uchun umumiy tiplar, xizmatlar katalogi, boshlangʻich narxlar |

## Kirish usullarini ulash (`apps/api/.env`)

**Telegram:** @BotFather da bot yarating, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`,
`ADMIN_TELEGRAM_ID` ni yozing. Login Widget faqat BotFather da `/setdomain` bilan
koʻrsatilgan ochiq domenda ishlaydi, `localhost` da ishlamaydi.

**Google:** Google Cloud Console da "Web application" OAuth client yarating,
redirect URI: `http://localhost:3000/api/auth/google/callback`.
`GOOGLE_CLIENT_ID` va `GOOGLE_CLIENT_SECRET` ni yozing.
