# Qarorlar jurnali

Format: **savol** → tanlov → sabab. Oxirida ochiq muammolar.

## 0-bosqich: loyihani topish

- **Eski loyiha qayerda?** → `C:\dev\student` dan ko'chirildi. → Desktop'da `apps/api` va `packages/shared` bor papka yo'q. Ishlayotgan baza konteynerining yorlig'i `Desktop\New folder (3)` ni ko'rsatadi, lekin bu papka endi mavjud emas; `C:\dev\student` esa o'sha loyiha (compose nomi `akadembot`, port 5439, "1-bosqich" commiti). Eski papka o'zgartirilmadi.
- **Eski `.git` tarixini ko'chirish kerakmi?** → Yo'q, yangi tarix. → Topshiriq birinchi commit sifatida `TASK.md` ni talab qiladi. Eski tarix eski papkada turibdi.
- **Sessiya boshida papkada ko'ringan `TASK.md` va `PROGRESS.md`?** → Yangidan yozildi. → Birinchi ko'rikda ikkalasi ham bor edi (19:04), 19:10:34 da papka bo'shab qoldi; ularni bu sessiya o'chirmagan va o'qishga ham ulgurmagan. `TASK.md` sessiya jurnalidagi xabardan aynan tiklandi (faqat `pasted_content` teglari olib tashlandi).
- **3000/4000 portlarni eski loyihaning dev serverlari band qilgan** → To'xtatilmadi; tekshiruvlar 3100/4100 (e2e: 3200/4200) portlarida. → Foydalanuvchi ishga tushirgan jarayonlarga tegmaslik. Loyihaning standart portlari o'zgarmadi.
- **Testlar qaysi bazada?** → Shu konteyner ichida alohida `akadembot_test` va `akadembot_e2e` bazalari. → Dev ma'lumotlariga tegmaslik; volume nomi o'zgarmaydi.
- **Lint yo'q edi** → ESLint 9 (flat config) + typescript-eslint + Next va React Hooks qoidalari.

## Ochiq muammolar

(hozircha yo'q)
