import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("admin AI modelini tanlaydi (saqlanadi), dashboardda xizmatlar jadvali bor", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await login(page);

  await page.goto("/admin/ai");
  const essay = page.getByTestId("ai-model-essay");
  await expect(essay).toHaveValue("0");
  await essay.selectOption("1");
  await page.getByRole("button", { name: "Saqlash" }).click();
  await expect(page.getByRole("status")).toContainText("Saqlandi");
  await page.reload();
  await expect(page.getByTestId("ai-model-essay")).toHaveValue("1");
  // keyingi testlar uchun qaytarib qoʻyiladi
  await page.getByTestId("ai-model-essay").selectOption("0");
  await page.getByRole("button", { name: "Saqlash" }).click();
  await expect(page.getByRole("status")).toContainText("Saqlandi");

  await page.goto("/admin");
  const table = page.getByTestId("service-stats");
  await expect(table).toContainText("Insho");
  await expect(table).toContainText("Taqdimot: Premium");
  expect(errors).toEqual([]);
});
