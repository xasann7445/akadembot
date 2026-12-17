import { expect, test, type Page } from "@playwright/test";
import { choose, done, finishJob, login, next, shot, skip, stepIs, type } from "./helpers";

const WEB = "http://localhost:3200";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

const balance = (page: Page) =>
  page.evaluate(async () => {
    const me = await (await fetch("/api/me")).json();
    return (me.realBalance + me.bonusBalance) as number;
  });

async function presentationSteps(page: Page) {
  await page.goto("/create/presentation");
  await choose(page, "language", "Oʻzbekcha (lotin)");
  await type(page, "topic", "Quyosh energiyasi");
  await stepIs(page, "refine");
  await next(page);
  await page.getByRole("button", { name: "Oʻzimniki qolsin" }).click();
  await type(page, "subject", "Fizika");
  await stepIs(page, "author");
  await next(page);
  await stepIs(page, "teacher");
  await skip(page);
  await choose(page, "planMode", /AI tuzsin/);
  await stepIs(page, "chapters");
  await next(page);
  await stepIs(page, "slides");
  await next(page);
  await stepIs(page, "summary");
}

async function referatSteps(page: Page) {
  await page.goto("/create/referat");
  await choose(page, "language", "Oʻzbekcha (lotin)");
  await type(page, "institution", "Toshkent davlat universiteti");
  await stepIs(page, "ministry");
  await next(page);
  await type(page, "subject", "Ekologiya");
  await type(page, "topic", "Atmosfera havosi muhofazasi");
  await page.getByRole("button", { name: "Oʻzimniki qolsin" }).click();
  await type(page, "author", "Karimova Dilnoza");
  await type(page, "teacher", "A. Sodiqov");
  for (const id of ["city", "pages"]) {
    await stepIs(page, id);
    await next(page);
  }
  await choose(page, "planMode", /AI tuzsin/);
  await stepIs(page, "sources");
  await skip(page);
  await choose(page, "template", /Klassik/);
  await stepIs(page, "summary");
}

// Barcha testlar bitta IP dan keladi: oldingilari sarflagan daqiqalik soʻrov limiti tiklanishini kutamiz.
test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: WEB });
  const headers = (await api.get("/api/auth/config")).headers();
  const waits = [...(headers.ratelimit ?? "").matchAll(/t=(\d+)/g)].map((m) => Number(m[1]));
  await new Promise((resolve) => setTimeout(resolve, Math.max(0, ...waits) * 1000));
  await api.dispose();
});

test("toʻliq yoʻl: roʻyxatdan oʻtishdan admin dashboardgacha", async ({ page: admin, browser }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  const watch = (page: Page) => page.on("pageerror", (e) => errors.push(e.message));

  // Taklif qiluvchi
  const inviterContext = await browser.newContext({ baseURL: WEB });
  const inviter = await inviterContext.newPage();
  watch(inviter);
  await login(inviter, "yakuniy-taklif");
  await inviter.goto("/referal");
  const link = await inviter.getByRole("textbox", { name: "Sayt havolasi" }).inputValue();

  // Roʻyxatdan oʻtish (referal havolasi orqali): bonus yoʻq, birinchi ish bepul
  const context = await browser.newContext({ baseURL: WEB });
  const user = await context.newPage();
  watch(user);
  await user.goto(link);
  await login(user, "yakuniy");
  await expect(user.getByTestId("free-job-banner")).toBeVisible();

  // Insho
  await user.goto("/create/essay");
  await choose(user, "type", /Maktab/);
  await choose(user, "language", "Oʻzbekcha (lotin)");
  await type(user, "topic", "Vatan ostonadan boshlanadi");
  await user.getByRole("button", { name: "Oʻzimniki qolsin" }).click();
  await stepIs(user, "words");
  await next(user);
  await stepIs(user, "experience");
  await skip(user);
  await type(user, "author", "Dilnoza Karimova");
  await choose(user, "level", "Oʻrtacha");
  await stepIs(user, "summary");
  await finishJob(user);
  await done(user);
  const afterEssay = await balance(user);
  expect(afterEssay).toBe(0); // birinchi ish bepul edi

  // Taqdimotga mablagʻ yetmaydi
  await presentationSteps(user);
  await expect(user.getByText("Balans yetarli emas.")).toBeVisible();
  await user.waitForTimeout(1200); // qoralama kechikib saqlanadi

  // Chek yuklash UI si olib tashlangan; chekli soʻrov API orqali (admin qoʻlda tasdiqlashi qoladi).
  await user.goto("/balance");
  const sent = await user.evaluate(async (b64) => {
    const form = new FormData();
    form.append("amount", "25000");
    form.append("file", new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: "image/png" }), "chek.png");
    return (await fetch("/api/topups", { method: "POST", body: form })).status;
  }, PNG.toString("base64"));
  expect(sent).toBe(201);

  // Admin tasdiqlaydi
  watch(admin);
  await login(admin);
  await admin.goto("/admin/topups");
  const row = admin.getByTestId("topup-row").filter({ hasText: "Test yakuniy" });
  await row.getByRole("button", { name: "Tasdiqlash" }).click();
  await expect(row).toHaveCount(0);

  await user.goto("/balance");
  expect(await balance(user)).toBe(afterEssay + 25_000);

  // Taqdimot: qoralama saqlangan, xulosa qadamidan davom etamiz
  await user.goto("/create/presentation");
  await user.getByRole("dialog").getByRole("button", { name: "Davom etish" }).click();
  await stepIs(user, "summary");
  await finishJob(user);
  await done(user);
  await expect(user.getByTestId("slide").first()).toBeVisible();

  // Referat
  await referatSteps(user);
  await finishJob(user);
  await done(user);
  await expect(user.getByTestId("toc")).toContainText("Mundarija");
  const left = await balance(user);
  expect(left).toBe(afterEssay + 25_000 - 3000 - 4000);

  // Referal: birinchi ish uchun 1 500 va toʻlovning 20% i
  await inviter.goto("/referal");
  await expect(inviter.getByTestId("invited")).toHaveText("1");
  expect(await balance(inviter)).toBe(1500 + 5000);

  // Admin dashboard
  await admin.goto("/admin");
  await expect(admin.getByTestId("stat-revenue")).not.toHaveText("0 soʻm");
  await expect(admin.getByTestId("stat-jobs")).not.toHaveText("0");

  // Proksi orqali hajm chegaralari: 15 MB manba oʻtadi, kattasi osilib qolmay rad etiladi
  const upload = (size: number) =>
    user.request.post("/api/uploads/source", {
      headers: { origin: WEB },
      multipart: { file: { name: "katta.txt", mimeType: "text/plain", buffer: Buffer.alloc(size, "a ") } },
      timeout: 60_000,
    });
  expect((await upload(15 * 1024 * 1024)).status()).toBe(201);
  expect((await upload(22 * 1024 * 1024)).status()).toBe(413);
  // Proksi chegarasidan (25 MB) kattasi ham xato bilan tugaydi, osilib qolmaydi.
  expect((await upload(30 * 1024 * 1024)).ok()).toBe(false);

  // Forma maydonlari stilsiz qolmasin
  await user.goto("/create/essay");
  await user.goto("/balance");
  await expect(user.getByRole("textbox", { name: "Promokod" })).toHaveCSS("border-top-width", "1px");

  // ---- Mobil (390px) va tungi rejim ----
  const state = await context.storageState();
  const adminState = await admin.context().storageState();
  await user.goto("/tasks");
  await expect(user.locator('[data-status="done"]')).toHaveCount(3);
  const taskUrls = await user.locator('a[href^="/tasks/"]').evaluateAll((links) => links.map((a) => a.getAttribute("href")!));
  expect(taskUrls.length).toBeGreaterThanOrEqual(3);

  for (const scheme of ["light", "dark"] as const) {
    const mobile = await browser.newContext({ baseURL: WEB, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: scheme, storageState: state });
    const phone = await mobile.newPage();
    watch(phone);
    const pages = [
      ["bosh-sahifa", "/"],
      ["wizard", "/create/presentation"],
      ["vazifalar", "/tasks"],
      ["natija", taskUrls[1]!],
      ["balans", "/balance"],
      ["yordamchi", "/assistant"],
      ["profil", "/profile"],
      ["referal", "/referal"],
    ];
    for (const [name, url] of pages) {
      await phone.goto(url!);
      await expect(phone.locator("main")).toBeVisible();
      await phone.waitForLoadState("networkidle");
      const overflow = await phone.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${url} gorizontal surilmasligi kerak`).toBeLessThanOrEqual(0);
      await shot(phone, `mobil-${scheme === "dark" ? "tungi-" : ""}${name}`);
    }
    await mobile.close();

    const adminMobile = await browser.newContext({ baseURL: WEB, viewport: { width: 390, height: 844 }, colorScheme: scheme, storageState: adminState });
    const panel = await adminMobile.newPage();
    watch(panel);
    for (const section of ["", "/users", "/topups?x", "/jobs", "/prices", "/usage"]) {
      await panel.goto(`/admin${section.replace("?x", "")}`);
      await panel.waitForLoadState("networkidle");
      const overflow = await panel.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `/admin${section} gorizontal surilmasligi kerak`).toBeLessThanOrEqual(0);
    }
    await panel.goto("/admin");
    await expect(panel.getByTestId("stat-revenue")).toBeVisible();
    await shot(panel, `mobil-${scheme === "dark" ? "tungi-" : ""}admin`);
    await adminMobile.close();
  }

  // Kompyuterda tungi rejim
  await admin.emulateMedia({ colorScheme: "dark" });
  await admin.goto("/admin");
  await expect(admin.getByTestId("stat-revenue")).toBeVisible();
  await shot(admin, "tungi-admin-dashboard", true);
  await user.emulateMedia({ colorScheme: "dark" });
  await user.goto("/");
  await user.waitForLoadState("networkidle");
  await shot(user, "tungi-bosh-sahifa", true);

  await context.close();
  await inviterContext.close();
  expect(errors).toEqual([]);
});
