import { expect, test, type Page } from "@playwright/test";
import { login, shot } from "./helpers";

const WEB = "http://localhost:3200";
const noOverflow = async (page: Page, path: string) => {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `${path} gorizontal surilmasligi kerak`).toBeLessThanOrEqual(0);
};

test("admin panel: koʻrsatkichlar, qidiruv, kichik admin va ruxsatlar", async ({ page, browser }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  const context = await browser.newContext({ baseURL: WEB });
  const helper = await context.newPage();
  helper.on("pageerror", (e) => errors.push(e.message));
  await login(helper, "panel-yordamchi");

  // Oddiy foydalanuvchi: sahifa ham, API ham yopiq
  await helper.goto("/admin");
  await expect(helper.getByTestId("admin-forbidden")).toContainText("403");
  expect(await helper.evaluate(async () => (await fetch("/api/admin/users")).status)).toBe(403);

  await login(page);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/admin");
  await expect(page.getByRole("heading", { level: 1, name: "Umumiy koʻrinish" })).toBeVisible();
  for (const id of ["total-users", "users", "revenue", "auto", "jobs", "pending"]) await expect(page.getByTestId(`stat-${id}`)).toBeVisible();
  await expect(page.locator("html")).not.toHaveClass(/dark/);

  // Davr tanlash va jadval
  await page.getByTestId("admin-range").selectOption("7d");
  await expect(page.getByTestId("admin-trends-range")).toHaveValue("7d");
  await page.getByTestId("admin-trends-table-toggle").click();
  await expect(page.getByTestId("admin-trends-table").locator("tbody tr")).toHaveCount(7);
  await page.getByTestId("admin-trends-table-toggle").click();
  await page.getByTestId("admin-range").selectOption("30d");
  await page.waitForLoadState("networkidle");
  await shot(page, "panel-desktop-yorugh");

  // Qidiruv: yozish bilan, tugmasiz; qator drawer ochadi
  await page.goto("/admin/users");
  await page.getByTestId("user-search").fill("panel-yordam");
  await expect(page.getByTestId("user-row")).toHaveCount(1);
  await shot(page, "panel-desktop-foydalanuvchilar");
  await page.getByTestId("user-row").click();
  const drawer = page.getByTestId("user-drawer");
  await expect(drawer).toContainText("Test panel-yordamchi");
  await drawer.getByTestId("balance-add").click();
  await page.getByTestId("balance-amount").fill("7000");
  await page.getByLabel("Sabab").fill("e2e sinov");
  await page.getByRole("button", { name: "Tasdiqlash", exact: true }).click();
  await expect(drawer).toContainText("7 000 soʻm");
  await shot(page, "panel-desktop-drawer");

  // Admin qoʻshish: faqat toʻlovlar ruxsati bilan
  await page.goto("/admin/admins");
  await page.getByTestId("admin-add").click();
  await page.getByTestId("admin-search").fill("panel-yordam");
  await page.getByTestId("admin-candidate").click();
  await page.getByTestId("perm-payments").check();
  await page.getByTestId("admin-save").click();
  const row = page.getByTestId("admin-row").filter({ hasText: "Test panel-yordamchi" });
  await expect(row).toContainText("Kichik admin");
  await shot(page, "panel-desktop-adminlar");

  // Kichik admin: menyuda faqat ruxsat berilgan boʻlim, qolgani 403
  await helper.goto("/admin/topups");
  await expect(helper.getByRole("heading", { level: 1, name: "Toʻlovlar" })).toBeVisible();
  const menu = helper.getByRole("navigation", { name: "Admin" });
  await expect(menu.getByRole("link")).toHaveText(["Toʻlovlar"]);
  for (const path of ["/admin", "/admin/users", "/admin/admins", "/admin/card", "/admin/audit"]) {
    await helper.goto(path);
    await expect(helper.getByTestId("admin-forbidden"), path).toBeVisible();
  }
  expect(await helper.evaluate(async () => (await fetch("/api/admin/admins")).status)).toBe(403);

  // Faoliyat jurnali
  await page.goto("/admin/audit");
  await expect(page.getByTestId("audit-row").first()).toContainText("admin.add");

  // Olib tashlash: kichik admin darhol chiqib qoladi
  await page.goto("/admin/admins");
  await row.getByTestId("admin-remove").click();
  await page.getByTestId("admin-remove-confirm").click();
  await expect(row).toHaveCount(0);
  await helper.goto("/admin/topups");
  await expect(helper.getByTestId("admin-forbidden")).toBeVisible();
  await context.close();

  // Tungi mavzu: tanlanadi va eslab qolinadi
  await page.goto("/admin");
  await page.getByTestId("admin-theme-dark").click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload();
  await expect(page.getByTestId("admin-kpis")).toBeVisible();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.waitForLoadState("networkidle");
  await shot(page, "panel-desktop-tungi");
  const state = await page.context().storageState();
  await page.getByTestId("admin-theme-light").click();

  // Mobil: drawer menyu, surilishsiz, ikkala mavzu
  for (const theme of ["light", "dark"] as const) {
    const mobile = await browser.newContext({ baseURL: WEB, viewport: { width: 390, height: 844 }, hasTouch: true, storageState: state });
    await mobile.addInitScript((value) => localStorage.setItem("ab.admin.theme", value), theme);
    const phone = await mobile.newPage();
    phone.on("pageerror", (e) => errors.push(e.message));
    const suffix = theme === "dark" ? "tungi" : "yorugh";
    for (const [name, path] of [["umumiy", "/admin"], ["foydalanuvchilar", "/admin/users"], ["tolovlar", "/admin/topups"], ["adminlar", "/admin/admins"], ["karta", "/admin/card"]] as const) {
      await phone.goto(path);
      await expect(phone.getByRole("heading", { level: 1 })).toBeVisible();
      await phone.waitForLoadState("networkidle");
      await noOverflow(phone, path);
      await shot(phone, `panel-mobil-${suffix}-${name}`);
    }
    await phone.getByTestId("admin-menu").click();
    await expect(phone.getByTestId("admin-drawer")).toBeVisible();
    await shot(phone, `panel-mobil-${suffix}-menyu`);
    await phone.getByTestId("admin-drawer").getByRole("link", { name: "Faoliyat jurnali" }).click();
    await expect(phone.getByRole("heading", { level: 1, name: "Faoliyat jurnali" })).toBeVisible();
    await expect(phone.getByTestId("admin-drawer")).toHaveCount(0);
    await mobile.close();
  }

  expect(errors).toEqual([]);
});
