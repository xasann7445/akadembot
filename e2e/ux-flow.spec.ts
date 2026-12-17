import { expect, test } from "@playwright/test";
import { choose, done, finishJob, login, next, shot, skip, stepIs } from "./helpers";

// "Sayt koʻrmagan odam" oqimi: mavzu namunasini bosib, standart sozlamalar bilan insho yaratish, yuklab olish, keyin faylni topish.
for (const [device, viewport] of [["mobil", { width: 390, height: 844 }], ["kompyuter", { width: 1280, height: 800 }]] as const) {
  for (const theme of ["light", "dark"] as const) {
    test(`yaratish oqimi: ${device} ${theme}`, async ({ page }) => {
      test.setTimeout(90_000);
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.setViewportSize(viewport);
      await page.emulateMedia({ colorScheme: theme });
      await login(page, `ux-oqim-${device}-${theme}`);

      // Bosh sahifadan "Yaratish" orqali
      if (device === "mobil") await page.getByRole("link", { name: "Yaratish", exact: true }).click();
      else await page.getByRole("link", { name: /Insho/ }).first().click();
      if (device === "mobil") {
        await expect(page.getByRole("heading", { level: 1, name: "Nima yaratamiz?" })).toBeVisible();
        await page.getByRole("main").getByRole("link", { name: /Insho/ }).click();
      }
      await choose(page, "type", /Maktab/);
      await choose(page, "language", "Oʻzbekcha (lotin)");

      // 1/3 Mavzu: namuna bosiladi
      await stepIs(page, "topic");
      await expect(page.getByText("1/3 · Mavzu")).toBeVisible();
      await page.getByTestId("topic-examples").getByRole("button").first().click();
      await shot(page, `ux-yaratish-1-mavzu-${device}-${theme}`);
      await next(page);
      await page.getByRole("button", { name: "Ha, shu boʻlsin" }).click({ timeout: 5000 }).catch(() => {});

      // 2/3 Sozlamalar
      await stepIs(page, "words");
      await expect(page.getByText("2/3 · Sozlamalar")).toBeVisible();
      await shot(page, `ux-yaratish-2-sozlamalar-${device}-${theme}`);
      await next(page);
      await stepIs(page, "experience");
      await skip(page);
      await stepIs(page, "author");
      await next(page);
      await choose(page, "level", "Oʻrtacha");

      // 3/3 Tasdiq: narx va nima boʻlishi aniq
      await stepIs(page, "summary");
      await expect(page.getByText("3/3 · Tasdiqlash")).toBeVisible();
      await expect(page.getByTestId("cost-note")).toContainText("bepul");
      await shot(page, `ux-yaratish-3-tasdiq-${device}-${theme}`, true);
      await finishJob(page);
      await expect(page.getByTestId("job-stages").or(page.locator('[data-status="done"]'))).toBeVisible();
      await shot(page, `ux-jarayon-${device}-${theme}`);
      await done(page);

      // Natija: aniq tugmalar
      await expect(page.getByRole("link", { name: "Yuklab olish .docx" })).toBeVisible();
      await expect(page.getByText("PDF ni oching")).toBeVisible();
      await expect(page.getByRole("link", { name: "Yana yaratish" })).toBeVisible();
      await shot(page, `ux-natija-${device}-${theme}`, true);

      // Avvalgi faylni topish: Fayllarim
      if (device === "mobil") await page.getByRole("navigation", { name: "Asosiy menyu" }).getByRole("link", { name: "Fayllarim" }).click();
      else await page.locator("aside").getByRole("link", { name: "Fayllarim" }).click();
      await expect(page).toHaveURL(/\/tasks$/);
      await expect(page.locator('[data-status="done"]')).toHaveCount(1);
      expect(errors).toEqual([]);
    });
  }
}

test("fayllarim: qidiruv, tur boʻyicha filtr, oʻchirishdan oldin tasdiq", async ({ page }) => {
  test.setTimeout(90_000);
  await login(page, "ux-fayllar");
  await page.goto("/create/essay");
  await choose(page, "type", /Maktab/);
  await choose(page, "language", "Oʻzbekcha (lotin)");
  await stepIs(page, "topic");
  await page.getByTestId("topic-examples").getByRole("button").nth(1).click();
  await next(page);
  await page.getByRole("button", { name: "Ha, shu boʻlsin" }).click({ timeout: 5000 }).catch(() => {});
  await stepIs(page, "words");
  await next(page);
  await stepIs(page, "experience");
  await skip(page);
  await stepIs(page, "author");
  await next(page);
  await choose(page, "level", "Oʻrtacha");
  await finishJob(page);
  await done(page);

  await page.goto("/tasks");
  await expect(page.locator('[data-status="done"]')).toHaveCount(1);
  await page.getByRole("searchbox", { name: "Fayl nomi boʻyicha qidirish" }).fill("zzzz-yoq");
  await expect(page.getByText("Hech narsa topilmadi.")).toBeVisible();
  await page.getByRole("searchbox", { name: "Fayl nomi boʻyicha qidirish" }).fill("");
  await page.getByRole("button", { name: "Taqdimotlar" }).click();
  await expect(page.getByText("Hech narsa topilmadi.")).toBeVisible();
  await page.getByRole("button", { name: "Hujjatlar" }).click();
  await expect(page.locator('[data-status="done"]')).toHaveCount(1);
  await shot(page, "ux-fayllarim-" + (page.viewportSize()!.width < 500 ? "mobil" : "kompyuter") + "-light", true);

  // Oʻchirish: tasdiqsiz oʻchmaydi
  await page.getByRole("button", { name: /^Oʻchirish:/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Bekor qilish" }).click();
  await expect(page.locator('[data-status="done"]')).toHaveCount(1);
});

test("yangi foydalanuvchiga tanishtiruv oynasi chiqmaydi (mobil va kompyuter)", async ({ page }) => {
  for (const size of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
    await page.setViewportSize(size);
    await login(page, `ux-yangi-${size.width}`);
    await expect(page.getByRole("heading", { level: 1, name: "Nima tayyorlaymiz?" })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByTestId("onboarding")).toHaveCount(0);
    // eski ?tanishuv=1 havolasi ham hech narsa ochmaydi
    await page.goto("/?tanishuv=1");
    await expect(page.getByRole("heading", { level: 1, name: "Nima tayyorlaymiz?" })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
});
