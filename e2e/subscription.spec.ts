import { createHmac } from "node:crypto";
import { createServer, type Server } from "node:http";
import { devices, expect, test, type Browser, type Page } from "@playwright/test";
import { login } from "./helpers";

// Majburiy obuna uchidan uchiga: haqiqiy API, haqiqiy sayt, Telegram Bot API oʻrnida shu yerdagi soxta server
// (playwright.config.ts: TELEGRAM_API_URL).
const BOT_TOKEN = "123456:e2e-token";
const BOT_ID = 123456;
const CHAT = { id: -1003333333333, title: "E2E kanali", username: "e2e_kanal", type: "channel" };
/** foydalanuvchi ID → kanaldagi holati */
const members = new Map<number, string>();
let server: Server;
let channelId = "";

test.describe.configure({ mode: "serial" });

async function asAdmin<T>(browser: Browser, run: (page: Page) => Promise<T>): Promise<T> {
  const context = await browser.newContext({ baseURL: "http://localhost:3200" });
  const page = await context.newPage();
  try {
    await login(page);
    return await run(page);
  } finally {
    await context.close();
  }
}

test.beforeAll(async ({ browser }) => {
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      const method = req.url?.split("/").pop();
      const body = raw.startsWith("{") ? (JSON.parse(raw) as { user_id?: number }) : {};
      let result: unknown = true;
      if (method === "getMe") result = { id: BOT_ID };
      if (method === "getChat") result = CHAT;
      if (method === "getChatMember") result = { status: body.user_id === BOT_ID ? "administrator" : (members.get(body.user_id!) ?? "left") };
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ ok: true, result }));
    });
  });
  await new Promise<void>((resolve) => server.listen(4299, "127.0.0.1", resolve));
  channelId = await asAdmin(browser, (page) =>
    page.evaluate(async () => {
      const res = await fetch("/api/admin/subscription/channels", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ref: "@e2e_kanal" }) });
      if (res.status !== 201) throw new Error(`kanal qoʻshilmadi: ${res.status}`);
      return ((await res.json()) as { id: string }).id;
    }),
  );
});

test.afterAll(async ({ browser }) => {
  // Qolgan e2e testlar obunasiz ishlaydi.
  if (channelId) await asAdmin(browser, (page) => page.evaluate((id) => fetch(`/api/admin/subscription/channels/${id}`, { method: "DELETE" }).then(() => undefined), channelId));
  server?.close();
});

async function openMiniApp(page: Page, id: number, startParam?: string) {
  const params: Record<string, string> = { auth_date: String(Math.floor(Date.now() / 1000)), query_id: "AAH-sub", user: JSON.stringify({ id, first_name: "Obunachi" }) };
  const check = Object.entries(params).map(([k, v]) => `${k}=${v}`).sort().join("\n");
  const secret = createHmac("sha256", "WebAppData").update(BOT_TOKEN).digest();
  const data = new URLSearchParams({ ...params, hash: createHmac("sha256", secret).update(check).digest("hex") }).toString();
  await page.addInitScript(({ initData, startParam }) => {
    const log: string[] = [];
    (window as unknown as { __tg: string[] }).__tg = log;
    const noop = () => {};
    window.Telegram = {
      WebApp: { initData, initDataUnsafe: { start_param: startParam }, ready: noop, expand: noop, close: noop, openLink: noop, openTelegramLink: (url: string) => void log.push(url) },
    };
  }, { initData: data, startParam });
  await page.goto("/");
}

async function flow(page: Page, id: number, name: string) {
  const screen = page.getByTestId("subscription-screen");
  const home = page.getByRole("heading", { level: 1, name: "Nima tayyorlaymiz?" });

  // 1) Obunasiz: ilova oʻrniga blok ekrani, API ham yopiq
  members.delete(id);
  await openMiniApp(page, id);
  await expect(screen).toBeVisible();
  await expect(screen.getByText("E2E kanali")).toBeVisible();
  await expect(home).toHaveCount(0);
  const api = await page.evaluate(async () => {
    const res = await fetch("/api/dashboard", { headers: { authorization: `Bearer ${sessionStorage.getItem("ab.bearer")}` } });
    return { status: res.status, body: (await res.json()) as { code: string } };
  });
  expect(api.status).toBe(403);
  expect(api.body.code).toBe("NOT_SUBSCRIBED");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: `test-results/obuna-blok-${name}.png`, animations: "disabled" });

  // 2) Kanal tugmasi Telegramda ochiladi
  await screen.getByRole("link", { name: /Kanalga oʻtish/ }).click();
  expect(await page.evaluate(() => (window as unknown as { __tg: string[] }).__tg)).toContain("https://t.me/e2e_kanal");

  // 3) Obuna boʻlmasdan "Tekshirish": ekran qoladi
  await screen.getByRole("button", { name: /Tekshirish/ }).click();
  await expect(screen.getByText("Hali obuna boʻlmadingiz")).toBeVisible();
  await expect(home).toHaveCount(0);

  // 4) Obuna boʻlib "Tekshirish": ilova qayta yuklanadi va ochiladi
  members.set(id, "member");
  await screen.getByRole("button", { name: /Tekshirish/ }).click();
  await expect(home).toBeVisible();
  await expect(screen).toHaveCount(0);

  // 5) Kanaldan chiqib ketdi: kesh muddati oʻtgach, sahifa fokusga qaytishi bilan yana blok
  members.set(id, "left");
  await page.waitForTimeout(46_000);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(screen).toBeVisible();
  await expect(home).toHaveCount(0);
}

test.describe("mobil", () => {
  const { defaultBrowserType: _ignored, ...phone } = devices["Pixel 7"];
  test.use({ ...phone });
  test("Mini App: blok ekrani, Tekshirish, chiqib ketganda yana blok", async ({ page }) => {
    await flow(page, 881001, "mobil");
  });
});

test.describe("kompyuter", () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  test("Mini App: blok ekrani, Tekshirish, chiqib ketganda yana blok", async ({ page }) => {
    await flow(page, 881002, "kompyuter");
  });
});

test.describe("startapp=referal obuna bilan", () => {
  test.use({ viewport: { width: 390, height: 800 } });
  test("obunasiz avval blok ekrani, obunadan keyin /referal ochiladi", async ({ page }) => {
    const id = 881003;
    members.delete(id);
    await openMiniApp(page, id, "referal");
    const screen = page.getByTestId("subscription-screen");
    await expect(screen).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Nima tayyorlaymiz?" })).toHaveCount(0);
    members.set(id, "member");
    await screen.getByRole("button", { name: /Tekshirish/ }).click();
    await expect(screen).toHaveCount(0);
    await expect(page).toHaveURL(/\/referal$/);
    await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByTestId("invited")).toBeVisible();
  });
});
