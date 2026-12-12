import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { done, login } from "./helpers";

const answers = { language: "uz", topic: "Quyosh tizimi", refine: "no", subject: "Astronomiya", teacher: "A. Karimov", planMode: "ai", chapters: 4, slides: 10 };

const call = <T,>(page: Page, method: string, url: string, body?: unknown) =>
  page.evaluate(
    async ([m, u, b]) => {
      const res = await fetch(u as string, { method: m as string, headers: { "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined });
      return { status: res.status, body: (await res.json().catch(() => null)) as T };
    },
    [method, url, body] as const,
  );

type El = { id: string | null; x: number; y: number; w: number; h: number; rot: number; color: string | null };
const layoutOf = (file: string, slide: number, mode: string): El[] => JSON.parse(execFileSync("node", ["e2e/tools/expected-layout.mjs", file, String(slide), mode], { encoding: "utf8" }));

test("admin: har bir element qizil ramkada tahrirlanadi, shablonga saqlanadi, taqdimot va .pptx da chiqadi", async ({ page }) => {
  test.setTimeout(420_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1500, height: 1000 });
  const result: Record<string, string> = {};
  const mark = async (n: string, fn: () => Promise<void>) => {
    const t0 = Date.now();
    try {
      await fn();
      result[n] = `o'tdi (${Math.round((Date.now() - t0) / 1000)}s)`;
    } catch (e) {
      result[n] = `O'TMADI: ${String(e).replace(new RegExp(String.fromCharCode(27) + "\\[[0-9;]*m", "g"), "").split("\n").slice(0, 7).join(" | ")}`;
    }
  };

  // Tayyorgarlik: foydalanuvchi taqdimoti (kamida bitta kontent slaydi turi ma'lum bo'lsin)
  await login(page, "elementchi");
  const created = await call<{ id: string }>(page, "POST", "/api/jobs", { service: "presentation", answers, requestKey: "e2e-adminel-0001" });
  expect(created.status).toBe(201);
  await page.goto(`/tasks/${created.body.id}`);
  await done(page);
  const probe = (await call<{ result: { slides: { kind: string }[] } }>(page, "GET", `/api/jobs/${created.body.id}`)).body.result;
  const kind = probe.slides[1]!.kind;

  await login(page);
  const list = (await call<{ items: { id: string; slug: string; name: string }[] }>(page, "GET", "/api/admin/templates")).body.items;
  const tpl = list.find((t) => /Sinov/.test(t.name))!;
  const open = async () => {
    await page.goto(`/admin/templates/${tpl.id}`);
    await page.getByTestId("mode-elements").click();
    await page.getByTestId("preview-kind").selectOption(kind);
    await expect(page.getByTestId("element-editor")).toBeVisible();
  };
  await open();
  const ed = page.getByTestId("element-editor");
  const eid = (id: string) => ed.locator(`[data-eid="${id}"]`);
  const center = async (id: string) => {
    const b = (await eid(id).boundingBox())!;
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const free = await ed.locator("[data-eid]").evaluateAll((els) =>
    els
      .filter((e) => {
        const r = e.getBoundingClientRect();
        const top = document.elementsFromPoint(r.x + r.width / 2, r.y + r.height / 2).find((n) => n.hasAttribute("data-eid"));
        return top === e;
      })
      .map((e) => ({ id: e.getAttribute("data-eid")!, kind: e.getAttribute("data-kind")! })),
  );
  console.log("kind", kind, "free", JSON.stringify(free));
  const texts = free.filter((e) => e.kind === "text");
  const A = texts[0]!.id;
  const B = texts[1]!.id;
  const C = texts[2]!.id;
  const cb = (await ed.getByTestId("canvas").boundingBox())!;

  await mark("1 hamma element qizil kontur", async () => {
    const styles = await ed.locator("[data-eid]").evaluateAll((els) => els.map((e) => getComputedStyle(e).outlineStyle));
    expect(styles.length).toBeGreaterThanOrEqual(5);
    expect(styles.every((s) => s === "dotted" || s === "dashed")).toBe(true);
  });
  await mark("2 tanlash, sudrash, oʻlcham, aylantirish", async () => {
    const a = await center(A);
    await page.mouse.click(a.x, a.y);
    await expect(eid(A)).toHaveAttribute("data-selected", "1");
    await expect(eid(A).locator("[data-handle]")).toHaveCount(9);
    await expect(ed.getByTestId("size-label")).toBeVisible();
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(a.x + 30, a.y + 20, { steps: 6 });
    await page.mouse.up();
    const a1 = await center(A);
    expect(Math.abs(a1.x - a.x - 30)).toBeLessThan(cb.width * 0.012 + 2);
    const b0 = (await eid(A).boundingBox())!;
    const h = (await eid(A).locator("[data-handle='se']").boundingBox())!;
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
    await page.mouse.down();
    await page.mouse.move(h.x + 30, h.y + 20, { steps: 6 });
    await page.mouse.up();
    expect((await eid(A).boundingBox())!.width).toBeGreaterThan(b0.width + 10);
    const c = await center(A);
    const r = (await eid(A).locator("[data-handle='rotate']").boundingBox())!;
    await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
    await page.mouse.down();
    await page.mouse.move(c.x + 100, c.y, { steps: 8 });
    await page.mouse.up();
    const tf = await eid(A).evaluate((e) => (e as HTMLElement).style.transform);
    expect(Math.abs(Number(/rotate\((-?[\d.]+)deg\)/.exec(tf)?.[1]) - 90)).toBeLessThan(8);
  });
  await mark("3 rang faqat tanlanganga", async () => {
    const setColor = async (id: string, hex: string) => {
      const t = await center(id);
      await page.mouse.click(t.x, t.y);
      await ed.locator("[data-ribbon] input[type=color]").first().fill(hex);
    };
    await setColor(A, "#ff0000");
    await setColor(B, "#0000ff");
    await page.mouse.click(cb.x - 10, cb.y + 5);
  });
  await mark("4 Ctrl+ko'p tanlash va birga surish", async () => {
    const a = await center(B);
    await page.mouse.click(a.x, a.y);
    const c = await center(C);
    await page.keyboard.down("Control");
    await page.mouse.click(c.x, c.y);
    await page.keyboard.up("Control");
    const sel = await ed.locator("[data-selected='1']").count();
    expect(sel).toBe(2);
    const b1 = await center(B);
    const c1 = await center(C);
    await page.mouse.move(b1.x, b1.y);
    await page.mouse.down();
    await page.mouse.move(b1.x + 20, b1.y + 12, { steps: 6 });
    await page.mouse.up();
    const b2 = await center(B);
    const c2 = await center(C);
    expect(Math.abs(b2.x - b1.x - (c2.x - c1.x))).toBeLessThan(1.5);
    expect(Math.abs(b2.x - b1.x)).toBeGreaterThan(5);
    await page.mouse.click(cb.x - 10, cb.y + 5);
  });
  await mark("5 saqlash + qayta yuklash", async () => {
    await page.getByTestId("safe-save").click();
    await expect(page.getByTestId("design-saved")).toBeVisible({ timeout: 15_000 });
    const saved = (await call<{ design: { elements?: Record<string, Record<string, { color?: string; rot?: number; dx?: number }>> } }>(page, "GET", `/api/admin/templates/${tpl.id}`)).body.design.elements?.[kind] ?? {};
    expect(saved[A]?.color).toBe("FF0000");
    expect(saved[B]?.color).toBe("0000FF");
    expect(saved[C]?.color).toBeUndefined();
    expect(Math.abs((saved[A]?.rot ?? 0) - 90)).toBeLessThan(8);
    expect(saved[C]?.dx).toBeDefined(); // C B bilan birga surilgan
    const cbNow = (await ed.getByTestId("canvas").boundingBox())!;
    const before = await center(A);
    const rel = { x: before.x - cbNow.x, y: before.y - cbNow.y };
    await open();
    const cb2 = (await ed.getByTestId("canvas").boundingBox())!;
    const after = await center(A);
    expect(Math.abs(after.x - cb2.x - rel.x)).toBeLessThan(2);
    expect(Math.abs(after.y - cb2.y - rel.y)).toBeLessThan(2);
  });

  // 6. shu shablon bilan yangi taqdimot: sozlangan joy/rang; foydalanuvchi override i ustun
  const dir = path.resolve("test-results/admin-elements");
  mkdirSync(dir, { recursive: true });
  let jobId = "";
  let slideNo = 1;
  await mark("6 yangi taqdimotda shablon sozlamasi + foydalanuvchi ustun", async () => {
    await login(page, "elementchi2");
    const c2 = await call<{ id: string }>(page, "POST", "/api/jobs", { service: "presentation", answers, requestKey: "e2e-adminel-0002" });
    jobId = c2.body.id;
    await page.goto(`/tasks/${jobId}`);
    await done(page);
    expect((await call(page, "POST", `/api/jobs/${jobId}/confirm`, { template: tpl.slug })).status).toBe(200);
    let job = (await call<{ result: { slides: { kind: string }[]; overrides?: unknown } }>(page, "GET", `/api/jobs/${jobId}`)).body;
    slideNo = job.result.slides.findIndex((s) => s.kind === kind);
    expect(slideNo).toBeGreaterThanOrEqual(0);
    writeFileSync(path.join(dir, "deck.json"), JSON.stringify(job.result));
    const withTpl = layoutOf(path.join(dir, "deck.json"), slideNo, "full");
    const noTpl = layoutOf(path.join(dir, "deck.json"), slideNo, "notemplate");
    const a1 = withTpl.find((e) => e.id === A)!;
    const a0 = noTpl.find((e) => e.id === A)!;
    expect(a1.rot).toBeGreaterThan(80);
    expect(a1.color).toBe("FF0000");
    expect(Math.abs(a1.x - a0.x)).toBeGreaterThan(0.1);
    // Foydalanuvchi override i: boshqa rang va qoʻshimcha surish
    expect((await call(page, "PATCH", `/api/jobs/${jobId}/overrides`, { overrides: { [String(slideNo)]: { [A]: { color: "00AA00", dx: 3 } } } })).status).toBe(200);
    job = (await call(page, "GET", `/api/jobs/${jobId}`)).body as typeof job;
    writeFileSync(path.join(dir, "deck.json"), JSON.stringify(job.result));
    const full = layoutOf(path.join(dir, "deck.json"), slideNo, "full").find((e) => e.id === A)!;
    expect(full.color).toBe("00AA00");
    expect(full.rot).toBeGreaterThan(80); // shablon aylantirishi saqlanadi
    expect(Math.abs(full.x - (a1.x + (3 / 100) * 13.333))).toBeLessThan(0.02);
  });

  // 7. .pptx: joy/rang/aylanish
  await mark("7 pptx shablon + foydalanuvchi override ga mos", async () => {
    const job = (await call<{ files: { id: string; kind: string }[] }>(page, "GET", `/api/jobs/${jobId}`)).body;
    const res = await page.request.get(`/api/files/${job.files.find((f) => f.kind === "PPTX")!.id}`);
    expect(res.ok()).toBeTruthy();
    writeFileSync(path.join(dir, "deck.pptx"), await res.body());
    writeFileSync(path.join(dir, "expected.json"), execFileSync("node", ["e2e/tools/expected-layout.mjs", path.join(dir, "deck.json"), String(slideNo), "full"], { encoding: "utf8" }));
    const report = execFileSync("python", ["e2e/tools/check_pptx.py", path.join(dir, "deck.pptx"), path.join(dir, "expected.json"), String(slideNo)], { encoding: "utf8" });
    console.log(report);
    expect(report).toContain("PPTX OK");
    expect(report).toMatch(/aylantirilgan mos [1-9]/);
  });

  await login(page);
  await open();
  await page.screenshot({ path: path.join(dir, "overview.png") });
  console.log("NATIJA " + JSON.stringify(result, null, 1));
  expect(Object.values(result).filter((v) => v.startsWith("O'TMADI"))).toEqual([]);
  expect(errors).toEqual([]);
});
