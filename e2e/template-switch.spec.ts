import { expect, test, type Page } from "@playwright/test";
import { confirmTemplate, done, login } from "./helpers";

const answers = { language: "uz", topic: "Quyosh tizimi", refine: "no", subject: "Astronomiya", teacher: "A. Karimov", planMode: "ai", chapters: 4, density: "short", slides: 10 };

const api = <T,>(page: Page, method: string, url: string, body?: unknown) =>
  page.evaluate(
    async ([m, u, b]) => {
      const res = await fetch(u as string, { method: m as string, headers: { "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined });
      return { status: res.status, body: (await res.json().catch(() => null)) as T };
    },
    [method, url, body] as const,
  );

test("shablonni koʻrish, tayyorlanish holati, almashtirish va hududga sigʻmaslik ogohlantirishi", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  // Admin ikkinchi shablonning matn hududini toraytiradi (almashtirilganda ogohlantirish chiqishi uchun)
  await login(page);
  const list = (await api<{ items: { id: string; slug: string }[] }>(page, "GET", "/api/admin/templates")).body;
  const second = list.items.find((t) => t.slug === "ikkinchi-dizayn")!;
  expect((await api(page, "PUT", `/api/admin/templates/${second.id}/design`, { safe: { x: 25, y: 25, w: 45, h: 45 } })).status).toBe(200);

  await login(page, "almashtir");
  const created = await api<{ id: string }>(page, "POST", "/api/jobs", { service: "presentation", answers, requestKey: "e2e-switch-0001" });
  expect(created.status).toBe(201);
  const id = created.body.id;
  await page.goto(`/tasks/${id}`);
  await done(page);
  await expect(page.getByTestId("slide")).toHaveCount(10);
  await expect(page.getByTestId("deck-overflow")).toHaveCount(0);
  // Shablon hali tasdiqlanmagan: tanlash oynasi bor, fayl yoʻq
  await expect(page.getByTestId("template-chooser")).toBeVisible();
  await expect(page.getByRole("link", { name: "Yuklab olish .pptx" })).toHaveCount(0);
  await confirmTemplate(page, /Sinov dizayni/);

  // Tayyorlanayotgan ish: boʻsh belgi emas, shablon titul foni + mavzu + holat (holat javobi almashtirilgan)
  const real = (await api<Record<string, unknown>>(page, "GET", `/api/jobs/${id}`)).body;
  const fake = (status: string, progress: number) => page.route(`**/api/jobs/${id}`, (route) => route.fulfill({ json: { ...real, status, progress, result: null, files: [] } }));
  await page.route(`**/api/jobs/${id}/events`, (route) => route.abort());
  for (const [status, progress, text] of [["queued", 0, "Navbatda"], ["processing", 20, "Matn yozilmoqda"], ["processing", 60, "Slaydlar chizilmoqda"]] as const) {
    await page.unroute(`**/api/jobs/${id}`).catch(() => {});
    await fake(status, progress);
    await page.goto(`/tasks/${id}`);
    await expect(page.getByTestId("pending-cover")).toBeVisible();
    await expect(page.getByTestId("pending-status")).toContainText(text);
    await expect(page.getByTestId("pending-cover").locator('[role="img"]')).toHaveAttribute("aria-label", "Quyosh tizimi");
    await expect(page.getByTestId("pending-cover").locator('[role="img"] svg')).toContainText("Quyosh tizimi");
  }
  await page.unroute(`**/api/jobs/${id}`);
  await page.goto(`/tasks/${id}`);
  await done(page);

  // Shablonni almashtirish: hozirgisi roʻyxatda yoʻq; pul va AI yoʻq
  const before = (await api<{ balance?: unknown }>(page, "GET", "/api/me")).body;
  await page.getByTestId("switch-template").click();
  await expect(page.getByRole("radio", { name: "Sinov dizayni" })).toHaveCount(0);
  await page.getByRole("radio", { name: "Ikkinchi dizayn" }).click();
  await expect(page.getByTestId("template-preview")).toBeVisible();
  await page.getByTestId("template-preview-choose").click();
  await expect(page.getByTestId("switch-template")).toBeVisible();
  await expect.poll(async () => ((await api<{ result: { theme: string }; input: { template: string } }>(page, "GET", `/api/jobs/${id}`)).body.result.theme)).toBe("ikkinchi-dizayn");
  const after = (await api<{ input: { template: string } }>(page, "GET", `/api/jobs/${id}`)).body;
  expect(after.input.template).toBe("ikkinchi-dizayn");
  expect((await api(page, "GET", "/api/me")).body).toEqual(before);

  // Matn hamma faol shablonga sigʻadigan umumiy limit bilan yozilgan: tor hududda ham ogohlantirish yoʻq
  await expect(page.getByTestId("deck-overflow")).toHaveCount(0);
  await expect(page.getByTestId("slide")).toHaveCount(10);

  // Oʻchirilgan shablon: taqdimot ochiladi (neytral dizaynda), fayllar joyida
  await login(page);
  expect((await api(page, "DELETE", `/api/admin/templates/${second.id}`)).status).toBe(200);
  await login(page, "almashtir");
  await page.goto(`/tasks/${id}`);
  await done(page);
  await expect(page.getByTestId("slide")).toHaveCount(10);
  await expect(page.getByRole("link", { name: "Yuklab olish .pptx" })).toBeVisible();
  expect(errors).toEqual([]);
});
