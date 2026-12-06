import { expect, type Page } from "@playwright/test";

export async function shot(page: Page, name: string, fullPage = false) {
  // Toʻliq sahifa rasmida yopishqoq panellar oʻrtada qolmasligi uchun tepaga qaytamiz.
  if (fullPage) await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `docs/screenshots/${name}.png`, fullPage, animations: "disabled" });
}

/** Test kirish. "as" berilsa alohida (admin boʻlmagan) foydalanuvchi. */
export async function login(page: Page, as?: string) {
  if (as) {
    await page.goto("/login");
    const status = await page.evaluate(async (name) => {
      const res = await fetch("/api/auth/dev", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ as: name }),
      });
      return res.status;
    }, as);
    expect(status).toBe(200);
    await page.goto("/");
  } else {
    await page.goto("/login");
    await page.getByRole("button", { name: /Test kirish/ }).click();
  }
  await expect(page.getByRole("heading", { level: 1, name: "Xizmatlar" })).toBeVisible();
}

export const next = (page: Page) => page.getByRole("button", { name: "Davom etish", exact: true }).click();
export const skip = (page: Page) => page.getByRole("button", { name: "Oʻtkazib yuborish" }).click();
export const stepIs = (page: Page, id: string) => expect(page.locator(`[data-step="${id}"]`)).toBeVisible();

export async function choose(page: Page, id: string, name: string | RegExp) {
  await stepIs(page, id);
  await page.getByRole("radio", { name }).first().click();
  await next(page);
}

export async function type(page: Page, id: string, value: string) {
  await stepIs(page, id);
  await page.locator(`[data-step="${id}"]`).locator("input, textarea").first().fill(value);
  await next(page);
}

export async function finishJob(page: Page) {
  await page.getByRole("button", { name: "Yaratish", exact: true }).click();
  await page.waitForURL(/\/tasks\/[a-z0-9]+$/);
}

export const done = (page: Page) => expect(page.locator('[data-status="done"]')).toBeVisible({ timeout: 90_000 });
