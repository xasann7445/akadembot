import { expect, test } from "@playwright/test";
import { login, shot } from "./helpers";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

test("admin panel: chekni tasdiqlash, dashboard va barcha boʻlimlar", async ({ page, browser }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  // Oddiy foydalanuvchi chek yuboradi va admin boʻlimini koʻrmaydi
  const context = await browser.newContext({ baseURL: "http://localhost:3200" });
  const user = await context.newPage();
  await login(user, "admin-mijoz");
  await user.goto("/admin");
  await expect(user.getByTestId("admin-forbidden")).toContainText("403");
  // Chek yuklash UI si olib tashlangan; eski chek yozuvi API orqali (admin qoʻlda tasdiqlashi qoladi).
  const sent = await user.evaluate(async (b64) => {
    const form = new FormData();
    form.append("amount", "25000");
    form.append("file", new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: "image/png" }), "chek.png");
    return (await fetch("/api/topups", { method: "POST", body: form })).status;
  }, PNG.toString("base64"));
  expect(sent).toBe(201);

  await login(page);
  await page.goto("/admin/topups");
  const row = page.getByTestId("topup-row").filter({ hasText: "Test admin-mijoz" });
  await expect(row).toContainText("25 000 soʻm");
  await shot(page, "15-admin-tolovlar", true);
  await row.getByRole("button", { name: "Tasdiqlash" }).click();
  await expect(row).toHaveCount(0);

  await user.goto("/balance");
  await expect(user.getByTestId("balance-real")).toContainText("25 000");
  await context.close();

  await page.goto("/admin");
  await expect(page.getByTestId("stat-revenue")).not.toHaveText("0 soʻm");
  await shot(page, "16-admin-dashboard", true);

  for (const [path, heading] of [
    ["users", "Foydalanuvchilar"],
    ["jobs", "Ishlar"],
    ["prices", "Narxlar"],
    ["promos", "Promokodlar"],
    ["announcements", "Eʼlonlar"],
    ["support", "Yordam xabarlari"],
    ["referral", "Referal sozlamalari"],
    ["usage", "API sarfi"],
    ["audit", "Faoliyat jurnali"],
  ]) {
    await page.goto(`/admin/${path}`);
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
  }
  await expect(page.getByTestId("audit-row").first()).toContainText("topup.approve");
  expect(errors).toEqual([]);
});
