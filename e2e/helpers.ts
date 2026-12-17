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
  await expect(page.getByRole("heading", { level: 1, name: "Nima tayyorlaymiz?" })).toBeVisible();
}

export const next = (page: Page) => page.getByRole("button", { name: "Davom etish", exact: true }).click();
export const skip = (page: Page) => page.getByRole("button", { name: "Oʻtkazib yuborish" }).click();
export const stepIs = (page: Page, id: string) => expect(page.locator(`[data-step="${id}"]`)).toBeVisible();

export async function choose(page: Page, id: string, name: string | RegExp) {
  await stepIs(page, id);
  await page.getByRole("radio", { name }).first().click();
  // Taqdimot shabloni: karta katta koʻrinishni ochadi, «Tanlash» bilan tanlanadi (Tasodifiy — darrov)
  if (id === "template") await page.getByTestId("template-preview-choose").click({ timeout: 1500 }).catch(() => {});
  await next(page);
}

export async function type(page: Page, id: string, value: string) {
  await stepIs(page, id);
  await page.locator(`[data-step="${id}"]`).locator("input, textarea").first().fill(value);
  await next(page);
}

export async function finishJob(page: Page) {
  await page.getByRole("button", { name: "Tasdiqlash va yaratish", exact: true }).click();
  await page.waitForURL(/\/tasks\/[a-z0-9]+$/);
}

/** Matn tayyor: shablonni tanlab «Tasdiqlash» bosiladi (shundan keyin .pptx yuklab olinadi). */
export async function confirmTemplate(page: Page, name?: string | RegExp) {
  await expect(page.getByTestId("template-chooser")).toBeVisible();
  if (name) await page.getByRole("radio", { name }).first().click();
  await page.getByTestId("confirm-template").click();
  await expect(page.getByRole("link", { name: "Yuklab olish .pptx" })).toBeVisible();
  await expect(page.getByTestId("template-chooser")).toHaveCount(0);
}

export const done = (page: Page) => expect(page.locator('[data-status="done"]')).toBeVisible({ timeout: 90_000 });

/** Admin foydalanuvchi balansiga pul qoʻshadi (narx bonusdan koʻp boʻlgan xizmatlar uchun). */
export async function topUp(page: Page, browser: import("@playwright/test").Browser, delta: number) {
  const id = await page.evaluate(async () => (await (await fetch("/api/me")).json()).id as string);
  const context = await browser.newContext({ baseURL: "http://localhost:3200" });
  const admin = await context.newPage();
  await login(admin);
  const status = await admin.evaluate(
    async ({ id, delta }) =>
      (await fetch(`/api/admin/users/${id}/balance`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ balance: "real", delta, reason: "e2e", requestKey: `e2e-${Date.now()}` }) })).status,
    { id, delta },
  );
  expect(status).toBe(200);
  await context.close();
}
