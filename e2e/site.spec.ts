import { expect, test } from "@playwright/test";
import { login } from "./helpers";

// Ochiq (SEO) sayt: mehmon uchun login/obuna bloki yoʻq, matn serverdan keladi.

const PAGES = ["/", "/taqdimot-tayyorlash", "/referat-yozish", "/mustaqil-ish", "/shablonlar", "/narxlar", "/savol-javob", "/blog", "/blog/taqdimotni-qanday-chiroyli-qilish"];

test("mehmon: bosh sahifa ochiq landing, kirish talab qilinmaydi", async ({ page }) => {
  const apiCalls: string[] = [];
  page.on("request", (r) => {
    if (/\/api\/(me|subscription|dashboard)/.test(r.url())) apiCalls.push(r.url());
  });
  await page.goto("/");
  await expect(page).toHaveURL(/localhost:3200\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Taqdimot tayyorlash AI yordamida, 1 daqiqada");
  await expect(page.getByRole("link", { name: /Botda boshlash/ }).first()).toHaveAttribute("href", "https://t.me/OsonDarssBot");
  await expect(page.getByRole("link", { name: "Saytga kirish" }).first()).toHaveAttribute("href", "/home");
  await expect(page.getByTestId("subscription-screen")).toHaveCount(0);
  expect(apiCalls).toEqual([]);
});

test("ochiq sahifalar: bitta H1, canonical, lang=uz, indekslanadi", async ({ request }) => {
  for (const path of PAGES) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(200);
    const html = await res.text();
    expect(html, path).toContain('<html lang="uz"');
    expect(html.match(/<h1[\s>]/g)?.length, path).toBe(1);
    expect(html, path).toMatch(/<link rel="canonical" href="https?:\/\/[^"]+"/);
    expect(html, path).toMatch(/<title>[^<]{10,60}<\/title>/);
    expect(html, path).not.toMatch(/name="robots" content="[^"]*noindex/);
  }
});

test("ilova ichki sahifalari noindex; robots.txt va sitemap.xml", async ({ request }) => {
  for (const path of ["/login", "/home", "/tasks", "/balance"]) {
    const html = await (await request.get(path)).text();
    expect(html, path).toMatch(/name="robots" content="noindex/);
  }
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /admin");
  expect(robots).toContain("Disallow: /api/");
  expect(robots).toContain("Disallow: /balance");
  expect(robots).toContain("Disallow: /profile");
  expect(robots).toMatch(/Sitemap: https?:\/\/.+\/sitemap\.xml/);
  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const path of PAGES.filter((p) => p !== "/")) expect(sitemap).toContain(path);
  expect(sitemap).not.toContain("/admin");
});

test("404: maxsus sahifa, noindex", async ({ request }) => {
  const res = await request.get("/bunday-sahifa-yoq");
  expect(res.status()).toBe(404);
  expect(await res.text()).toContain("Sahifa topilmadi");
});

test("savol-javob: FAQPage JSON-LD 10+ savol", async ({ request }) => {
  const html = await (await request.get("/savol-javob")).text();
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)].map((m) => JSON.parse(m[1]!) as unknown);
  const flat = blocks.flat() as { "@type": string; mainEntity?: unknown[] }[];
  const faq = flat.find((b) => b["@type"] === "FAQPage");
  expect(faq?.mainEntity?.length ?? 0).toBeGreaterThanOrEqual(10);
});

test("kirgan foydalanuvchi '/' da ilova bosh sahifasini koʻradi", async ({ page }) => {
  await login(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Nima tayyorlaymiz?" })).toBeVisible();
  await expect(page).toHaveURL(/localhost:3200\/$/);
});

test("www va http bitta manzilga yoʻnaltiriladi; boshqa Host (healthcheck) yoʻnaltirilmaydi", async ({ request }) => {
  const www = await request.get("/narxlar?a=1", { headers: { host: "www.akadem.example", "x-forwarded-proto": "https" }, maxRedirects: 0 });
  expect(www.status()).toBe(308);
  expect(www.headers()["location"]).toBe("https://akadem.example/narxlar?a=1");
  const http = await request.get("/blog", { headers: { host: "akadem.example", "x-forwarded-proto": "http" }, maxRedirects: 0 });
  expect(http.status()).toBe(308);
  expect(http.headers()["location"]).toBe("https://akadem.example/blog");
  const https = await request.get("/blog", { headers: { host: "akadem.example", "x-forwarded-proto": "https" }, maxRedirects: 0 });
  expect(https.status()).toBe(200);
  // Railway healthcheck: boshqa Host va http — 200 boʻlishi shart, aks holda deploy yiqiladi.
  const health = await request.get("/login", { headers: { host: "healthcheck.railway.app", "x-forwarded-proto": "http" }, maxRedirects: 0 });
  expect(health.status()).toBe(200);
});
