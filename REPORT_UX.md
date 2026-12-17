# UX qayta ishlash hisoboti (2026-12-17)

## Nima oʻzgardi
| Bosqich | Commit | Mazmuni |
|---|---|---|
| Referal | `9d3f494` | Referal Profildan `/referal` sahifasiga koʻchdi (havola kartasi, statistika, roʻyxat), botda `/referal` va /start tugmasi |
| Bosh sahifa + navigatsiya | `4b911c9` | "Nima tayyorlaymiz?", balans + "Toʻldirish", katta Taqdimot kartasi, "Davom ettirish"; mobil menyu: Asosiy · Fayllarim · Yaratish (markazda) · Balans · Profil; `/create`; Profilda Referal/AI/Bildirishnoma/Yordam |
| Yaratish oqimi | `e6aa355` | 3 bosqich sarlavhasi, mavzu namunalari, narx/yechilish jumlasi, tayyorlanish bosqichlari + taxminiy vaqt, natijada aniq tugmalar |
| Balans/Fayllar/Profil | `3f44d46` | Katta balans kartasi, 3 qadamli izoh, qidiruv va tur filtri, "Oʻchirish" aniq tugma, "Saqlandi ✓", tugmalar 48px, harakatni kamaytirish |
| Tanishtiruv | (oxirgi) | 3–4 qadamli bir martalik tanishtiruv |

Hujjatlar: `docs/ux-audit.md`, `DECISIONS.md`. Skrinshotlar: `docs/screenshots/ux-oldin-*` (oldin) va `ux-*` (keyin; mobil/kompyuter, yorugʻ/qorongʻi).

## Nima qilinmadi va sababi
- **Ixtiyoriy savollarni "Qoʻshimcha sozlamalar"ga yigʻish**: wizard konfiguratsiyasini server va chat yordamchisi ham ishlatadi; qoralama/validatsiyaga tegadi — xavfli.
- **Telegram MainButton**: BackButton bor; ikkinchi asosiy tugma chalkashtirardi.
- **"?" izohlar** (har murakkab joyda): oʻrniga qadamlardagi hint matnlari va 3 qadamli balans izohi; alohida "?" tugmalar qoʻshilmadi.
- **Shablon "katta rasmlar"**: mavjud shablon tanlash komponenti oʻzgarmadi (allaqachon preview bilan).
- Hamma matn 16px emas: asosiy matnlar va tugmalar 16px+, ikkilamchi izohlar (sana, tur) 14px qoldi.
- Ruscha/inglizcha matnlar qoʻshildi, lekin vizual tekshiruv faqat oʻzbekchada.

## Qabul qilingan qarorlar
`DECISIONS.md` ("UX qayta ishlash" boʻlimi).

## Topilgan va hal qilinmagan
- E2E: `admin-elements`, `assistant`, `template-switch` (va ba'zan `templates-admin`) avvaldan yiqiladi; `topup` 4 testi toʻliq yurishda yiqiladi, yakka oʻzi oʻtadi (`pre-ux-redesign` tegida ham shunday). API: `chat`, `slide-pipeline`, `template-switch`, `templates-crud` — 4 ta avvaldan yiqiladigan test.
- Lokal Docker yoʻq edi: testlar vaqtinchalik embedded-postgres (5439) bilan yurgizildi, repoga hech narsa qoʻshilmagan.

## Production tekshiruvi
`/api/health`, `/`, `/balance`, `/referal`, `/admin`, `/create`, `/tasks` — 200; anonim `/api/me`, `/api/admin/*`, `/api/referral` — 401; migratsiya "No pending migrations"; Telegram oʻquvchi "[tg] tinglash boshlandi", bot tinglayapti. Majburiy obuna va kichik admin cheklovlari API testlari bilan tekshirilgan (oʻtgan).

## Rollback
```bash
git revert --no-edit 4b911c9..HEAD     # barcha UX oʻzgarishlarini qaytaradi (referal ishi qoladi)
# yoki butunlay UX dan oldingi holat:
git revert --no-edit a9d439b..HEAD && git push origin main
# tegga qaytish (ehtiyotkorlik bilan): git checkout pre-ux-redesign
```
