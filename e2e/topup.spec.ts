import { expect, test } from "@playwright/test";
import { login, shot } from "./helpers";

const HOOK = "http://127.0.0.1:4200/api/payments/sms-webhook";
const AUTH = { authorization: "Bearer e2e-sms-secret-0123456789abcdef" };
/** CardXabar xabari: vaqti hozirgi (Toshkent), aks holda eski xabar deb rad etiladi. */
const sms = (amount: string, id: string) => {
  const t = new Date(Date.now() + 5 * 3_600_000);
  const p = (n: number) => String(n).padStart(2, "0");
  const time = `${p(t.getUTCDate())}.${p(t.getUTCMonth() + 1)}.${String(t.getUTCFullYear()).slice(2)} ${p(t.getUTCHours())}:${p(t.getUTCMinutes())}`;
  return { text: `🟢 Perevod na kartu\n➕ ${amount} UZS\n💳 ***9012\n📍 TEST\n🕓 ${time}\n💵 183 145.71 UZS`, sender: "CardXabar", id };
};


test("balans: faqat avtomatik toʻlov, chek yuklash yoʻq; promokod va narxlar qoladi", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await login(page, "tolov-ui");
  await page.goto("/balance");
  await expect(page.getByTestId("auto-choose")).toBeVisible();
  await expect(page.getByTestId("file-input")).toHaveCount(0);
  await expect(page.getByText("Tekshirishga yuborish")).toHaveCount(0);
  await expect(page.getByText(/chat/i)).toHaveCount(0);
  for (const label of ["10 000", "25 000", "50 000", "100 000", "Boshqa summa"]) await expect(page.getByRole("radio", { name: label })).toBeVisible();
  await expect(page.getByTestId("auto-selected")).toContainText("25 000");
  await shot(page, "11-balans", true);

  // Boshqa summa: minimal/maksimal tekshiruv
  await page.getByRole("radio", { name: "Boshqa summa" }).click();
  await page.getByRole("textbox", { name: "Boshqa summa" }).fill("500");
  await expect(page.getByTestId("auto-start")).toBeDisabled();
  await page.getByRole("textbox", { name: "Boshqa summa" }).fill("12345");
  await expect(page.getByTestId("auto-selected")).toContainText("12 345");
  await expect(page.getByTestId("auto-start")).toBeEnabled();

  await page.getByRole("textbox", { name: "Promokod" }).fill("yoqkod");
  await page.getByRole("button", { name: "Qoʻllash" }).click();
  await expect(page.getByText("Bunday promokod yoʻq.")).toBeVisible();
  expect(errors).toEqual([]);
});

test("toʻliq oqim: toʻlash, sanoq, band summa, bekor qilish, muvaffaqiyat, qayta ochilganda tiklanish", async ({ page, browser }) => {
  await login(page, "tolov-a");
  await page.goto("/balance");
  await page.getByTestId("auto-start").click();
  await expect(page.getByTestId("auto-pay")).toBeVisible();
  await expect(page.getByTestId("auto-amount")).toContainText("25 000");
  await expect(page.getByTestId("card-number")).toHaveText("8600 1234 5678 9012");
  await expect(page.getByTestId("card-holder")).toHaveText("AKADEMBOT TEST");
  await expect(page.getByTestId("auto-timer")).toHaveText(/^(19|20):\d\d$/);
  await expect(page.getByTestId("auto-waiting")).toContainText("Pul kutilmoqda");
  await expect(page.getByText("Bir soʻm ham kam yoki koʻp emas. 20 daqiqa ichida.")).toBeVisible();
  await shot(page, "11-balans-tolov", true);

  // Nusxalash belgisi
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByTestId("copy-amount").click();
  await expect(page.getByTestId("copy-amount")).toContainText("Nusxalandi ✓");

  // Sahifa qayta ochilsa ochiq toʻlov tiklanadi
  await page.reload();
  await expect(page.getByTestId("auto-pay")).toBeVisible();
  await expect(page.getByTestId("auto-amount")).toContainText("25 000");

  // Ikkinchi foydalanuvchi shu summani oladi: band, 25 100 taklif qilinadi
  const ctx = await browser.newContext({ baseURL: "http://localhost:3200" });
  const other = await ctx.newPage();
  await login(other, "tolov-b");
  await other.goto("/balance");
  await other.getByTestId("auto-start").click();
  await expect(other.getByTestId("auto-busy")).toContainText("25 000 soʻm hozir boshqa toʻlovda band");
  await expect(other.getByTestId("auto-busy")).toContainText("25 100 soʻm tashlang");
  await shot(other, "11-balans-band", true);
  await other.getByTestId("auto-busy-continue").click();
  await expect(other.getByTestId("auto-amount")).toContainText("25 100");

  // Bekor qilish: tasdiq soʻraladi, bekor qilingach summa boʻshaydi
  await other.getByTestId("auto-cancel").click();
  await expect(other.getByTestId("auto-cancel-confirm")).toContainText("Agar pul allaqachon oʻtkazgan boʻlsangiz, bekor qilmang");
  await other.getByTestId("auto-cancel-yes").click();
  await expect(other.getByTestId("auto-choose")).toBeVisible();
  await ctx.close();

  // Pul tushadi: ✅ muvaffaqiyat va yangi balans
  const res = await page.request.post(HOOK, { headers: AUTH, data: sms("25 000.00", `e2e-${Date.now()}`) });
  expect((await res.json()).outcome).toBe("paid");
  await expect(page.getByTestId("auto-success")).toContainText("Balansingiz 25 000 soʻmga toʻldirildi", { timeout: 15_000 });
  await expect(page.getByTestId("auto-new-balance")).toContainText("25 000");
  await expect(page.getByTestId("balance-real")).toContainText("25 000");
  await shot(page, "11-balans-muvaffaqiyat", true);
  await page.getByRole("button", { name: "Orqaga" }).click();
  await expect(page.getByTestId("auto-choose")).toBeVisible();
});

test("muddat tugasa: 'Vaqt tugadi', yordam matni, qoʻllab-quvvatlash va qayta urinish", async ({ page }) => {
  await login(page, "tolov-exp");
  // Ochiq toʻlov 3 soniyadan keyin tugaydi (soxta javob): sanoq 00:00 ga yetganda ekran almashadi
  const row = { id: "x1", amount: 25000, status: "PENDING", note: null, createdAt: new Date().toISOString(), uniqueAmount: 25000, expiresAt: new Date(Date.now() + 3000).toISOString() };
  await page.route("**/api/topups", (route) => (route.request().method() === "GET" ? route.fulfill({ json: [row] }) : route.continue()));
  await page.route("**/api/topups/x1/cancel", (route) => route.fulfill({ json: { ...row, status: "CANCELLED" } }));
  await page.route("**/api/topups/config", async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, json: { ...(await res.json()), supportUrl: "https://t.me/yordam" } });
  });
  await page.goto("/balance");
  await expect(page.getByTestId("auto-pay")).toBeVisible();
  const box = page.getByTestId("auto-expired");
  await expect(box).toContainText("Vaqt tugadi", { timeout: 10_000 });
  await expect(box).toContainText("Pul oʻtkazgan boʻlsangiz, toʻlov vaqti va summani qoʻllab-quvvatlashga yuboring");
  await expect(box.getByRole("link", { name: "Qoʻllab-quvvatlashga yozish" })).toHaveAttribute("href", "https://t.me/yordam");
  await shot(page, "11-balans-vaqt-tugadi", true);
  await box.getByTestId("auto-retry").click();
  await expect(page.getByTestId("auto-choose")).toBeVisible();
});

test("avtomatik toʻlov oʻchiq: chiroyli xabar, chek taklif qilinmaydi", async ({ page }) => {
  await login(page, "tolov-off");
  await page.route("**/api/topups/config", async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, json: { ...(await res.json()), auto: false, supportUrl: "https://t.me/yordam" } });
  });
  await page.goto("/balance");
  const box = page.getByTestId("auto-unavailable");
  await expect(box).toContainText("Hozir avtomatik toʻlov vaqtincha mavjud emas");
  await expect(box).toContainText("qoʻllab-quvvatlashga yozing");
  await expect(box.getByRole("link", { name: "Qoʻllab-quvvatlashga yozish" })).toHaveAttribute("href", "https://t.me/yordam");
  await expect(page.getByText(/chek/i)).toHaveCount(0);
  await shot(page, "11-balans-ochiq-emas", true);
});

test.describe("telefon va qorongʻi rejim", () => {
  test.use({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });
  test("360-430px: toʻlov ekrani sigʻadi, gorizontal aylantirish yoʻq", async ({ page }) => {
    await login(page, "tolov-mob");
    await page.goto("/balance");
    await expect(page.getByTestId("auto-choose")).toBeVisible();
    await shot(page, "11-balans-mobil-tanlash", false);
    await page.getByTestId("auto-start").click();
    await expect(page.getByTestId("auto-pay")).toBeVisible();
    await page.getByTestId("auto-pay").scrollIntoViewIfNeeded();
    await shot(page, "11-balans-mobil-tolov", false);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByTestId("auto-cancel").click();
    await page.getByTestId("auto-cancel-yes").click();
    await expect(page.getByTestId("auto-choose")).toBeVisible();
  });
});

test.describe("kompyuter, qorongʻi rejim", () => {
  test.use({ viewport: { width: 1280, height: 900 }, colorScheme: "dark" });
  test("toʻlov ekrani", async ({ page }) => {
    await login(page, "tolov-dark");
    await page.goto("/balance");
    await page.getByTestId("auto-start").click();
    await expect(page.getByTestId("auto-pay")).toBeVisible();
    await shot(page, "11-balans-kompyuter-qorongi", true);
    await page.getByTestId("auto-cancel").click();
    await page.getByTestId("auto-cancel-yes").click();
    await expect(page.getByTestId("auto-choose")).toBeVisible();
  });
});

test.describe("telefon, yorugʻ rejim", () => {
  test.use({ viewport: { width: 360, height: 740 }, colorScheme: "light" });
  test("tanlash va toʻlov ekrani", async ({ page }) => {
    await login(page, "tolov-light");
    await page.goto("/balance");
    await expect(page.getByTestId("auto-choose")).toBeVisible();
    await shot(page, "11-balans-360-yorugh-tanlash", false);
    await page.getByTestId("auto-start").click();
    await expect(page.getByTestId("auto-pay")).toBeVisible();
    await page.getByTestId("auto-pay").scrollIntoViewIfNeeded();
    await shot(page, "11-balans-360-yorugh-tolov", true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByTestId("auto-cancel").click();
    await page.getByTestId("auto-cancel-yes").click();
  });
});
