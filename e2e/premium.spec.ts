import { expect, test } from "@playwright/test";
import { choose, login, next, shot, skip, stepIs, type } from "./helpers";

async function toTier(page: import("@playwright/test").Page, user: string) {
  await login(page, user);
  await page.goto("/create/presentation");
  await choose(page, "language", "Oʻzbekcha (lotin)");
  await type(page, "topic", "Suv resurslarini tejash");
  await stepIs(page, "refine");
  await next(page);
  await page.getByRole("button", { name: "Oʻzimniki qolsin" }).click();
  await skip(page);
  await next(page);
  await skip(page);
  await choose(page, "planMode", /AI tuzsin/);
  await stepIs(page, "tier");
}

for (const view of [
  { name: "mobil", width: 390, height: 844 },
  { name: "kompyuter", width: 1280, height: 800 },
]) {
  test(`premium: daraja farqlari va shablonlar (${view.name})`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setViewportSize({ width: view.width, height: view.height });
    await toTier(page, `premium-${view.name}`);

    const premium = page.getByRole("radio", { name: /Premium/ });
    await expect(premium).toContainText("batafsil matn");
    await expect(premium).toContainText("maʼruzachi izohi");
    await expect(page.getByRole("radio", { name: /Standart/ })).toContainText("37 xil slayd turi");
    await expect(page.getByTestId("tier-price-premium")).toContainText("6 000");
    await shot(page, `premium-${view.name}-daraja`, true);

    await premium.click();
    await next(page);
    await stepIs(page, "chapters");
    await next(page);
    await choose(page, "density", /Batafsil/);
    // Premium: faqat import qilingan shablonlar (rasm previewlar bilan); eski oddiy shablonlar yoʻq
    await stepIs(page, "premiumTemplate");
    await expect(page.locator('[data-step="template"]')).toHaveCount(0);
    await expect(page.getByRole("radio", { name: "Biologiya" })).toBeVisible();
    await expect(page.getByRole("radio", { name: "Zumrad" })).toHaveCount(0);
    const imgs = page.locator('[data-step="premiumTemplate"] img');
    expect(await imgs.count()).toBeGreaterThanOrEqual(27);
    await page.getByRole("radio", { name: "Biologiya" }).scrollIntoViewIfNeeded();
    // Previewlar haqiqatan yuklangan
    const broken = await imgs.evaluateAll((list) => (list as HTMLImageElement[]).filter((i) => i.complete && i.naturalWidth === 0).length);
    expect(broken).toBe(0);
    await shot(page, `premium-${view.name}-shablonlar`);
    await page.getByRole("radio", { name: "Biologiya" }).click();
    await next(page);
    await stepIs(page, "slides");
    await next(page);
    await stepIs(page, "summary");
    await expect(page.getByTestId("price")).toHaveText("6 000 soʻm");
    await expect(page.getByText("Premium faqat asosiy balansdan")).toBeVisible();
    // Faqat bonusi bor foydalanuvchi yarata olmaydi
    await expect(page.getByRole("button", { name: /Yaratish|Tayyorlash/ }).first()).toBeDisabled();
    expect(errors).toEqual([]);
  });
}
