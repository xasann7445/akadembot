import { expect, test } from "@playwright/test";
import { login, shot } from "./helpers";

const VIEWPORTS = [
  ["kompyuter", { width: 1280, height: 800 }],
  ["mobil", { width: 390, height: 780 }],
] as const;

for (const [device, viewport] of VIEWPORTS) {
  for (const theme of ["light", "dark"] as const) {
    test(`referal sahifasi: ${device}, ${theme}`, async ({ page, context }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
      await page.setViewportSize(viewport);
      await page.emulateMedia({ colorScheme: theme });
      await login(page, `referal-${device}-${theme}`);

      // Menyu bandi: kompyuterda yon panelda, mobilda "Yana" oynasida
      if (device === "mobil") await page.getByRole("button", { name: "Yana" }).click();
      const item = page.getByRole("link", { name: "Referal", exact: true });
      await expect(item).toBeVisible();
      await item.click();
      await expect(page).toHaveURL(/\/referal$/);
      await expect(page.getByRole("heading", { level: 1, name: "Referal" })).toBeVisible();
      if (device === "kompyuter") await expect(item).toHaveAttribute("aria-current", "page");

      // Havola, statistika, bo'sh holat
      const link = await page.getByRole("textbox", { name: "Sayt havolasi" }).inputValue();
      expect(link).toMatch(/\/login\?ref=/);
      await expect(page.getByTestId("invited")).toHaveText("0");
      await expect(page.getByTestId("rewarded")).toHaveText("0");
      await expect(page.getByText("Hali hech kim taklif qilinmagan.")).toBeVisible();

      // Nusxalash
      await page.getByRole("button", { name: "Nusxalash" }).first().click();
      await expect(page.getByRole("button", { name: "Nusxalandi" }).first()).toBeVisible();
      if (device === "kompyuter") expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);

      await shot(page, `referal-${device}-${theme}`, true);

      // Profilda referal yo'q, o'tish havolasi bor
      await page.goto("/profile");
      await expect(page.getByRole("heading", { level: 1, name: "Profil" })).toBeVisible();
      await expect(page.getByRole("textbox", { name: "Sayt havolasi" })).toHaveCount(0);
      await expect(page.getByTestId("invited")).toHaveCount(0);
      await page.getByRole("link", { name: "Referal sahifasiga oʻtish" }).click();
      await expect(page).toHaveURL(/\/referal$/);

      // Eski havola
      await page.goto("/profile#referral");
      await expect(page).toHaveURL(/\/referal$/);
      expect(errors).toEqual([]);
    });
  }
}

test("taklif qilingan doʻst referal roʻyxatida koʻrinadi", async ({ page, browser }) => {
  await login(page, "referal-ega");
  await page.goto("/referal");
  const link = await page.getByRole("textbox", { name: "Sayt havolasi" }).inputValue();
  const context = await browser.newContext({ baseURL: "http://localhost:3200" });
  const friend = await context.newPage();
  await friend.goto(link);
  await friend.evaluate(async () => {
    await fetch("/api/auth/dev", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ as: "referal-dost" }) });
  });
  await context.close();
  await page.reload();
  await expect(page.getByTestId("invited")).toHaveText("1");
  await expect(page.getByText("Hali bonus yoʻq")).toBeVisible();
  await shot(page, "referal-royxat", true);
});
