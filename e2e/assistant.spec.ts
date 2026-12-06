import { expect, test } from "@playwright/test";
import { done, login, shot } from "./helpers";

test("AI yordamchi: bosh sahifadan chat orqali taqdimot", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await login(page, "chat");
  // Bosh sahifadagi namuna tugmalari olib tashlangan; AI yordamchi sahifasidagi namuna havolasi.
  await page.goto("/assistant");
  await page.getByRole("button", { name: "Fizikadan 10 sahifalik taqdimot" }).click();
  await page.waitForURL(/\/assistant\?t=/);
  const chat = page.getByTestId("chat");
  await expect(chat).toContainText("Qaysi tilda yozilsin?");

  const step = (id: string) => page.locator(`[data-step="${id}"]`);
  await step("language").getByRole("radio", { name: "Oʻzbekcha (lotin)" }).click();
  await expect(chat).toContainText("Mavzu nima?");
  await page.getByRole("textbox", { name: "Xabar yozing…" }).fill("Nyuton qonunlari");
  await page.keyboard.press("Enter");
  await expect(chat).toContainText("Ismingiz nima? (titulga yoziladi)");
  await page.getByRole("textbox", { name: "Xabar yozing…" }).fill("xasan");
  await page.keyboard.press("Enter");
  await expect(chat).toContainText("Oʻqituvchi ism-sharifi? (ixtiyoriy, oʻtkazib yuborish mumkin)");
  await step("teacher").getByRole("button", { name: "Oʻtkazib yuborish" }).click();
  // Chatda reja soʻralmaydi (standart: rejasiz), boblar soni ham yoʻq
  await expect(step("planMode")).toHaveCount(0);
  await step("tier").getByRole("button", { name: /Standartini qoldirish/ }).click();
  await step("density").getByRole("button", { name: /Standartini qoldirish/ }).click();
  await step("template").getByRole("button", { name: "Tanlash" }).click();

  const confirm = page.getByTestId("chat-confirm");
  await expect(confirm).toContainText("Nyuton qonunlari");
  await expect(confirm).toContainText("Xasan");
  await expect(confirm.getByTestId("price")).toHaveText("3 000 soʻm");
  await shot(page, "12-ai-yordamchi", true);

  // Sahifa yangilansa suhbat saqlanib qoladi
  await page.reload();
  await expect(page.getByTestId("chat-confirm")).toBeVisible();
  await page.getByRole("button", { name: "Tasdiqlash" }).click();
  await page.getByRole("link", { name: "Ishni ochish" }).click();
  await done(page);
  await expect(page.getByTestId("slide")).toHaveCount(10);
  expect(errors).toEqual([]);
});
