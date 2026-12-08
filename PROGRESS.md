# Holat

Topshiriq: `TASK.md`. Qarorlar: `DECISIONS.md`. Yangi sessiya shu fayldan davom etadi.

## Tugagan
- [x] 0 — loyiha topildi (`C:\dev\student` dan ko'chirildi)
- [x] 1 — monorepo, auth, layout (eski loyihadan), ESLint qo'shildi

## Qolgan
- [x] 2 Wizard va balans yadrosi (AI qatlami ham shu yerda)
- [x] 3 Insho + navbat
- [x] 4 Taqdimot
- [x] 5 Referat / Mustaqil ish
- [x] 6 To'ldirish
- [x] 7 AI yordamchi
- [x] 8 Referal, bildirishnomalar, yordam, Telegram bot
- [x] 9 Admin panel
- [x] 10 Yakunlash (deploy, README, xavfsizlik, e2e, REPORT.md)

## Hozirgi ish
Admin panel → Shablonlar (yuklash, import, yoqish/yashirish, tartib). Bosqichlar: [x] kutubxona + shrift jadvali, [x] baza va saqlash, [x] API va audit, [x] admin sahifa, [x] testlar, [x] check + e2e, [x] README, [x] deploy (api+web SUCCESS), production: /api/health 200, migratsiya qoʻllangan, begona 401.
Yakuniy hisobot: `REPORT.md`.

## Eslatmalar
- Tekshiruv: `npm run check` (typecheck, lint, test, build). Baza: `docker compose up -d --wait`.
- 3000/4000 portlar band bo'lsa, tegmang: 3100/4100 ishlating (`PORT`, `WEB_URL`, `API_URL`).
- 2026-12-06: 17 shablon qayta import qilindi; ishlatilgan shablon oʻchirilganda bezak rasmlari saqlanadi, admin oynasida «N ta ishda ishlatilgan» ogohlantirishi.
- 2026-12-11: Claude API ulandi (Haiku 5.5), admin “AI modellari” sahifasi, referat/mustaqil ish 4 000, dashboardda xizmat boshiga xarajat va foyda.
- 2026-12-13: oddiy Standart shablonlar olib tashlandi, shablon darajasi "Ikkalasi", daraja "Tez orada" mantig‘i.

- 2026-12-14: AI ko'rsatmalari limiti 50 000 belgi, jonli hisoblagich (belgi/token/soʻm), Anthropic prompt caching, kesh tokenlari ApiUsage da. Test qoʻshildi.
- 2026-12-08: ichki shablonlar olib tashlandi (faqat admin paneldan), Standart/Premium boʻlinishi yoʻq: bitta taqdimot, bitta narx, maʼruzachi izohi hammaga.
