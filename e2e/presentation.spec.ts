import { expect, test } from "@playwright/test";
import { choose, done, finishJob, login, next, shot, skip, stepIs, type } from "./helpers";

test("taqdimot: wizard, shablonlar, preview va .pptx", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await login(page, "taqdimot");
  await page.goto("/create/presentation");
  await choose(page, "language", "Oʻzbekcha (lotin)");
  await type(page, "topic", "Suv resurslarini tejash");
  await stepIs(page, "refine");
  await next(page);
  await page.getByRole("button", { name: "Oʻzimniki qolsin" }).click();
  await type(page, "subject", "Ekologiya");
  // Tayyorlovchi profildagi ism bilan toʻldirilgan
  await stepIs(page, "author");
  await expect(page.locator('[data-step="author"] input')).toHaveValue("Test Taqdimot");
  await next(page);
  await stepIs(page, "teacher");
  await skip(page);
  await choose(page, "planMode", /AI tuzsin/);
  // Tarif tanlash qadami yoʻq: bitta taqdimot turi
  await stepIs(page, "chapters");
  await expect(page.locator('[data-step="tier"]')).toHaveCount(0);
  await expect(page.getByText(/Standart|Premium/)).toHaveCount(0);
  await next(page);
  await choose(page, "density", /^Qisqa/);
  await stepIs(page, "template");
  await shot(page, "05-shablonlar", true);
  // Karta bosilsa katta koʻrinish: titul va 2 namuna slayd; «Yopish» tanlamaydi, «Tanlash» tanlaydi
  await page.getByRole("radio", { name: "Sinov dizayni" }).click();
  await expect(page.getByTestId("template-preview")).toBeVisible();
  await expect(page.getByTestId("template-preview-image")).toHaveCount(3);
  await expect.poll(() => page.getByTestId("template-preview-image").evaluateAll((imgs) => imgs.every((i) => (i as HTMLImageElement).naturalWidth >= 600))).toBe(true);
  await page.getByTestId("template-preview-close").click();
  await expect(page.getByTestId("template-preview")).toHaveCount(0);
  await expect(page.getByRole("radio", { name: "Sinov dizayni" })).toHaveAttribute("aria-checked", "false");
  await choose(page, "template", "Sinov dizayni");
  await stepIs(page, "slides");
  await next(page);
  await stepIs(page, "summary");
  await expect(page.getByTestId("price")).toHaveText("3 000 soʻm");
  await expect(page.getByText(/Premium|asosiy balansdan/)).toHaveCount(0);
  await finishJob(page);
  await done(page);

  await expect(page.getByTestId("slide")).toHaveCount(12);
  await shot(page, "06-taqdimot-preview", true);
  await page.getByTestId("slide").nth(2).click();
  await expect(page.getByRole("dialog")).toContainText("3 / 12");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("dialog")).toContainText("4 / 12");
  await shot(page, "07-slayd");
  await page.keyboard.press("Escape");

  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Yuklab olish .pptx" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.pptx$/);
  expect(errors).toEqual([]);
});
