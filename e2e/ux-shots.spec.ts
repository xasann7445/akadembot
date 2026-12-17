import { test } from "@playwright/test";
import { login, shot } from "./helpers";

// UX skrinshotlari: SHOTS_PREFIX=ux-oldin|ux (docs/screenshots ichiga). Faqat ko'rish uchun, tekshiruv yo'q.
const PREFIX = process.env.SHOTS_PREFIX ?? "ux";
const PAGES: [string, string][] = [
  ["asosiy", "/"],
  ["yordamchi", "/assistant"],
  ["vazifalar", "/tasks"],
  ["balans", "/balance"],
  ["referal", "/referal"],
  ["taqdimotlar", "/presentations"],
  ["hujjatlar", "/documents"],
  ["testlar", "/tests"],
  ["profil", "/profile"],
  ["yaratish", "/create/presentation"],
];
const VIEWPORTS = [
  ["mobil", { width: 390, height: 844 }],
  ["kompyuter", { width: 1280, height: 800 }],
] as const;

for (const [device, viewport] of VIEWPORTS) {
  for (const theme of ["light", "dark"] as const) {
    test(`${PREFIX}: ${device} ${theme}`, async ({ page }) => {
      test.setTimeout(240_000);
      await page.setViewportSize(viewport);
      await page.emulateMedia({ colorScheme: theme });
      await login(page, `ux-${device}-${theme}`);
      for (const [name, url] of PAGES) {
        await page.goto(url);
        await page.waitForTimeout(700);
        await shot(page, `${PREFIX}-${name}-${device}-${theme}`, true);
      }
    });
  }
}
