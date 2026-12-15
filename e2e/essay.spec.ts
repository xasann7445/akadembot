import { expect, test } from "@playwright/test";
import { choose, done, finishJob, login, next, shot, skip, stepIs, type } from "./helpers";

test("insho: wizard, taklif, qoralama, stream va yuklab olish", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await login(page, "insho");
  await expect(page.getByTestId("free-job-banner")).toContainText("Birinchi ishingiz bepul");
  await shot(page, "01-bosh-sahifa", true);

  await page.goto("/create/essay");
  await choose(page, "type", /Maktab/);
  await choose(page, "language", "Oʻzbekcha (lotin)");
  await type(page, "topic", "kitob oqish");
  await expect(page.getByRole("heading", { name: "Siz shuni nazarda tutdingizmi?" })).toBeVisible();
  await shot(page, "02-mavzu-taklifi");
  await page.getByRole("button", { name: "Ha, shu boʻlsin" }).click();

  // Qoralama: sahifadan chiqib qaytamiz
  await stepIs(page, "words");
  await page.locator('input[type="range"]').fill("700");
  await expect(page.getByTestId("live-price")).toHaveText("Birinchi ish bepul");
  await page.waitForTimeout(900);
  await page.goto("/");
  await expect(page.getByText("Tugallanmagan qoralamalar")).toBeVisible();
  await page.goto("/create/essay");
  await expect(page.getByRole("heading", { name: "Tugallanmagan ish bor" })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Davom etish" }).click();

  await stepIs(page, "words");
  await expect(page.getByTestId("live-price")).toHaveText("Birinchi ish bepul");
  await next(page);
  await stepIs(page, "experience");
  await skip(page);
  await type(page, "author", "Ali Valiyev");
  await choose(page, "level", "Oʻrtacha");
  await stepIs(page, "summary");
  await expect(page.getByTestId("price")).toHaveText("Birinchi ish bepul");
  await shot(page, "03-xulosa", true);

  await finishJob(page);
  // Matn ish tugamasidan oldin boʻlak-boʻlak koʻrinishi kerak (proksi oqimni ushlamaydi).
  await expect(page.getByTestId("stream")).toContainText("mavzusi", { timeout: 15_000 });
  await expect(page.locator('[data-status="processing"]')).toBeVisible();
  await done(page);

  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Yuklab olish .docx" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.docx$/);
  await shot(page, "04-insho-tayyor", true);

  await page.goto("/tasks");
  await expect(page.locator('[data-status="done"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});
