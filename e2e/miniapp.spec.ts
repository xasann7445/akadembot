import { createHmac } from "node:crypto";
import { devices, expect, test, type Page } from "@playwright/test";

// playwright.config.ts dagi soxta bot tokeni bilan haqiqiy Telegram usulida imzolanadi.
const BOT_TOKEN = "123456:e2e-token";

function initData(id: number, name: string, overrides: { authDate?: number; hash?: string } = {}) {
  const params: Record<string, string> = {
    auth_date: String(overrides.authDate ?? Math.floor(Date.now() / 1000)),
    query_id: "AAH-e2e",
    user: JSON.stringify({ id, first_name: name }),
  };
  const check = Object.entries(params).map(([k, v]) => `${k}=${v}`).sort().join("\n");
  const secret = createHmac("sha256", "WebAppData").update(BOT_TOKEN).digest();
  const hash = overrides.hash ?? createHmac("sha256", secret).update(check).digest("hex");
  return new URLSearchParams({ ...params, hash }).toString();
}

const { defaultBrowserType: _ignored, ...phone } = devices["Pixel 7"];
test.use({ ...phone });

/** Telegram.WebApp ning yetarli nusxasi: chaqiruvlar window.__tg ga yoziladi. */
async function mockTelegram(page: Page, data: string) {
  await page.addInitScript((initData) => {
    const log: string[] = [];
    const record = (name: string) => (...args: unknown[]) => void log.push(`${name}:${args.map(String).join(",")}`);
    let backClick: (() => void) | null = null;
    (window as unknown as { __tg: unknown }).__tg = { log, back: () => backClick?.() };
    window.Telegram = {
      WebApp: {
        initData,
        ready: record("ready"),
        expand: record("expand"),
        close: record("close"),
        disableVerticalSwipes: record("disableVerticalSwipes"),
        setHeaderColor: record("setHeaderColor"),
        setBackgroundColor: record("setBackgroundColor"),
        setBottomBarColor: record("setBottomBarColor"),
        openLink: record("openLink"),
        openTelegramLink: record("openTelegramLink"),
        onEvent: () => {},
        offEvent: () => {},
        safeAreaInset: { top: 0, bottom: 20, left: 0, right: 0 },
        contentSafeAreaInset: { top: 0, bottom: 10, left: 0, right: 0 },
        BackButton: { show: record("back.show"), hide: record("back.hide"), onClick: (cb: () => void) => (backClick = cb), offClick: () => (backClick = null) },
        HapticFeedback: { impactOccurred: record("haptic.impact"), notificationOccurred: record("haptic.notify") },
      },
    };
  }, data);
}

const calls = (page: Page) => page.evaluate(() => (window as unknown as { __tg: { log: string[] } }).__tg.log);

test("Mini App: initData bilan avtomatik kirish, cookie siz Bearer bilan ishlaydi", async ({ page, context }) => {
  await mockTelegram(page, initData(880001, "Mini"));
  await page.goto("/");
  // Login sahifasi yoʻq: toʻgʻridan-toʻgʻri bosh sahifa
  await expect(page.getByRole("heading", { level: 1, name: "Xizmatlar" })).toBeVisible();
  await expect(page).not.toHaveURL(/login/);

  // Telegram sozlamalari
  const log = await calls(page);
  expect(log).toContain("ready:");
  expect(log).toContain("expand:");
  expect(log).toContain("disableVerticalSwipes:");
  expect(log.some((l) => l.startsWith("setHeaderColor:#"))).toBe(true);
  expect(log.some((l) => l.startsWith("setBackgroundColor:#"))).toBe(true);
  expect(log).toContain("back.hide:");

  // Cookie ni oʻchiramiz: sessiya faqat Bearer token bilan davom etishi kerak
  await context.clearCookies();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Xizmatlar" })).toBeVisible();
  const me = await page.evaluate(async () => {
    const token = sessionStorage.getItem("ab.bearer");
    const res = await fetch("/api/me", { headers: { authorization: `Bearer ${token}` } });
    return { status: res.status, body: await res.json() };
  });
  expect(me.status).toBe(200);
  expect(me.body.name).toBe("Mini");
  // Cookie ham, Bearer ham yoʻq soʻrov rad etiladi
  expect(await page.evaluate(async () => (await fetch("/api/me", { credentials: "omit" })).status)).toBe(401);
});

test("Mini App: BackButton ichki sahifada koʻrinadi va router bilan ishlaydi", async ({ page }) => {
  await mockTelegram(page, initData(880002, "Orqaga"));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Xizmatlar" })).toBeVisible();
  await page.goto("/balance");
  await expect(page.getByRole("heading", { name: "Balans", exact: true })).toBeVisible();
  await expect.poll(() => calls(page)).toContain("back.show:");
  await page.evaluate(() => (window as unknown as { __tg: { back: () => void } }).__tg.back());
  await expect(page).toHaveURL(/\/$/);
});

test("Mini App: login sahifasi, Chiqish, Google va 'Tez orada' koʻrinmaydi", async ({ page }) => {
  await mockTelegram(page, initData(880003, "Toza"));
  await page.goto("/login");
  await expect(page).not.toHaveURL(/login/);
  await expect(page.getByRole("heading", { level: 1, name: "Xizmatlar" })).toBeVisible();
  await expect(page.getByText("Tez orada", { exact: true })).toHaveCount(0);

  await page.goto("/tests");
  await expect(page.getByRole("heading", { name: "Testlar" })).toBeVisible();
  await expect(page.getByText("Tez orada", { exact: true })).toHaveCount(0);

  await page.goto("/profile");
  await expect(page.getByText("Telegram").first()).toBeVisible();
  await expect(page.getByRole("button", { name: /Chiqish/ })).toHaveCount(0);
  await expect(page.getByText("Google")).toHaveCount(0);
  // Yon menyu ("Yana") da ham chiqish yoʻq
  await page.getByRole("button", { name: "Yana" }).click();
  await expect(page.getByRole("button", { name: /Chiqish/ })).toHaveCount(0);
});

test("Mini App: chek sahifasida asosiy tugma 'Chekni chatga yuborish', galereya ikkinchi", async ({ page }) => {
  await mockTelegram(page, initData(880004, "Chek"));
  await page.goto("/balance");
  const send = page.getByTestId("bot-send");
  await expect(send).toHaveText(/Chekni chatga yuborish/);
  // Dropzone ham qoladi (ikkinchi variant), capture bilan faqat "Rasmga olish"
  await expect(page.getByTestId("file-input")).toBeAttached();
  expect(await page.getByTestId("file-input").getAttribute("capture")).toBeNull();
  // Tugma yuborilganda soʻrov chat=true bilan ketadi (soxta bot tokeni: Telegram rad etadi, xato koʻrsatiladi)
  const request = page.waitForRequest((r) => r.url().endsWith("/api/topups/intent"));
  await send.click();
  const body = (await request).postDataJSON();
  expect(body).toMatchObject({ amount: 25000, chat: true });
  expect((await request).headers().authorization).toMatch(/^Bearer /);
});

test("Mini App: tashqi havola Telegram orqali ochiladi", async ({ page }) => {
  await mockTelegram(page, initData(880005, "Havola"));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Xizmatlar" })).toBeVisible();
  await page.evaluate(() => {
    for (const href of ["https://example.com/maqola", "https://t.me/OsonDarssBot"]) {
      const a = document.createElement("a");
      a.href = href;
      a.textContent = href;
      a.id = href.includes("t.me") ? "tme" : "ext";
      document.body.append(a);
    }
  });
  await page.locator("#ext").dispatchEvent("click");
  await page.locator("#tme").dispatchEvent("click");
  const log = await calls(page);
  expect(log).toContain("openLink:https://example.com/maqola");
  expect(log).toContain("openTelegramLink:https://t.me/OsonDarssBot");
});

test("Mini App: tayyor ishda 'Telegramga yuborish' asosiy tugma, yuklab olish yoʻq", async ({ page }) => {
  await mockTelegram(page, initData(880006, "Ish"));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Xizmatlar" })).toBeVisible();
  const id = await page.evaluate(async () => {
    const res = await fetch("/api/jobs", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${sessionStorage.getItem("ab.bearer")}` },
      body: JSON.stringify({
        service: "essay",
        answers: { type: "school", language: "uz", topic: "Kitob oʻqishning foydasi", words: 300, level: "medium" },
        requestKey: "miniapp-e2e-1",
      }),
    });
    return (await res.json()).id as string;
  });
  await page.goto(`/tasks/${id}`);
  // SSE emas, polling bilan tugaydi
  const sendButton = page.getByTestId("telegram-send");
  await expect(sendButton).toHaveText(/Telegramga yuborish/, { timeout: 60_000 });
  await expect(page.getByRole("link", { name: /Yuklab olish/ })).toHaveCount(0);
});

test("Mini App: imzo notoʻgʻri boʻlsa xato ekrani, kirish berilmaydi", async ({ page }) => {
  await mockTelegram(page, initData(880007, "Soxta", { hash: "0".repeat(64) }));
  await page.goto("/");
  await expect(page.getByText("Telegram orqali kirib boʻlmadi")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Xizmatlar" })).toHaveCount(0);
});

test("Mini App: eskirgan initData rad etiladi", async ({ page }) => {
  await mockTelegram(page, initData(880008, "Eski", { authDate: Math.floor(Date.now() / 1000) - 26 * 3600 }));
  await page.goto("/");
  await expect(page.getByText("Telegram orqali kirib boʻlmadi")).toBeVisible();
});

const channels = [
  { id: "c1", title: "Birinchi kanal", url: "https://t.me/birinchi" },
  { id: "c2", title: "Yopiq kanal", url: "https://t.me/+PRIVATE" },
];

test("Majburiy obuna: Mini App ga kirgan zahoti oyna chiqadi, Tekshirish bilan yopiladi", async ({ page }) => {
  let checks = 0;
  await page.route("**/api/subscription", (route) => route.fulfill({ json: { required: true, needsTelegram: false, channels } }));
  await page.route("**/api/subscription/check", (route) => {
    checks += 1;
    // Birinchi marta hali obuna boʻlinmagan, ikkinchisida boʻlingan
    return route.fulfill({ json: checks === 1 ? { required: true, needsTelegram: false, channels: [channels[1]] } : { required: false, needsTelegram: false, channels: [] } });
  });
  await mockTelegram(page, initData(880010, "Obuna"));
  await page.goto("/");
  const modal = page.getByTestId("subscription-modal");
  await expect(modal).toBeVisible();
  await expect(modal.getByText("Birinchi kanal")).toBeVisible();
  await expect(modal.getByRole("link", { name: "Obuna boʻlish" })).toHaveCount(2);
  // Obuna tugmasi Telegram orqali ochiladi
  await modal.getByRole("link", { name: "Obuna boʻlish" }).first().dispatchEvent("click");
  expect(await calls(page)).toContain("openTelegramLink:https://t.me/birinchi");
  await modal.getByRole("button", { name: /Tekshirish/ }).click();
  await expect(modal.getByText("Hali hamma kanalga obuna boʻlmagansiz.")).toBeVisible();
  await expect(modal.getByText("Birinchi kanal")).toHaveCount(0);
  await modal.getByRole("button", { name: /Tekshirish/ }).click();
  await expect(modal).toHaveCount(0);
});

test("Majburiy obuna: API 403 qaytarsa oyna chiqadi (oddiy brauzer ham)", async ({ page }) => {
  await page.goto("/login");
  await page.evaluate(() => fetch("/api/auth/dev", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ as: "obunasiz" }) }));
  await page.route("**/api/topups/intent", (route) => route.fulfill({ status: 403, json: { error: "subscription_required", code: "SUBSCRIPTION_REQUIRED", channels } }));
  await page.goto("/balance");
  await page.getByTestId("bot-send").click();
  await expect(page.getByTestId("subscription-modal").getByText("Yopiq kanal")).toBeVisible();
});

test("Majburiy obuna: Telegram ulanmagan foydalanuvchiga 'Telegramni ulash' tugmasi", async ({ page }) => {
  await mockTelegram(page, initData(880011, "Ulanmagan"));
  await page.route("**/api/subscription", (route) => route.fulfill({ json: { required: true, needsTelegram: true, channels } }));
  await page.goto("/");
  const modal = page.getByTestId("subscription-modal");
  await expect(modal.getByRole("link", { name: "Telegramni ulash" })).toBeVisible();
  await expect(modal.getByRole("link", { name: "Obuna boʻlish" })).toHaveCount(0);
});

test("oddiy brauzerda obuna oynasi oldindan chiqmaydi", async ({ page }) => {
  let asked = false;
  await page.route("**/api/subscription", (route) => {
    asked = true;
    return route.fulfill({ json: { required: true, needsTelegram: false, channels } });
  });
  await page.goto("/login");
  await page.evaluate(() => fetch("/api/auth/dev", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ as: "oddiy" }) }));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Xizmatlar" })).toBeVisible();
  await expect(page.getByTestId("subscription-modal")).toHaveCount(0);
  expect(asked).toBe(false);
});

test.describe("oddiy brauzer", () => {
  test("Telegram obyekti boʻlmasa sayt avvalgidek: login sahifasi, Mini App belgilari yoʻq", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("button", { name: /Telegram/ }).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.dataset.miniApp)).toBeUndefined();
  });
});
