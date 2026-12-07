import { expect, test } from "@playwright/test";
import { choose, login, next, skip, stepIs, type } from "./helpers";

type Row = { id: string; tier: string };

test("shablon darajasi: Standart uchun shablon qolmasa daraja 'Tez orada' (tanlab boʻlmaydi); keyin tiklanadi", async ({ page, browser }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await login(page);
  await page.goto("/admin/templates");
  const list = () => page.evaluate(async () => ((await (await fetch("/api/admin/templates?pageSize=100")).json()).items as { id: string; tier: string }[]).map((t) => ({ id: t.id, tier: t.tier })));
  const setTier = (rows: Row[], tier: string) =>
    page.evaluate(
      async ({ rows, tier }) => {
        for (const r of rows) await fetch(`/api/admin/templates/${r.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ tier }) });
      },
      { rows, tier },
    );
  const rows = await list();
  expect(rows.length).toBeGreaterThan(0);
  expect(rows.filter((r) => r.tier === "both").length).toBeGreaterThan(0);
  // Admin interfeysida daraja tanlanadi
  await page.getByTestId("template-row").first().getByRole("link").first().click();
  await expect(page.getByTestId("tier-select")).toBeVisible();
  await page.goto("/admin/templates");

  const userCtx = await browser.newContext({ baseURL: "http://localhost:3200" });
  const user = await userCtx.newPage();
  user.on("pageerror", (e) => errors.push(e.message));
  try {
    await setTier(rows, "premium");
    await login(user, "daraja-mijoz");
    await user.goto("/create/presentation");
    await choose(user, "language", "Oʻzbekcha (lotin)");
    await type(user, "topic", "Suv resurslarini tejash");
    await stepIs(user, "refine");
    await next(user);
    await user.getByRole("button", { name: "Oʻzimniki qolsin" }).click();
    await skip(user);
    await next(user);
    await skip(user);
    await choose(user, "planMode", /AI tuzsin/);
    await stepIs(user, "tier");
    const standard = user.getByRole("radio", { name: /Standart/ });
    await expect(standard).toBeDisabled();
    await expect(standard).toContainText("Tez orada");
    await expect(user.getByRole("radio", { name: /Premium/ })).toBeEnabled();
    // Premium avtomatik tanlanadi va davom etish mumkin
    await expect(user.getByRole("radio", { name: /Premium/ })).toHaveAttribute("aria-checked", "true");
  } finally {
    await setTier(rows, "both");
    await userCtx.close();
  }
  expect((await list()).every((r) => r.tier === "both")).toBe(true);
  expect(errors).toEqual([]);
});
