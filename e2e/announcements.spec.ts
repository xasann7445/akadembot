import { createServer, type Server } from "node:http";
import { expect, test, type Page } from "@playwright/test";
import { login, shot } from "./helpers";

// Eʼlonlar botga ulanishi uchidan uchiga: haqiqiy API va sayt, Telegram Bot API oʻrnida shu yerdagi soxta server
// (playwright.config.ts: TELEGRAM_API_URL). Haqiqiy foydalanuvchiga hech narsa yuborilmaydi.
const calls: { method: string; body: Record<string, unknown> }[] = [];
let nextMessage = 1000;
let server: Server;

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      const method = req.url?.split("/").pop() ?? "";
      const body = raw.startsWith("{") ? (JSON.parse(raw) as Record<string, unknown>) : {};
      calls.push({ method, body });
      const result = method === "sendMessage" || method === "sendPhoto" ? { message_id: nextMessage++ } : true;
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ ok: true, result }));
    });
  });
  await new Promise<void>((resolve) => server.listen(4299, "127.0.0.1", resolve));
});
test.afterAll(() => void server?.close());

const count = (method: string) => calls.filter((c) => c.method === method).length;

async function flow(page: Page, tag: string, title: string) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await login(page);
  await page.goto("/admin/announcements");

  await page.getByLabel("Sarlavha", { exact: true }).fill(title);
  await page.getByLabel("Matn", { exact: true }).fill("Yangi imkoniyat qoʻshildi");
  await page.getByLabel("Matn", { exact: true }).selectText();
  await page.getByRole("button", { name: "Qalin" }).click();
  await expect(page.getByLabel("Matn", { exact: true })).toHaveValue("**Yangi imkoniyat qoʻshildi**");
  await page.getByLabel("Tugma matni").fill("Ochish");
  await page.getByLabel("Tugma havolasi").fill("https://example.uz/app");
  await page.getByLabel("Tugma turi").selectOption("webapp");
  await expect(page.getByTestId("announcement-preview")).toContainText(title);
  await shot(page, `announce-${tag}-1-forma`, true);
  await page.getByRole("button", { name: "Qoralama sifatida saqlash" }).click();

  const card = page.getByTestId("announcement-card").filter({ hasText: title });
  await expect(card.getByTestId("announcement-status")).toHaveText("Qoralama");

  // Sinov: faqat adminning oʻziga
  const before = count("sendMessage");
  await card.getByRole("button", { name: /Sinov/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "Sinov xabari" })).toBeVisible();
  expect(count("sendMessage")).toBe(before + 1);
  const test = calls.filter((c) => c.method === "sendMessage").at(-1)!;
  expect(String(test.body.chat_id)).toBe("dev-user");
  expect(String(test.body.text)).not.toContain("**");
  expect(String(test.body.text)).toContain("<b>Yangi imkoniyat qoʻshildi</b>");
  expect(test.body.reply_markup).toMatchObject({ inline_keyboard: [[{ text: "Ochish", web_app: { url: "https://example.uz/app" } }]] });

  // Hammaga yuborish: avval tasdiq oynasi (nechta kishiga ketishi va koʻrinishi)
  await card.getByRole("button", { name: "Hammaga yuborish" }).click();
  await expect(page.getByTestId("send-confirm-count")).toContainText(/\d+ ta foydalanuvchiga/);
  const recipients = Number((await page.getByTestId("send-confirm-count").locator("b").textContent()) ?? 0);
  expect(recipients).toBeGreaterThan(0);
  await shot(page, `announce-${tag}-2-tasdiq`);
  const beforeAll = count("sendMessage");
  await page.getByRole("button", { name: "Ha, yuborish" }).click();

  await expect(card.getByTestId("announcement-status")).toHaveText("Yuborildi", { timeout: 60_000 });
  await expect(card.getByTestId("announcement-progress")).toContainText(`Jami: ${recipients}`);
  expect(count("sendMessage") - beforeAll).toBe(recipients);
  await shot(page, `announce-${tag}-3-yuborildi`, true);

  // Oʻchirish: tasdiq matni, soʻng hamma xabar uchun deleteMessage
  const beforeDelete = count("deleteMessage");
  await card.getByRole("button", { name: "Oʻchirish" }).click();
  await expect(page.getByTestId("delete-confirm")).toHaveText("Bu eʼlon barcha foydalanuvchilardan ham oʻchiriladi. Davom etasizmi?");
  await expect(page.getByTestId("delete-48h-warning")).toHaveCount(0);
  await shot(page, `announce-${tag}-4-ochirish`);
  await page.getByRole("button", { name: "Ha, oʻchirish" }).click();
  await expect(card.getByTestId("announcement-status")).toHaveText("Oʻchirildi", { timeout: 60_000 });
  expect(count("deleteMessage") - beforeDelete).toBe(recipients);
  await expect(card.getByTestId("undeletable-note")).toHaveCount(0);
  await shot(page, `announce-${tag}-5-ochirildi`, true);
  expect(errors).toEqual([]);
}

test("eʼlon: yaratish, sinov, hammaga yuborish, progress, oʻchirish (kompyuter)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await flow(page, "desktop", "Kompyuter eʼloni");
});

test("eʼlon: yaratish, sinov, hammaga yuborish, progress, oʻchirish (mobil)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await flow(page, "mobil", "Mobil eʼlon");
});

test("48 soatdan eski eʼlon: oldindan ogohlantirish va oʻchirilmagan xabarlar hisoboti", async ({ page }) => {
  const old = new Date(Date.now() - 72 * 3600_000).toISOString();
  const item = {
    id: "eski-1",
    title: "Eski eʼlon",
    body: "Matn",
    createdAt: old,
    status: "SENT",
    imageUrl: null,
    buttonText: null,
    buttonUrl: null,
    buttonKind: null,
    startedAt: old,
    finishedAt: old,
    deletedAt: null,
    progress: { total: 10, sent: 8, failed: 1, blocked: 1, pending: 0, deleted: 0, gone: 0, undeletable: 3, etaSeconds: null },
  };
  await login(page);
  await page.route("**/api/admin/announcements", (route) => (route.request().method() === "GET" ? route.fulfill({ json: [item] }) : route.continue()));
  await page.goto("/admin/announcements");
  const card = page.getByTestId("announcement-card").filter({ hasText: "Eski eʼlon" });
  await expect(card.getByTestId("undeletable-note")).toHaveText("3 ta xabarni Telegram oʻchirishga ruxsat bermadi, ular chatlarda qoladi.");
  await card.getByRole("button", { name: "Oʻchirish" }).click();
  await expect(page.getByTestId("delete-48h-warning")).toContainText("48 soat");
  await shot(page, "announce-48soat");
});

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

for (const [tag, size] of [["kompyuter", { width: 1280, height: 900 }], ["mobil", { width: 390, height: 844 }]] as const) {
  test(`eʼlon rasmi fayl sifatida yuklanadi: tekshiruv, koʻrinish, botga yuborish (${tag})`, async ({ page }) => {
    await page.setViewportSize(size);
    await login(page);
    await page.goto("/admin/announcements");
    const input = page.getByTestId("announcement-image-input");
    const title = `Rasmli eʼlon ${tag}`;
    await page.getByLabel("Sarlavha", { exact: true }).fill(title);
    await page.getByLabel("Matn", { exact: true }).fill("Rasm bilan birga boradi");

    // Notoʻgʻri tur va katta fayl brauzerning oʻzida rad etiladi
    await input.setInputFiles({ name: "a.gif", mimeType: "image/gif", buffer: Buffer.from("GIF89a") });
    await expect(page.getByTestId("announcement-image-error")).toContainText("JPG, PNG yoki WebP");
    await input.setInputFiles({ name: "katta.png", mimeType: "image/png", buffer: Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024 + 10)]) });
    await expect(page.getByTestId("announcement-image-error")).toContainText("5 MB");
    await expect(page.getByTestId("announcement-preview").locator("img")).toHaveCount(0);

    // Toʻgʻri rasm: oldindan koʻrinish, serverga yuklanadi
    await input.setInputFiles({ name: "rasm.png", mimeType: "image/png", buffer: PNG });
    await expect(page.getByTestId("announcement-image-error")).toHaveCount(0);
    await expect(page.getByTestId("announcement-preview").locator("img")).toBeVisible();
    await expect(page.getByText("yuklandi ✓")).toBeVisible();
    await shot(page, `announce-rasm-${tag}-1-forma`, true);
    await page.getByRole("button", { name: "Qoralama sifatida saqlash" }).click();

    const card = page.getByTestId("announcement-card").filter({ hasText: title });
    await expect(card.getByTestId("announcement-thumb")).toBeVisible();
    const photosBefore = count("sendPhoto");
    await card.getByRole("button", { name: /Sinov/ }).click();
    await expect(page.getByRole("status").filter({ hasText: "Sinov xabari" })).toBeVisible();
    expect(count("sendPhoto")).toBe(photosBefore + 1);

    await card.getByRole("button", { name: "Hammaga yuborish" }).click();
    await expect(page.getByTestId("send-confirm-count")).toContainText(/\d+ ta foydalanuvchiga/);
    await expect(page.getByRole("dialog").locator("img")).toBeVisible();
    await shot(page, `announce-rasm-${tag}-2-tasdiq`);
    await page.getByRole("button", { name: "Ha, yuborish" }).click();
    await expect(card.getByTestId("announcement-status")).toHaveText("Yuborildi", { timeout: 60_000 });
    expect(count("sendPhoto")).toBeGreaterThan(photosBefore + 1);

    await card.getByRole("button", { name: "Oʻchirish" }).click();
    await page.getByRole("button", { name: "Ha, oʻchirish" }).click();
    await expect(card.getByTestId("announcement-status")).toHaveText("Oʻchirildi", { timeout: 60_000 });
    await shot(page, `announce-rasm-${tag}-3-ochirildi`, true);
  });
}
