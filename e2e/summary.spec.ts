import { expect, test } from "@playwright/test";
import { choose, done, finishJob, login, next, shot, skip, stepIs } from "./helpers";

const TEXT =
  "Suv resurslari daryolar, koʻllar va yer osti suvlaridan iborat boʻlib, ular qishloq xoʻjaligi va sanoat uchun asosiy manba hisoblanadi. " +
  "Tomchilatib sugʻorish suvni tejaydi va hosildorlikni oshiradi. Orol dengizining qurishi mintaqa ekologiyasiga katta zarar yetkazdi. ".repeat(3);

for (const [name, viewport] of [["kompyuter", { width: 1280, height: 800 }], ["mobil", { width: 390, height: 780 }]] as const) {
  test(`hujjatlar sahifasida 4 ta karta (${name})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await login(page, `hujjat-${name}`);
    await page.goto("/documents");
    const cards = page.locator("main ul li");
    await expect(cards).toHaveCount(4);
    await expect(page.getByText("Tez orada")).toHaveCount(0);
    for (const gone of ["Kurs ishi", "Tezis", "Dars rejasi", "Tarjima", "Rezyume"]) await expect(page.getByText(gone)).toHaveCount(0);
    for (const label of ["Insho", "Referat", "Mustaqil ish", "Konspekt"]) await expect(page.getByRole("link", { name: new RegExp(label) })).toBeVisible();
    if (name === "kompyuter") {
      // 2x2: birinchi qatorda ikkita, ikkinchi qatorda ikkita karta
      const tops = await cards.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
      expect(new Set(tops).size).toBe(2);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await shot(page, `hujjatlar-${name}`);
  });
}

test("konspekt: matndan wizard, natija va .docx yuklab olish", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await login(page, "konspekt");

  await page.goto("/create/summary");
  await choose(page, "source", /Matnni oʻzim/);
  await stepIs(page, "text");
  await page.locator('[data-step="text"] textarea').fill(TEXT);
  await next(page);
  await choose(page, "size", "Qisqa");
  await choose(page, "language", "Oʻzbekcha");
  await stepIs(page, "topic");
  await skip(page);
  await stepIs(page, "summary");
  await expect(page.getByTestId("price")).toHaveText("Birinchi ish bepul");
  await finishJob(page);
  await done(page);

  await expect(page.getByTestId("summary-result")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Xulosa" })).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Yuklab olish .docx" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.docx$/);
  await shot(page, "konspekt-tayyor", true);
  expect(errors).toEqual([]);
});

test("konspekt: fayl yuklash va skanerlangan PDF rad etiladi", async ({ page }) => {
  await login(page, "konspekt-fayl");
  await page.goto("/create/summary");
  await stepIs(page, "source");
  await next(page);
  await stepIs(page, "file");
  const input = page.getByTestId("file-input");
  const scanned = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] >>\nendobj\ntrailer\n<< /Root 1 0 R /Size 4 >>\n%%EOF");
  await input.setInputFiles({ name: "skan.pdf", mimeType: "application/pdf", buffer: scanned });
  await expect(page.getByText(/skanerlangan yoki matnsiz/)).toBeVisible();
  await expect(page.getByText("skan.pdf")).toHaveCount(0);

  await input.setInputFiles({ name: "matn.txt", mimeType: "text/plain", buffer: Buffer.from(TEXT) });
  await expect(page.getByText("matn.txt")).toBeVisible();
  await next(page);
  await stepIs(page, "size");
});
