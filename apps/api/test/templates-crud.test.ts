import JSZip from "jszip";
import pptxModule from "pptxgenjs";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PREMIUM_THEMES, SLIDE_TYPES, type AdminTemplateDetailDto, type AdminTemplateDto, type SlideData } from "@akadembot/shared";
import { createProvider } from "../src/ai/index.js";
import { processNextJob } from "../src/jobs/worker.js";
import { client, db, download, resetDb, testEnv } from "./helpers.js";

type PptxClass = typeof pptxModule.default;
const PptxGenJS = ((pptxModule as unknown as { default?: PptxClass }).default ?? pptxModule) as unknown as PptxClass;

const env = testEnv({ SOFFICE_PATH: "/yoq/soffice" });
const deps = { db, env, ai: createProvider(env) };
beforeEach(resetDb);
afterAll(() => db.$disconnect());

/** {{...}} belgili shablon: titul, kontent, ikki ustun, iqtibos, rahmat. */
async function markedPptx(): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  const slides: [string, string[]][] = [
    ["102A43", ["{{title}}", "{{subtitle}}"]],
    ["FFF8E7", ["{{title}}", "{{bullets}}"]],
    ["FFF8E7", ["{{title}}", "{{left}}", "{{right}}"]],
    ["FFF8E7", ["{{quote}}", "{{author}}"]],
    ["102A43", ["Rahmat!"]],
  ];
  for (const [bg, texts] of slides) {
    const s = pptx.addSlide();
    s.background = { color: bg };
    texts.forEach((t, i) => s.addText(t, { x: 0.7, y: 0.6 + i * 1.6, w: 10, h: 1.2, fontSize: 28, color: bg === "102A43" ? "FFFFFF" : "222222" }));
  }
  return (await pptx.write({ outputType: "nodebuffer" })) as Buffer;
}

type Admin = Awaited<ReturnType<typeof client>>;
const upload = (admin: Admin, file: Buffer, filename = "Belgili shablon.pptx", fields: Record<string, string> = {}) => {
  let req = admin.post("/api/admin/templates");
  for (const [k, v] of Object.entries(fields)) req = req.field(k, v);
  return req.attach("file", file, filename);
};
const detail = async (admin: Admin, id: string) => (await admin.get(`/api/admin/templates/${id}`).expect(200)).body as AdminTemplateDto & AdminTemplateDetailDto;
async function ready(admin: Admin, id: string) {
  await vi.waitFor(async () => expect((await detail(admin, id)).status).toBe("ready"), { timeout: 60_000, interval: 300 });
  return detail(admin, id);
}
const putLayouts = (admin: Admin, id: string, layouts: unknown) => admin.put(`/api/admin/templates/${id}/layouts`).send({ layouts });

const rich = async () => {
  const me = await client(env, "oddiy");
  await db.user.update({ where: { id: me.id }, data: { realBalance: 50_000 } });
  return me;
};
const answers = (extra: object = {}) => ({ language: "uz", topic: "Suv resurslari", refine: "no", subject: "Ekologiya", teacher: "N. Rahimova", planMode: "none", tier: "premium", premiumTemplate: "belgili-shablon", density: "short", slides: 12, chapters: 4, template: "random", ...extra });
async function generate(me: Awaited<ReturnType<typeof rich>>, extra: object = {}) {
  const created = (await me.post("/api/jobs").send({ service: "presentation", answers: answers(extra), requestKey: `crud-${Math.random().toString(36).slice(2, 12)}` }).expect(201)).body;
  await processNextJob(deps);
  return (await me.get(`/api/jobs/${created.id}`).expect(200)).body;
}

describe("Admin: roʻyxat, filtr, pagination", () => {
  it("ichki shablonlar kategoriya bilan, sahifalab, qidiruv va filtr bilan; hammasi 7 tur bilan koʻchirilgan", async () => {
    const admin = await client(env);
    const all = (await admin.get("/api/admin/templates?pageSize=100").expect(200)).body;
    expect(all.total).toBe(PREMIUM_THEMES.length);
    expect(all.items.every((t: AdminTemplateDto) => t.category)).toBe(true);

    const page2 = (await admin.get("/api/admin/templates?pageSize=5&page=2").expect(200)).body;
    expect(page2).toMatchObject({ page: 2, pageSize: 5, total: PREMIUM_THEMES.length });
    expect(page2.items).toHaveLength(5);
    expect(page2.items.map((t: AdminTemplateDto) => t.id)).toEqual(all.items.slice(5, 10).map((t: AdminTemplateDto) => t.id));

    const science = (await admin.get("/api/admin/templates?category=science&pageSize=100").expect(200)).body;
    expect(science.items.length).toBeGreaterThan(0);
    expect(science.items.every((t: AdminTemplateDto) => t.category === "science")).toBe(true);
    expect(science.total).toBeLessThan(all.total);

    const found = (await admin.get("/api/admin/templates?q=ALGE").expect(200)).body;
    expect(found.items.map((t: AdminTemplateDto) => t.slug)).toEqual(["algebra"]);
    expect((await admin.get("/api/admin/templates?tier=standard").expect(200)).body.total).toBe(0);
    expect((await admin.get("/api/admin/templates?tier=both&pageSize=100").expect(200)).body.total).toBe(all.total);
    expect((await admin.get("/api/admin/templates?status=inactive").expect(200)).body.total).toBe(0);

    const first = all.items[0] as AdminTemplateDto;
    await admin.patch(`/api/admin/templates/${first.id}`).send({ enabled: false }).expect(200);
    expect((await admin.get("/api/admin/templates?status=inactive").expect(200)).body.items.map((t: AdminTemplateDto) => t.id)).toEqual([first.id]);
    expect((await admin.get("/api/admin/templates?status=active&pageSize=100").expect(200)).body.total).toBe(all.total - 1);
    await admin.get("/api/admin/templates?category=yoq").expect(400);
    await admin.get("/api/admin/templates?page=0").expect(400);

    // Har bir ichki shablonda 7 tur va hisoblangan limitlar bor
    const d = await detail(admin, first.id);
    expect(d.layouts.map((l) => l.slideType)).toEqual([...SLIDE_TYPES]);
    expect(d.missingRequired).toEqual([]);
    expect(d.theme?.id).toBe(first.slug);
    expect(d.layouts.find((l) => l.slideType === "content")!.placeholders.bullets!.maxChars).toBeGreaterThan(20);
    expect(await db.templateSlideLayout.count()).toBeGreaterThanOrEqual(SLIDE_TYPES.length);
  }, 60_000);

  it("wizard roʻyxatida kategoriya va tavsif bor, faqat faollar", async () => {
    const admin = await client(env);
    const me = await rich();
    const first = (await admin.get("/api/admin/templates").expect(200)).body.items[0] as AdminTemplateDto;
    await admin.patch(`/api/admin/templates/${first.id}`).send({ description: "Fan darslari uchun", category: "creative" }).expect(200);
    const items = (await me.get("/api/templates?tier=premium").expect(200)).body.items as { id: string; category: string; description: string | null }[];
    expect(items.find((t) => t.id === first.slug)).toMatchObject({ category: "creative", description: "Fan darslari uchun" });
    await admin.patch(`/api/admin/templates/${first.id}`).send({ enabled: false }).expect(200);
    expect(((await me.get("/api/templates?tier=premium").expect(200)).body.items as { id: string }[]).map((t) => t.id)).not.toContain(first.slug);
  }, 30_000);
});

describe("Admin: yuklash, tahlil, turlarni biriktirish", () => {
  it("{{...}} belgilar topiladi, turlar taxmin qilinadi, limitlar hisoblanadi; majburiy turlarsiz faollashmaydi", async () => {
    const admin = await client(env);
    const res = await upload(admin, await markedPptx(), "Belgili shablon.pptx", { category: "business", description: "Biznes uslubi", tier: "premium" }).expect(201);
    expect(res.body).toMatchObject({ category: "business", description: "Biznes uslubi", status: "processing", enabled: false });
    const d = await ready(admin, res.body.id);

    expect(d.slides).toHaveLength(5);
    expect(d.slides[1]).toMatchObject({ guess: "content", markers: ["title", "bullets"] });
    expect(d.slides[2]).toMatchObject({ guess: "two_column", markers: ["title", "left", "right"] });
    expect(d.slides[3]!.guess).toBe("quote");
    expect(d.slides[0]!.guess).toBe("title");
    expect(d.slides[4]!.guess).toBe("thanks");
    expect(d.slides[1]!.shapes[0]).toMatchObject({ text: "{{title}}", size: 28 });
    expect(d.slides[1]!.shapes[0]!.w).toBeGreaterThan(5);

    expect(d.layouts.map((l) => l.slideType)).toEqual([...SLIDE_TYPES]);
    // Belgi bilan topilgan slaydlar shu turga biriktirilgan
    const at = (type: string) => d.layouts.find((l) => l.slideType === type)!.slideIndex;
    expect([at("content"), at("two_column"), at("quote")]).toEqual([1, 2, 3]);
    expect(d.layouts.find((l) => l.slideType === "content")!.placeholders.bullets).toMatchObject({ minFontSize: 14 });

    // Majburiy tur yoʻq: faollashtirib boʻlmaydi
    const without = d.layouts.filter((l) => l.slideType !== "conclusion");
    await putLayouts(admin, d.id, without).expect(200);
    const incomplete = await detail(admin, d.id);
    expect(incomplete.missingRequired).toEqual(["conclusion"]);
    expect((await admin.patch(`/api/admin/templates/${d.id}`).send({ enabled: true }).expect(409)).body.error).toBe("template_layouts_incomplete");
    await putLayouts(admin, d.id, d.layouts).expect(200);
    await admin.patch(`/api/admin/templates/${d.id}`).send({ enabled: true }).expect(200);
    // Yoqilgan shablonda majburiy turni olib tashlab boʻlmaydi
    expect((await putLayouts(admin, d.id, without).expect(409)).body.error).toBe("template_layouts_incomplete");
  }, 90_000);

  it("limitlarni tahrirlash: yangi limit AI ga promptda koʻrinadi va natijada ushlanadi; olib tashlangan tur ishlatilmaydi", async () => {
    const admin = await client(env);
    const res = await upload(admin, await markedPptx(), "Belgili shablon.pptx", { tier: "premium" }).expect(201);
    const d = await ready(admin, res.body.id);
    const layouts = d.layouts
      .filter((l) => l.slideType !== "quote" && l.slideType !== "table")
      .map((l) => (l.slideType === "content" ? { ...l, placeholders: { ...l.placeholders, bullets: { ...l.placeholders.bullets, maxChars: 40, minItems: 3, maxItems: 3 } } } : l));
    await putLayouts(admin, d.id, layouts).expect(200);
    const saved = await detail(admin, d.id);
    expect(saved.layouts.find((l) => l.slideType === "content")!.placeholders.bullets).toMatchObject({ maxChars: 40, maxItems: 3 });
    // Notoʻgʻri qiymatlar chegaralanadi (minFontSize 14 dan past boʻlmaydi)
    const wild = d.layouts.map((l) => (l.slideType === "title" ? { ...l, placeholders: { ...l.placeholders, title: { ...l.placeholders.title, minFontSize: 2, maxChars: 99_999 } } } : l));
    await putLayouts(admin, d.id, wild).expect(200);
    const clamped = (await detail(admin, d.id)).layouts.find((l) => l.slideType === "title")!.placeholders.title!;
    expect([clamped.minFontSize, clamped.maxChars]).toEqual([14, 2000]);
    await putLayouts(admin, d.id, layouts).expect(200);
    await admin.patch(`/api/admin/templates/${d.id}`).send({ enabled: true }).expect(200);

    const me = await rich();
    const job = await generate(me);
    expect(job.status).toBe("done");
    const slides = job.result.slides as SlideData[];
    const body = slides.filter((s) => s.layout === "bullets");
    expect(body.length).toBeGreaterThan(2);
    for (const s of body) {
      expect(s.bullets.length).toBeLessThanOrEqual(3);
      for (const b of s.bullets) expect(b.length).toBeLessThanOrEqual(40);
    }
    expect(slides.some((s) => s.layout === "quote" || s.layout === "comparison")).toBe(false);
    expect(slides.some((s) => s.layout === "twoColumns")).toBe(true);
    const prompts = (await db.apiUsage.findMany({ where: { purpose: "presentation.deck" } })).length;
    expect(prompts).toBeGreaterThan(0);
  }, 120_000);

  it("namuna slayd oʻzgarsa dizayn qayta import qilinadi; yaroqsiz raqam va takror tur rad etiladi", async () => {
    const admin = await client(env);
    const res = await upload(admin, await markedPptx(), "Belgili shablon.pptx").expect(201);
    const d = await ready(admin, res.body.id);
    const next = d.layouts.map((l) => (l.slideType === "title" ? { ...l, slideIndex: 4 } : l));
    const out = (await putLayouts(admin, d.id, next).expect(200)).body;
    expect(out.status).toBe("processing");
    const again = await ready(admin, d.id);
    expect(again.layouts.find((l) => l.slideType === "title")!.slideIndex).toBe(4);
    expect((await db.template.findUniqueOrThrow({ where: { id: d.id } })).analysis).toMatchObject({ picked: { cover: 4 } });

    await putLayouts(admin, d.id, again.layouts.map((l) => (l.slideType === "content" ? { ...l, slideIndex: 99 } : l))).expect(400);
    await putLayouts(admin, d.id, [...again.layouts, again.layouts[0]]).expect(400);
    await putLayouts(admin, d.id, [{ slideType: "poster", slideIndex: 0, placeholders: {} }]).expect(400);
  }, 120_000);

  it("faylni almashtirish: qayta tahlil, turlar tiklanadi, shablon yashiriladi", async () => {
    const admin = await client(env);
    const res = await upload(admin, await markedPptx(), "Belgili shablon.pptx").expect(201);
    const d = await ready(admin, res.body.id);
    await admin.patch(`/api/admin/templates/${d.id}`).send({ enabled: true }).expect(200);
    await putLayouts(admin, d.id, d.layouts.filter((l) => l.slideType !== "quote")).expect(200);

    const replaced = await admin.put(`/api/admin/templates/${d.id}/file`).attach("file", await markedPptx(), "yangi.pptx").expect(200);
    expect(replaced.body).toMatchObject({ status: "processing", enabled: false });
    const fresh = await ready(admin, d.id);
    expect(fresh.layouts.map((l) => l.slideType)).toEqual([...SLIDE_TYPES]);
    expect(fresh.enabled).toBe(false);
    await admin.put(`/api/admin/templates/${d.id}/file`).attach("file", Buffer.from("zip emas"), "buzuq.pptx").expect(400);
    await admin.put(`/api/admin/templates/${d.id}/file`).attach("file", await markedPptx(), "rasm.png").expect(400);
    const builtin = ((await admin.get("/api/admin/templates").expect(200)).body.items as AdminTemplateDto[]).find((t) => t.builtin)!;
    await admin.put(`/api/admin/templates/${builtin.id}/file`).attach("file", await markedPptx(), "x.pptx").expect(400);
  }, 120_000);

  it("koʻrish: sinov prezentatsiya (har bir tur uchun slayd) yuklab olinadi, {{}} yoʻq", async () => {
    const admin = await client(env);
    const builtin = ((await admin.get("/api/admin/templates").expect(200)).body.items as AdminTemplateDto[])[0]!;
    const file = await download(admin.post(`/api/admin/templates/${builtin.id}/test`).send({}));
    const zip = await JSZip.loadAsync(file);
    const slides = Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n));
    expect(slides).toHaveLength(SLIDE_TYPES.length);
    const xml = (await Promise.all(slides.map((f) => zip.file(f)!.async("string")))).join("");
    expect(xml).not.toMatch(/\{\{|\}\}/);
    expect(xml).toContain("Orol dengizi");

    const res = await upload(admin, await markedPptx()).expect(201);
    await admin.post(`/api/admin/templates/${res.body.id}/test`).send({}).expect(409);
    await ready(admin, res.body.id);
    expect((await admin.post(`/api/admin/templates/${res.body.id}/test`).send({}).expect(200)).headers["content-disposition"]).toContain("belgili-shablon-sinov.pptx");
  }, 90_000);

  it("kategoriya va tartib tahrirlanadi; notoʻgʻri qiymatlar rad etiladi; audit yoziladi", async () => {
    const admin = await client(env);
    const rows = (await admin.get("/api/admin/templates?pageSize=100").expect(200)).body.items as AdminTemplateDto[];
    const a = rows[0]!;
    await admin.patch(`/api/admin/templates/${a.id}`).send({ category: "minimal", position: 500, description: "Yangi tavsif" }).expect(200);
    const last = ((await admin.get("/api/admin/templates?pageSize=100").expect(200)).body.items as AdminTemplateDto[]).at(-1)!;
    expect(last).toMatchObject({ id: a.id, position: 500, category: "minimal", description: "Yangi tavsif" });
    await admin.patch(`/api/admin/templates/${a.id}`).send({ category: "yoq" }).expect(400);
    await admin.patch(`/api/admin/templates/${a.id}`).send({ position: -1 }).expect(400);
    expect(await db.auditLog.count({ where: { action: "template.update" } })).toBeGreaterThan(0);
  }, 30_000);

  it("yangi marshrutlar faqat adminga: 403", async () => {
    const admin = await client(env);
    const user = await client(env, "oddiy");
    const row = (await admin.get("/api/admin/templates").expect(200)).body.items[0] as AdminTemplateDto;
    await user.get(`/api/admin/templates/${row.id}`).expect(403);
    await user.put(`/api/admin/templates/${row.id}/layouts`).send({ layouts: [] }).expect(403);
    await user.put(`/api/admin/templates/${row.id}/file`).send({}).expect(403);
    await user.post(`/api/admin/templates/${row.id}/test`).send({}).expect(403);
    await user.post(`/api/admin/templates/${row.id}/reanalyze`).send({}).expect(403);
  }, 30_000);
});
