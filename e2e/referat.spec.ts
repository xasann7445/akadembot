import { expect, test } from "@playwright/test";
import { choose, done, finishJob, login, next, shot, stepIs, topUp, type } from "./helpers";

test("referat: manba yuklash, shablon, mundarija va .docx", async ({ page, browser }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await login(page, "referat");
  await topUp(page, browser, 5000); // narx (4 000) yangi foydalanuvchi bonusidan (3 000) koʻp
  await page.goto("/create/referat");
  await choose(page, "language", "Oʻzbekcha (lotin)");
  await type(page, "institution", "Toshkent davlat universiteti");
  await stepIs(page, "ministry");
  await next(page);
  await type(page, "subject", "Ekologiya");
  await type(page, "topic", "Orol dengizi muammosi");
  await page.getByRole("button", { name: "Oʻzimniki qolsin" }).click();
  await type(page, "author", "Karimova Dilnoza");
  await type(page, "teacher", "A. Sodiqov");
  await stepIs(page, "city");
  await next(page);
  await stepIs(page, "pages");
  await next(page);
  await choose(page, "planMode", /AI tuzsin/);

  await stepIs(page, "sources");
  await page.getByTestId("file-input").first().setInputFiles({
    name: "manba.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Orol dengizi sathi sugʻorish tufayli keskin pasaygan."),
  });
  await expect(page.getByText("manba.txt")).toBeVisible();
  await shot(page, "08-manba-yuklash");
  await next(page);

  await stepIs(page, "template");
  await shot(page, "09-hujjat-shablonlari", true);
  await choose(page, "template", /Akademik koʻk/);
  await stepIs(page, "summary");
  await expect(page.getByTestId("price")).toHaveText("4 000 soʻm");
  await finishJob(page);
  await done(page);

  await expect(page.getByTestId("toc")).toContainText("Mundarija");
  await expect(page.getByTestId("toc")).toContainText("Kirish");
  await expect(page.getByTestId("toc")).toContainText("Xulosa");
  await shot(page, "10-referat-tayyor");

  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Yuklab olish .docx" }).click();
  expect((await download).suggestedFilename()).toBe("Orol dengizi muammosi.docx");
  expect(errors).toEqual([]);
});
