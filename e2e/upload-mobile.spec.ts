import { devices, expect, test } from "@playwright/test";
import { login, stepIs, next } from "./helpers";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
const DOC_ACCEPT = ".pdf,.docx,.txt,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

// Brauzer turi loyiha sozlamasidan (chromium) olinadi, qurilma esa emulyatsiya qilinadi.
const strip = ({ defaultBrowserType: _ignored, ...rest }: (typeof devices)[string]) => rest;
const PHONES = { iPhone: strip(devices["iPhone 13"]), Android: strip(devices["Pixel 7"]) };

for (const [name, device] of Object.entries(PHONES)) {
  test.describe(`${name}`, () => {
    test.use(device);

    test("chek: galereya input'ida capture yoʻq, fayl tanlanadi, input ko'rinmas emas", async ({ page }) => {
      await login(page, `mobil-${name.toLowerCase()}`);
      await page.goto("/balance");
      const gallery = page.getByTestId("file-input");
      await expect(gallery).toHaveAttribute("accept", "image/*,application/pdf");
      expect(await gallery.getAttribute("capture")).toBeNull();
      // display:none emas: vizual yashirin
      const style = await gallery.evaluate((el) => ({ display: getComputedStyle(el).display, opacity: getComputedStyle(el).opacity }));
      expect(style.display).not.toBe("none");
      expect(style.opacity).toBe("0");

      // Alohida "Rasmga olish" tugmasi capture bilan; asosiy tugma esa galereya
      const camera = page.getByTestId("camera-input");
      await expect(camera).toHaveAttribute("capture", "environment");
      await expect(page.getByText("Galereyadan tanlash")).toBeVisible();
      await expect(page.getByText("Rasmga olish")).toBeVisible();

      // Asosiy tugma bosilganda fayl tanlash oynasi ochiladi va fayl galereyadan tanlanadi
      const chooser = page.waitForEvent("filechooser");
      await page.getByText("Galereyadan tanlash").click();
      await (await chooser).setFiles({ name: "chek.png", mimeType: "image/png", buffer: PNG });
      await expect(page.getByText("chek.png")).toBeVisible();
      // Telegram brauzeri emas: eslatma yoʻq
      await expect(page.getByTestId("webview-note")).toHaveCount(0);
    });

    test("konspekt fayli: accept soddalashgan, capture yoʻq, fayl tanlanadi", async ({ page }) => {
      await login(page, `mobil-konspekt-${name.toLowerCase()}`);
      await page.goto("/create/summary");
      await stepIs(page, "source");
      await next(page);
      await stepIs(page, "file");
      const input = page.getByTestId("file-input");
      await expect(input).toHaveAttribute("accept", DOC_ACCEPT);
      expect(await input.getAttribute("capture")).toBeNull();
      expect(await input.evaluate((el) => getComputedStyle(el).display)).not.toBe("none");
      await expect(page.getByTestId("camera-input")).toHaveCount(0);

      const chooser = page.waitForEvent("filechooser");
      await page.getByText("Fayl tanlash").click();
      await (await chooser).setFiles({ name: "matn.txt", mimeType: "text/plain", buffer: Buffer.from("Suv resurslari haqida matn. ".repeat(10)) });
      await expect(page.getByText("matn.txt")).toBeVisible();
    });
  });
}

test.describe("Telegram ichki brauzeri", () => {
  test.use({ ...strip(devices["Pixel 7"]), userAgent: `${devices["Pixel 7"].userAgent} Telegram-Android/10.0` });

  test("eslatma va tashqi brauzerda ochish havolasi chiqadi", async ({ page }) => {
    await login(page, "mobil-telegram");
    await page.goto("/balance");
    const note = page.getByTestId("webview-note");
    await expect(note).toContainText("Rasm tanlanmasa, saytni brauzerda oching");
    await expect(note.getByRole("link", { name: "Brauzerda ochish" })).toHaveAttribute("href", /^intent:\/\/.+\/balance#Intent;scheme=http/);
  });
});

test.describe("iPhone Telegram brauzeri", () => {
  test.use({ ...strip(devices["iPhone 13"]), userAgent: `${devices["iPhone 13"].userAgent} Telegram-iOS/10.0` });

  test("'Brauzerda ochish' havolasi yoʻq, oʻrniga Safari matni", async ({ page }) => {
    await login(page, "mobil-ios-tg");
    await page.goto("/balance");
    const note = page.getByTestId("webview-note");
    await expect(note).toContainText("Rasm tanlanmasa, saytni brauzerda oching");
    await expect(note).toContainText("••• → Safari");
    await expect(note.getByRole("link")).toHaveCount(0);
    // Telegram brauzerida "Chekni botga yuborish" tugmasi yuklash maydonidan tepada va koʻzga tashlanadi
    const bot = page.getByTestId("bot-receipt");
    await expect(page.getByTestId("bot-send")).toHaveText(/Chekni botga yuborish/);
    const [botBox, dropBox] = [await bot.boundingBox(), await page.getByTestId("file-input").boundingBox()];
    expect(botBox!.y).toBeLessThan(dropBox!.y);
  });
});

test.describe("Clipboard", () => {
  test.use({ ...strip(devices["Pixel 7"]) });

  test("'Rasmni joylashtirish' tugmasi faqat clipboard.read bor boʻlsa koʻrinadi", async ({ page }) => {
    await login(page, "mobil-clip");
    await page.goto("/balance");
    await expect(page.getByTestId("paste-image")).toBeVisible();
  });

  test("clipboard.read qoʻllanmasa tugma koʻrinmaydi", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", { value: { writeText: async () => {} }, configurable: true });
    });
    await login(page, "mobil-noclip");
    await page.goto("/balance");
    await expect(page.getByTestId("file-input")).toBeAttached();
    await expect(page.getByTestId("paste-image")).toHaveCount(0);
  });

  test("buferdagi rasm yuklash maydoniga qoʻyiladi", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await login(page, "mobil-clip2");
    await page.goto("/balance");
    await page.evaluate(async (b64) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      await navigator.clipboard.write([new ClipboardItem({ "image/png": new Blob([bytes], { type: "image/png" }) })]);
    }, PNG.toString("base64"));
    await page.getByTestId("paste-image").click();
    await expect(page.getByText("pasted.png")).toBeVisible();
  });
});
