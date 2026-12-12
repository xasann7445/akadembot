import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { confirmTemplate, done, login } from "./helpers";

const answers = { language: "uz", topic: "Quyosh tizimi", refine: "no", subject: "Astronomiya", teacher: "A. Karimov", planMode: "ai", chapters: 4, density: "short", slides: 10 };

const call = <T,>(page: Page, method: string, url: string, body?: unknown) =>
  page.evaluate(
    async ([m, u, b]) => {
      const res = await fetch(u as string, { method: m as string, headers: { "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined });
      return { status: res.status, body: (await res.json().catch(() => null)) as T };
    },
    [method, url, body] as const,
  );

type Job = { result: { overrides?: Record<string, Record<string, Record<string, unknown>>> }; files: { kind: string; id: string }[] };
const eid = (page: Page, id: string) => page.locator(`[data-eid="${id}"]`);
const center = async (page: Page, id: string) => {
  const b = (await eid(page, id).boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height };
};
const selectedCount = (page: Page) => page.locator("[data-selected='1']").count();

test("tahrirlagich: PowerPoint kabi harakatlar, saqlash va .pptx", async ({ page }) => {
  test.setTimeout(420_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1500, height: 900 });
  await login(page, "tahrirchi");
  const created = await call<{ id: string }>(page, "POST", "/api/jobs", { service: "presentation", answers, requestKey: "e2e-editor-0001" });
  expect(created.status).toBe(201);
  const id = created.body.id;
  await page.goto(`/tasks/${id}`);
  await done(page);
  await confirmTemplate(page, /Sinov dizayni/);

  await page.getByTestId("open-editor").click();
  await expect(page.getByTestId("pro-editor")).toBeVisible();
  // Elementlari koʻp kontent slaydini topamiz
  const thumbs = page.getByTestId("thumb");
  let slide = 1;
  for (let i = 1; i < 6; i++) {
    await thumbs.nth(i).click();
    if ((await page.locator("[data-eid]").count()) >= 6) {
      slide = i;
      break;
    }
  }
  const ids = await page.locator("[data-eid]").evaluateAll((els) => els.map((e) => ({ id: e.getAttribute("data-eid")!, kind: e.getAttribute("data-kind")! })));
  console.log("slide", slide, JSON.stringify(ids));
  // Markazi boshqa element bilan yopilmagan (bosilganda aynan oʻzi tanlanadigan) elementlar
  const free = await page.locator("[data-eid]").evaluateAll((els) =>
    els
      .filter((e) => {
        const r = e.getBoundingClientRect();
        const top = document.elementsFromPoint(r.x + r.width / 2, r.y + r.height / 2).find((n) => n.hasAttribute("data-eid"));
        return top === e;
      })
      .map((e) => ({ id: e.getAttribute("data-eid")!, kind: e.getAttribute("data-kind")! })),
  );
  console.log("free", JSON.stringify(free));
  const texts = free.filter((e) => e.kind === "text");
  const others = free.filter((e) => e.kind !== "text");
  const A = texts[0]!.id;
  const B = texts[1]!.id;
  void others;
  const C = texts[2]!.id;
  const canvas = page.getByTestId("canvas");
  const cb = (await canvas.boundingBox())!;
  const result: Record<string, string> = {};
  let R = "";
  const mark = async (n: string, fn: () => Promise<void>) => {
    const t0 = Date.now();
    try {
      await fn();
      result[n] = `o'tdi (${Math.round((Date.now() - t0) / 1000)}s)`;
    } catch (e) {
      result[n] = `O'TMADI: ${String(e).replace(new RegExp(String.fromCharCode(27) + "\\[[0-9;]*m", "g"), "").split("\n").slice(0, 7).join(" | ")}`;
    }
  };

  // 1. bir marta bosish: tanlanadi, 8 tutqich + aylantirish
  await mark("1 tanlash+tutqichlar", async () => {
    const t = await center(page, C);
    await page.mouse.click(t.x, t.y);
    await expect(eid(page, C)).toHaveAttribute("data-selected", "1");
    await expect(eid(page, C).locator("[data-handle]")).toHaveCount(9);
    await expect(eid(page, C).locator("[data-handle='rotate']")).toHaveCount(1);
  });

  // 2. oʻrtasidan sudrash: sichqoncha ostida qoladi; chegaradan chiqmaydi
  await mark("2 sudrash", async () => {
    const before = await center(page, C);
    await page.mouse.move(before.x, before.y);
    await page.mouse.down();
    await page.mouse.move(before.x + 30, before.y + 20, { steps: 6 });
    await page.mouse.move(before.x + 60, before.y + 40, { steps: 6 });
    await page.mouse.up();
    const after = await center(page, C);
    expect(Math.abs(after.x - before.x - 60)).toBeLessThan(cb.width * 0.012 + 2);
    expect(Math.abs(after.y - before.y - 40)).toBeLessThan(cb.height * 0.012 + 2);
    await page.mouse.move(after.x, after.y);
    await page.mouse.down();
    await page.mouse.move(cb.x - 400, cb.y - 400, { steps: 8 });
    await page.mouse.up();
    const box = (await eid(page, C).boundingBox())!;
    expect(box.x).toBeGreaterThan(cb.x - 3);
    expect(box.y).toBeGreaterThan(cb.y - 3);
  });

  // 3. oʻlcham va aylantirish
  await mark("3 oʻlcham+aylantirish", async () => {
    const b0 = (await eid(page, C).boundingBox())!;
    const h = (await eid(page, C).locator("[data-handle='se']").boundingBox())!;
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
    await page.mouse.down();
    await page.mouse.move(h.x + 40, h.y + 30, { steps: 6 });
    await page.mouse.up();
    const b1 = (await eid(page, C).boundingBox())!;
    expect(b1.width).toBeGreaterThan(b0.width + 20);
    expect(b1.x).toBeCloseTo(b0.x, 0);
    const c = await center(page, C);
    const r = (await eid(page, C).locator("[data-handle='rotate']").boundingBox())!;
    await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
    await page.mouse.down();
    await page.mouse.move(c.x + 120, c.y, { steps: 8 });
    await page.mouse.up();
    const tf = await eid(page, C).evaluate((e) => (e as HTMLElement).style.transform);
    const deg = Number(/rotate\((-?[\d.]+)deg\)/.exec(tf)?.[1]);
    expect(Math.abs(deg - 90)).toBeLessThan(8);
  });

  // 5. rang faqat tanlanganga (3 element)
  await mark("5 rang faqat tanlanganga", async () => {
    const setColor = async (idv: string, hex: string) => {
      const t = await center(page, idv);
      await page.mouse.click(t.x, t.y);
      await page.locator("[data-ribbon] input[type=color]").first().fill(hex);
    };
    await setColor(A, "#ff0000");
    await setColor(B, "#0000ff");
    await page.mouse.click(cb.x - 10, cb.y + 5);
    await expect(page.getByTestId("save-status")).toHaveText("Saqlandi", { timeout: 15_000 });
    const ov = ((await call<Job>(page, "GET", `/api/jobs/${id}`)).body.result.overrides ?? {})[String(slide)] ?? {};
    expect(ov[A]?.color).toBe("FF0000");
    expect(ov[B]?.color).toBe("0000FF");
    expect(ov[C]?.color).toBeUndefined();
    expect(ov[C]?.fill).toBeUndefined();
  });

  // 4. marquee, Ctrl+bosish, birga surish
  await mark("4 marquee/Ctrl/birga surish", async () => {
    await page.mouse.click(cb.x - 10, cb.y + 5);
    const vp = (await page.getByTestId("viewport").boundingBox())!;
    await page.mouse.move(vp.x + 6, vp.y + 6);
    await page.mouse.down();
    await page.mouse.move(cb.x + cb.width + 8, cb.y + cb.height + 8, { steps: 10 });
    await page.mouse.up();
    expect(await selectedCount(page)).toBeGreaterThanOrEqual(3);
    await page.keyboard.press("Escape");
    expect(await selectedCount(page)).toBe(0);
    const a = await center(page, A);
    await page.mouse.click(a.x, a.y);
    const b = await center(page, B);
    await page.keyboard.down("Control");
    await page.mouse.click(b.x, b.y);
    await page.keyboard.up("Control");
    expect(await selectedCount(page)).toBe(2);
    const a1 = await center(page, A);
    const b1 = await center(page, B);
    await page.mouse.move(a1.x, a1.y);
    await page.mouse.down();
    await page.mouse.move(a1.x + 25, a1.y + 15, { steps: 6 });
    await page.mouse.up();
    const a2 = await center(page, A);
    const b2 = await center(page, B);
    expect(Math.abs(a2.x - a1.x - (b2.x - b1.x))).toBeLessThan(1.5);
    expect(Math.abs(a2.y - a1.y - (b2.y - b1.y))).toBeLessThan(1.5);
    expect(Math.abs(a2.x - a1.x)).toBeGreaterThan(5);
  });

  // 7. undo/redo, Ctrl+D, Delete, Ctrl+G
  await mark("7 undo/redo/D/Delete/G", async () => {
    await page.mouse.click(cb.x - 10, cb.y + 5);
    const t = await center(page, C);
    await page.mouse.click(t.x, t.y);
    const before = await center(page, C);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Shift+ArrowDown");
    const moved = await center(page, C);
    expect(moved.x).toBeGreaterThan(before.x);
    // Ketma-ket strelkalar bitta qadamga birlashadi
    await page.keyboard.press("Control+z");
    expect(Math.abs((await center(page, C)).x - before.x)).toBeLessThan(1);
    await page.keyboard.press("Control+y");
    expect((await center(page, C)).x).toBeGreaterThan(before.x);
    const n0 = await page.locator("[data-eid]").count();
    await page.keyboard.press("Control+d");
    expect(await page.locator("[data-eid]").count()).toBe(n0 + 1);
    await page.keyboard.press("Delete");
    expect(await page.locator("[data-eid]").count()).toBe(n0);
    await page.keyboard.press("Control+z");
    expect(await page.locator("[data-eid]").count()).toBe(n0 + 1);
    await page.keyboard.press("Control+z");
    expect(await page.locator("[data-eid]").count()).toBe(n0);
    const a = await center(page, A);
    await page.mouse.click(a.x, a.y);
    const b = await center(page, B);
    await page.keyboard.down("Shift");
    await page.mouse.click(b.x, b.y);
    await page.keyboard.up("Shift");
    await page.keyboard.press("Control+g");
    await page.keyboard.press("Escape");
    await page.mouse.click(a.x, a.y);
    expect(await selectedCount(page)).toBe(2);
  });

  // 8. smart guide: slayd markaziga yopishadi
  await mark("8 smart guide", async () => {
    await page.keyboard.press("Escape");
    await page.mouse.click(cb.x - 10, cb.y + 5);
    const t = await center(page, C);
    await page.mouse.click(t.x, t.y);
    const cur = await center(page, C);
    const targetX = cb.x + cb.width / 2;
    await page.mouse.move(cur.x, cur.y);
    await page.mouse.down();
    await page.mouse.move(cur.x + (targetX - cur.x) * 0.5, cur.y, { steps: 6 });
    await page.mouse.move(targetX + cb.width * 0.004, cur.y, { steps: 6 });
    await expect(page.getByTestId("guide").first()).toBeVisible();
    await page.mouse.up();
    const end = await center(page, C);
    expect(Math.abs(end.x - targetX)).toBeLessThan(2);
  });

  // 6. matnga ikki marta bosish: soʻzga alohida qalin + rang
  await mark("6 rich text", async () => {
    await page.mouse.click(cb.x - 10, cb.y + 5);
    R = texts.find((e) => e.id.startsWith("text"))!.id;
    const t = await center(page, R);
    await page.mouse.dblclick(t.x, t.y);
    const ed = page.getByTestId("rich-editor");
    await expect(ed).toBeVisible();
    await page.keyboard.press("Control+Home");
    await page.keyboard.press("Control+Shift+ArrowRight");
    await page.getByTestId("fmt-bold").click();
    await page.locator("[data-ribbon] input[type=color]").first().fill("#00aa00");
    await page.keyboard.press("Escape");
    await expect(ed).toHaveCount(0);
    await page.waitForTimeout(2200);
    await expect(page.getByTestId("save-status")).toHaveText("Saqlandi", { timeout: 15_000 });
    const ov = ((await call<Job>(page, "GET", `/api/jobs/${id}`)).body.result.overrides ?? {})[String(slide)]?.[R] as { runs?: { t: string; b?: boolean; c?: string }[] } | undefined;
    console.log("RUNS", JSON.stringify(ov?.runs));
    expect(ov?.runs?.some((r) => r.b === true)).toBe(true);
    expect(ov?.runs?.some((r) => r.c === "00AA00")).toBe(true);
    expect(ov?.runs?.some((r) => r.b === undefined)).toBe(true);
  });

  // 9. qayta yuklash
  await mark("9 qayta yuklangach saqlanadi", async () => {
    await page.waitForTimeout(2200);
    await expect(page.getByTestId("save-status")).toHaveText("Saqlandi", { timeout: 15_000 });
    const before = await center(page, C);
    const rel = { x: before.x - cb.x, y: before.y - cb.y };
    await page.reload();
    await done(page);
    await page.getByTestId("open-editor").click();
    await page.getByTestId("thumb").nth(slide).click();
    const cb2 = (await page.getByTestId("canvas").boundingBox())!;
    const after = await center(page, C);
    expect(Math.abs(after.x - cb2.x - rel.x)).toBeLessThan(2);
    expect(Math.abs(after.y - cb2.y - rel.y)).toBeLessThan(2);
  });

  // 10. .pptx python-pptx bilan: editordagi maket bilan solishtirish
  await mark("10 pptx mosligi", async () => {
    await page.getByTestId("editor-close").click();
    const job = (await call<Job>(page, "GET", `/api/jobs/${id}`)).body;
    const href = await page.getByRole("link", { name: "Yuklab olish .pptx" }).getAttribute("href");
    const res = await page.request.get(href!);
    expect(res.ok()).toBeTruthy();
    const dir = path.resolve("test-results/editor");
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, "deck.pptx"), await res.body());
    writeFileSync(path.join(dir, "deck.json"), JSON.stringify(job.result));
    const out = execFileSync("node", ["e2e/tools/expected-layout.mjs", path.join(dir, "deck.json"), String(slide)], { encoding: "utf8" });
    writeFileSync(path.join(dir, "expected.json"), out);
    const report = execFileSync("python", ["e2e/tools/check_pptx.py", path.join(dir, "deck.pptx"), path.join(dir, "expected.json"), String(slide)], { encoding: "utf8" });
    console.log(report);
    expect(report).toContain("PPTX OK");
  });

  await page.screenshot({ path: "test-results/editor/overview.png" });
  console.log("NATIJA " + JSON.stringify(result, null, 1));
  expect(Object.values(result).filter((v) => v.startsWith("O'TMADI"))).toEqual([]);
  expect(errors).toEqual([]);
});
