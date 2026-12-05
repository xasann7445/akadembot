import { expect, test } from "@playwright/test";
import { login, shot } from "./helpers";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

test("balans: karta, chek yuborish va narxlar", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await login(page, "tolov");
  await page.goto("/balance");
  await expect(page.getByTestId("card-number")).toHaveText("8600 1234 5678 9012");
  await page.getByRole("button", { name: "50 000" }).click();
  await page.getByTestId("file-input").setInputFiles({ name: "chek.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByText("chek.png")).toBeVisible();
  await shot(page, "11-balans", true);
  await page.getByRole("button", { name: "Tekshirishga yuborish" }).click();
  await expect(page.getByRole("status")).toContainText("Chek yuborildi");
  await expect(page.getByText("Tekshirilmoqda", { exact: true })).toBeVisible();
  await expect(page.getByTestId("balance-real")).toContainText("0");

  await page.getByRole("textbox", { name: "Promokod" }).fill("yoqkod");
  await page.getByRole("button", { name: "Qoʻllash" }).click();
  await expect(page.getByText("Bunday promokod yoʻq.")).toBeVisible();
  expect(errors).toEqual([]);
});
