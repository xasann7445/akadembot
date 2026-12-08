import { expect, test } from "@playwright/test";
import pptxModule from "pptxgenjs";
import { choose, done, finishJob, login, next, skip, stepIs, type } from "./helpers";

type PptxClass = typeof pptxModule.default;
const PptxGenJS = ((pptxModule as unknown as { default?: PptxClass }).default ?? pptxModule) as unknown as PptxClass;

async function makePptx(): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  for (const [i, bg] of ["1B3A57", "FFF4E0", "1B3A57"].entries()) {
    const s = pptx.addSlide();
    s.background = { color: bg };
    s.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.333, h: 0.4, fill: { color: "E4572E" } });
    s.addText(i === 1 ? "Sarlavha" : "Mavzu", { x: 0.7, y: 0.8, w: 10, h: 1, fontSize: 32, bold: true, color: i === 1 ? "1B1B1B" : "FFFFFF", fontFace: "Montserrat" });
    s.addText("Asosiy matn", { x: 0.7, y: 2.6, w: 8, h: 2, fontSize: 18, color: i === 1 ? "333333" : "DDDDDD" });
  }
  return (await pptx.write({ outputType: "nodebuffer" })) as Buffer;
}

/** Lazy rasmlar koʻrinishga olib kelinadi va yuklangani kutiladi. */
const unloaded = async (imgs: import("@playwright/test").Locator) => {
  await imgs.evaluateAll((list) => list.forEach((i) => i.scrollIntoView({ block: "center" })));
  return imgs.evaluateAll((list) => (list as HTMLImageElement[]).filter((i) => !i.complete || i.naturalWidth === 0).length);
};

test("admin shablon yuklaydi → tayyor → yoqadi → foydalanuvchi tanlaydi → taqdimot yaratiladi", async ({ page, browser }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  // 1. Admin .pptx yuklaydi: server tahlil qiladi, shablon sahifasi ochiladi
  await login(page);
  await page.goto("/admin/templates");
  await expect(page.getByRole("heading", { name: "Shablonlar" })).toBeVisible();
  await page.getByTestId("new-template").click();
  await page.getByTestId("template-file").setInputFiles({ name: "E2E Shablon.pptx", mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation", buffer: await makePptx() });
  await expect(page.getByLabel("Nomi")).toHaveValue("E2E Shablon");
  await page.getByTestId("new-category").selectOption("business");
  await page.getByTestId("template-upload").click();

  // 2. Import tugaydi: dizayn sozlamalari va namuna slaydlar paydo boʻladi
  await expect(page).toHaveURL(/\/admin\/templates\/[A-Za-z0-9]+$/);
  await expect(page.getByTestId("save-design")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("role-coverSlide").locator("option")).toHaveCount(3);
  await expect(page.getByTestId("type-previews").locator("li")).toHaveCount(3);
  await page.getByTestId("preview-kind").selectOption("timeline");
  await expect(page.getByTestId("type-previews").locator("li")).toHaveCount(4);
  await page.getByTestId("meta-description").fill("E2E tavsifi");
  await page.getByTestId("meta-save").click();
  await expect(page.getByRole("status").filter({ hasText: "Saqlandi" })).toBeVisible();

  // Urgʻu rangi va xavfsiz hudud saqlanadi
  await page.getByTestId("color-accent").fill("#00aa55");
  await page.getByTestId("safe-x").fill("8");
  await page.getByTestId("save-design").click();
  await expect(page.getByTestId("design-saved")).toBeVisible();
  await expect(page.getByTestId("save-design")).toBeDisabled();
  await expect(page.getByTestId("safe-x")).toHaveValue("8");

  // 3. Yashirin shablon foydalanuvchiga koʻrinmaydi; admin faollashtiradi
  const names = () => page.evaluate(async () => ((await (await fetch("/api/templates")).json()).items as { name: { uz: string } }[]).map((t) => t.name.uz));
  expect(await names()).not.toContain("E2E Shablon");
  await page.getByTestId("toggle-enabled").click();
  await expect(page.getByTestId("toggle-enabled")).toContainText("Nofaol qilish");
  expect(await names()).toContain("E2E Shablon");

  // Roʻyxatda: qidiruv, filtr, preview
  await page.goto("/admin/templates");
  await page.getByTestId("template-search").fill("E2E Shab");
  const row = page.getByTestId("template-row").filter({ hasText: "E2E Shablon" });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("Faol");
  await expect(row).toContainText("Biznes");
  await expect.poll(() => unloaded(row.locator("img"))).toBe(0);
  await page.getByTestId("filter-status").selectOption("inactive");
  await expect(page.getByTestId("template-row")).toHaveCount(0);
  await page.getByTestId("filter-status").selectOption("");

  // 4. Oddiy foydalanuvchi wizardda shablonni koʻradi va taqdimot yaratadi
  const userCtx = await browser.newContext({ baseURL: "http://localhost:3200" });
  const user = await userCtx.newPage();
  user.on("pageerror", (e) => errors.push(e.message));
  await login(user, "shablon-mijoz");
  await user.goto("/admin/templates");
  await expect(user.getByTestId("template-row")).toHaveCount(0);
  await user.goto("/create/presentation");
  await choose(user, "language", "Oʻzbekcha (lotin)");
  await type(user, "topic", "Suv resurslarini tejash");
  await stepIs(user, "refine");
  await next(user);
  await user.getByRole("button", { name: "Oʻzimniki qolsin" }).click();
  await type(user, "subject", "Ekologiya");
  await stepIs(user, "author");
  await next(user);
  await stepIs(user, "teacher");
  await skip(user);
  await choose(user, "planMode", /AI tuzsin/);
  await stepIs(user, "chapters");
  await next(user);
  await choose(user, "density", /^Qisqa/);
  await stepIs(user, "template");
  const tile = user.getByRole("radio", { name: "E2E Shablon" });
  await expect(tile).toBeVisible();
  await expect.poll(() => unloaded(tile.locator("img"))).toBe(0);
  await choose(user, "template", "E2E Shablon");
  await stepIs(user, "slides");
  await next(user);
  await stepIs(user, "summary");
  await finishJob(user);
  await done(user);
  await expect(user.getByTestId("slide")).toHaveCount(12);
  const download = user.waitForEvent("download");
  await user.getByRole("link", { name: "Yuklab olish .pptx" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.pptx$/);

  // 5. Admin oʻchiradi (tasdiqlash oynasi bilan): ishlatilgan shablon ham butunlay oʻchadi
  const jobUrl = user.url();
  await row.getByRole("link", { name: /koʻrish va tahrirlash/ }).click();
  await page.getByTestId("delete-template").click();
  await expect(page.getByRole("dialog")).toContainText("butunlay oʻchiriladi");
  await expect(page.getByTestId("delete-note")).toContainText("1 ta taqdimotda ishlatilgan");
  await page.getByTestId("confirm-delete").click();
  await page.waitForURL(/\/admin\/templates$/);
  await page.getByTestId("template-search").fill("E2E Shab");
  await expect(page.getByTestId("template-row")).toHaveCount(0);
  expect(await names()).not.toContain("E2E Shablon");
  // Eski taqdimot ochiladi (neytral dizaynda) va yuklab olinadi
  await user.goto(jobUrl);
  await expect(user.getByTestId("slide")).toHaveCount(12);
  const again = user.waitForEvent("download");
  await user.getByRole("link", { name: "Yuklab olish .pptx" }).click();
  expect((await again).suggestedFilename()).toMatch(/\.pptx$/);
  await userCtx.close();
  expect(errors).toEqual([]);
});
