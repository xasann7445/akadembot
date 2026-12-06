import { expect, test } from "@playwright/test";
import { shot } from "./helpers";

for (const [name, viewport] of [["kompyuter", { width: 1280, height: 800 }], ["mobil", { width: 390, height: 780 }]] as const) {
  test(`kirish sahifasi: bot orqali Telegram kirishi (${name})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/login");

    const button = page.getByRole("button", { name: "Telegram orqali kirish" });
    await expect(button).toBeVisible();
    // Eski vidjet va bonus yozuvi yoʻq
    await expect(page.locator("iframe")).toHaveCount(0);
    await expect(page.locator('script[src*="telegram-widget"]')).toHaveCount(0);
    await expect(page.getByText(/bonus/i)).toHaveCount(0);
    await expect(page.getByText("yoki", { exact: true })).toBeVisible();
    // Tugma ekranga sigʻadi
    const box = (await button.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await shot(page, `login-${name}`);

    await button.click();
    const waiting = page.getByTestId("telegram-waiting");
    await expect(waiting).toBeVisible();
    await expect(waiting.getByRole("link", { name: "Telegramni ochish" })).toHaveAttribute("href", /^https:\/\/t\.me\/akadem_e2e_bot\?start=login_[\w-]{32,}$/);
    await expect(waiting.getByRole("img", { name: "QR" }).locator("svg")).toBeVisible();
    await shot(page, `login-kutish-${name}`);

    await waiting.getByRole("button", { name: "Bekor qilish" }).click();
    await expect(button).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test("noto'g'ri yoki eskirgan 'Saytga o'tish' havolasi /login ga xabar bilan qaytaradi", async ({ page }) => {
  await page.goto(`/auth/telegram/complete?token=${"x".repeat(43)}`);
  await expect(page).toHaveURL(/\/login\?error=link_expired/);
  await expect(page.getByText("Havola eskirgan, qaytadan kiring.")).toBeVisible();
});
