import { devices, expect, test } from "@playwright/test";
import { login, stepIs, next } from "./helpers";

const DOC_ACCEPT = ".pdf,.docx,.txt,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

// Brauzer turi loyiha sozlamasidan (chromium) olinadi, qurilma esa emulyatsiya qilinadi.
const strip = ({ defaultBrowserType: _ignored, ...rest }: (typeof devices)[string]) => rest;
const PHONES = { iPhone: strip(devices["iPhone 13"]), Android: strip(devices["Pixel 7"]) };

for (const [name, device] of Object.entries(PHONES)) {
  test.describe(`${name}`, () => {
    test.use(device);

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
