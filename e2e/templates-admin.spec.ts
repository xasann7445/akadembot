import { expect, test } from "@playwright/test";
import pptxModule from "pptxgenjs";
import { choose, confirmTemplate, done, finishJob, login, next, skip, stepIs, type } from "./helpers";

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

  // Xavfsiz hudud ramkasi: sichqoncha bilan surish va tutqichdan kichraytirish; maydonlar bilan ikki tomonlama bogʻliq
  const frame = page.getByTestId("safe-frame");
  const drag = async (target: typeof frame, dx: number, dy: number) => {
    await expect(target).toBeVisible();
    await target.scrollIntoViewIfNeeded();
    const b = (await target.boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2 + dx / 2, b.y + b.height / 2 + dy / 2, { steps: 4 });
    await page.mouse.move(b.x + b.width / 2 + dx, b.y + b.height / 2 + dy, { steps: 4 });
    await page.mouse.up();
  };
  await drag(frame, -400, 0);
  await expect(page.getByTestId("safe-x")).toHaveValue("0");
  await drag(page.getByTestId("safe-handle-e"), -600, 0);
  // Juda kichrayib ketmaydi: eng kichik kenglikda toʻxtaydi
  await expect(page.getByTestId("safe-w")).toHaveValue("45");
  await page.getByTestId("safe-x").fill("15");
  await expect(frame).toHaveAttribute("style", /left: 15%/);
  // Slayddan chiqadigan qiymat saqlanmaydi (ramka oʻzi oʻzgartirilmaydi)
  await page.getByTestId("safe-x").fill("60");
  await expect(page.getByTestId("safe-problem")).toBeVisible();
  await expect(page.getByTestId("safe-save")).toBeDisabled();
  await page.getByTestId("safe-x").fill("15");
  // Sensorli ekran: barmoq bilan pastki tomonni yuqoriga
  const handle = page.getByTestId("safe-handle-s");
  await handle.scrollIntoViewIfNeeded();
  const hb = (await handle.boundingBox())!;
  const touch = { pointerId: 7, pointerType: "touch", isPrimary: true, button: 0 };
  await handle.dispatchEvent("pointerdown", { ...touch, clientX: hb.x + 10, clientY: hb.y + 10 });
  await handle.dispatchEvent("pointermove", { ...touch, clientX: hb.x + 10, clientY: hb.y - 300 });
  await handle.dispatchEvent("pointerup", { ...touch, clientX: hb.x + 10, clientY: hb.y - 300 });
  await expect(page.getByTestId("safe-h")).toHaveValue("45");
  await page.getByTestId("safe-save").click();
  await expect(page.getByTestId("safe-save")).toBeDisabled();
  // Bekor qilish va avtomatikka qaytarish
  await drag(frame, 0, 100);
  await page.getByTestId("safe-cancel").click();
  await expect(page.getByTestId("safe-x")).toHaveValue("15");
  await page.getByTestId("safe-auto").click();
  await expect(page.getByTestId("safe-mode")).toContainText("Avtomatik");
  await page.getByTestId("safe-cancel").click();
  await expect(page.getByTestId("safe-mode")).toContainText("Admin bergan");
  // Titul hududi alohida: berilmagan boʻlsa kontentnikidan boshlanadi; surilsa faqat titul hududi oʻzgaradi
  await page.getByTestId("safe-target-coverSafe").click();
  await expect(page.getByTestId("coverSafe-x")).toHaveValue("15");
  await drag(frame, -400, 0);
  await expect(page.getByTestId("coverSafe-x")).toHaveValue("0");
  await expect(page.getByTestId("coverSafe-w")).toHaveValue("45");
  await expect(page.getByTestId("coverSafe-h")).toHaveValue("45");
  await page.getByTestId("safe-save").click();
  await expect(page.getByTestId("safe-save")).toBeDisabled();
  const saved = await page.evaluate(async (id) => (await (await fetch(`/api/admin/templates/${id}`)).json()).design, page.url().split("/").pop());
  expect(saved.safe).toEqual({ x: 15, y: expect.any(Number), w: 45, h: 45 });
  expect(saved.coverSafe).toMatchObject({ x: 0, w: 45, h: 45 });
  // Tor hudud: qaysi tur qisqartirilishi yoki ishlatilmasligi koʻrsatiladi
  await expect(page.getByTestId("safe-overflow")).toBeVisible();

  // Element rangi: katta preview da 3 marta bosish → rang oynasi; rang darhol koʻrinadi, shablonda saqlanadi
  await page.getByTestId("safe-target-safe").click();
  await page.getByTestId("preview-kind").selectOption("cards_3");
  const main = page.getByTestId("color-pick-main");
  const tripleClick = async (sel: string) => {
    const el = main.locator(sel).first();
    await el.scrollIntoViewIfNeeded();
    const b = (await el.boundingBox())!;
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2, { clickCount: 3 });
  };
  await tripleClick('g[data-role="title"] text');
  await expect(page.getByTestId("color-panel")).toContainText("Sarlavha");
  await expect(page.getByTestId("color-mark").first()).toBeVisible();
  await page.getByTestId("color-hex").fill("AA0000");
  await expect(main.locator('g[data-role="title"] text').first()).toHaveAttribute("fill", "#AA0000");
  // 2-kartaning kichik sarlavhasi alohida: 1-karta oʻzgarmaydi
  const sub1 = await main.locator('g[data-role="subhead"][data-item="1"] text').first().getAttribute("fill");
  await tripleClick('g[data-role="subhead"][data-item="2"] text');
  await expect(page.getByTestId("color-panel")).toContainText("Kichik sarlavha");
  await expect(page.getByTestId("color-only-item")).toBeChecked();
  await page.getByTestId("swatch-preset-27AE60").click();
  await expect(main.locator('g[data-role="subhead"][data-item="2"] text').first()).toHaveAttribute("fill", "#27AE60");
  await expect(main.locator('g[data-role="subhead"][data-item="1"] text').first()).toHaveAttribute("fill", sub1!);
  await page.getByTestId("save-design").click();
  await expect(page.getByTestId("design-saved")).toBeVisible();
  const colored = await page.evaluate(async (id) => (await (await fetch(`/api/admin/templates/${id}`)).json()).design.colors, page.url().split("/").pop());
  expect(colored).toEqual({ content: { title: "AA0000", "subhead.2": "27AE60" } });
  // Standartga qaytarish: faqat shu element; hammasi — butun shablon
  await page.getByTestId("color-reset").click();
  await expect(main.locator('g[data-role="subhead"][data-item="2"] text').first()).toHaveAttribute("fill", sub1!);
  await page.getByTestId("color-reset-all").click();
  await expect(main.locator('g[data-role="title"] text').first()).not.toHaveAttribute("fill", "#AA0000");
  await page.getByTestId("color-close").click();
  await expect(page.getByTestId("color-panel")).toHaveCount(0);
  await page.getByTestId("save-design").click();
  await expect(page.getByTestId("design-saved")).toBeVisible();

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
  await stepIs(user, "slides");
  await next(user);
  await stepIs(user, "summary");
  await finishJob(user);
  await done(user);
  await expect(user.getByTestId("slide")).toHaveCount(12);
  // Shablon matn tayyor boʻlgach tanlanadi: kartochka rasmlari yuklangan, tasdiqlagach .pptx ochiladi
  const tile = user.getByRole("radio", { name: /E2E Shablon/ });
  await expect(tile).toBeVisible();
  await expect.poll(() => unloaded(tile.locator("img"))).toBe(0);
  await confirmTemplate(user, /E2E Shablon/);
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
