import { expect, test } from "@playwright/test";
import { login, shot } from "./helpers";

test("referal havolasi, yordam oynasi va bildirishnomalar", async ({ page, browser }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await login(page, "taklif");
  await page.goto("/profile");
  const link = await page.getByRole("textbox", { name: "Sayt havolasi" }).inputValue();
  expect(link).toMatch(/\/login\?ref=/);

  const context = await browser.newContext({ baseURL: "http://localhost:3200" });
  const friend = await context.newPage();
  await friend.goto(link);
  await friend.evaluate(async () => {
    await fetch("/api/auth/dev", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ as: "taklif-dost" }) });
  });
  await context.close();

  await page.reload();
  await expect(page.getByTestId("invited")).toHaveText("1");
  await shot(page, "13-profil-referal", true);

  await page.getByRole("button", { name: "Yordam" }).click();
  const dialog = page.getByRole("dialog", { name: "Yordam" });
  await dialog.getByRole("textbox").fill("Chek qachon tasdiqlanadi?");
  await dialog.getByRole("button", { name: "Yuborish" }).click();
  await expect(dialog.getByRole("listitem")).toContainText("Chek qachon tasdiqlanadi?");
  await shot(page, "14-yordam");

  await page.goto("/notifications");
  await expect(page.getByText("Hozircha bildirishnoma yoʻq.")).toBeVisible();
  expect(errors).toEqual([]);
});
