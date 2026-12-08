import JSZip from "jszip";
import pptxModule from "pptxgenjs";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { MIN_SAFE, PREMIUM_THEMES, SLIDE_KINDS, type AdminTemplateDetailDto, type AdminTemplateDto, type TypedDeck } from "@akadembot/shared";
import { createProvider } from "../src/ai/index.js";
import { processNextJob } from "../src/jobs/worker.js";
import { ensureBuiltins } from "../src/templates/themes.js";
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
const putDesign = (admin: Admin, id: string, design: object) => admin.put(`/api/admin/templates/${id}/design`).send(design);

/** Canva uslubi: faqat fonlar — 1-slayd titul, 2-slayd oddiy fon. */
async function backgroundsPptx(): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.addSlide().background = { color: "0B3D2E" };
  pptx.addSlide().background = { color: "F4F1EA" };
  return (await pptx.write({ outputType: "nodebuffer" })) as Buffer;
}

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

    // Ichki shablon: dizayn va amaldagi xavfsiz hudud
    const d = await detail(admin, first.id);
    expect(d.theme?.id).toBe(first.slug);
    expect(d.design).toEqual({});
    expect(d.effective.safe.w).toBeGreaterThanOrEqual(MIN_SAFE.w);
    expect(d.effective.text).toMatch(/^[0-9A-F]{6}$/);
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

describe("Admin: yuklash, fon slaydlari, dizayn", () => {
  it("faqat fonli (Canva) fayl: titul = 1-slayd, kontent = 2-slayd; darhol faollashadi va taqdimot yasaladi", async () => {
    const admin = await client(env);
    const res = await upload(admin, await backgroundsPptx(), "Belgili shablon.pptx", { category: "business", description: "Biznes uslubi", tier: "premium" }).expect(201);
    expect(res.body).toMatchObject({ category: "business", description: "Biznes uslubi", status: "processing", enabled: false });
    const d = await ready(admin, res.body.id);
    expect(d.slides).toHaveLength(2);
    expect(d.roles).toEqual({ cover: 0, content: 1 });
    expect(d.theme!.premium!.cover.bg).toBe("0B3D2E");
    expect(d.theme!.premium!.content.bg).toBe("F4F1EA");
    await admin.patch(`/api/admin/templates/${d.id}`).send({ enabled: true }).expect(200);

    const job = await generate(await rich());
    expect(job.status).toBe("done");
    const deck = job.result as TypedDeck;
    expect(deck.themeData?.premium?.cover.bg).toBe("0B3D2E");
    expect(deck.slides.at(-1)!.kind).toBe("thanks");
  }, 120_000);

  it("ranglar va xavfsiz hudud: saqlanadi, chegaralanadi, taqdimotga va namunaga tushadi; null avtomatikka qaytaradi", async () => {
    const admin = await client(env);
    const res = await upload(admin, await markedPptx(), "Belgili shablon.pptx", { tier: "premium" }).expect(201);
    const d = await ready(admin, res.body.id);
    // Belgilar tahlilda koʻrinadi
    expect(d.slides[1]).toMatchObject({ markers: ["title", "bullets"] });

    const out = (await putDesign(admin, d.id, { text: "#123456", title: "aa0000", accent: "00AA00", safe: { x: 2, y: 2, w: 40, h: 40 } }).expect(200)).body as AdminTemplateDetailDto;
    expect(out.design).toMatchObject({ text: "123456", title: "AA0000", accent: "00AA00" });
    // Minimal oʻlchamdan kichik hudud kattalashtiriladi
    expect(out.effective.safe).toMatchObject({ w: MIN_SAFE.w, h: MIN_SAFE.h });
    expect(out.effective.text).toBe("123456");
    await putDesign(admin, d.id, { text: "qizil" }).expect(400);
    await putDesign(admin, d.id, { safe: { x: 0, y: 0, w: 120, h: 50 } }).expect(400);

    const svg = (await download(admin.get(`/api/admin/templates/${d.id}/sample?kind=cards_3`))).toString("utf8");
    expect(svg).toMatch(/^<svg/);
    expect(svg).toContain("#AA0000");
    await admin.get(`/api/admin/templates/${d.id}/sample?kind=poster`).expect(400);

    await admin.patch(`/api/admin/templates/${d.id}`).send({ enabled: true }).expect(200);
    const job = await generate(await rich());
    expect(job.status).toBe("done");
    expect((job.result as TypedDeck).themeData?.design).toMatchObject({ text: "123456", accent: "00AA00" });

    const reset = (await putDesign(admin, d.id, { text: null, title: null, accent: null, safe: null }).expect(200)).body as AdminTemplateDetailDto;
    expect(reset.design).toEqual({});
    expect(await db.auditLog.count({ where: { action: "template.design" } })).toBe(2);
  }, 120_000);

  it("fon slaydi oʻzgarsa qayta import qilinadi; yaroqsiz raqam rad etiladi; ichki shablonda slayd tanlanmaydi", async () => {
    const admin = await client(env);
    const res = await upload(admin, await markedPptx(), "Belgili shablon.pptx").expect(201);
    const d = await ready(admin, res.body.id);
    expect(d.roles).toEqual({ cover: 0, content: 1 });
    const out = (await putDesign(admin, d.id, { coverSlide: 4, contentSlide: 2 }).expect(200)).body;
    expect(out.status).toBe("processing");
    const again = await ready(admin, d.id);
    expect(again.roles).toEqual({ cover: 4, content: 2 });
    expect(again.design).toMatchObject({ coverSlide: 4, contentSlide: 2 });
    await putDesign(admin, d.id, { contentSlide: 99 }).expect(400);
    const builtin = ((await admin.get("/api/admin/templates").expect(200)).body.items as AdminTemplateDto[]).find((t) => t.builtin)!;
    await putDesign(admin, builtin.id, { coverSlide: 1 }).expect(400);
    // Ichki shablonning ranglari esa oʻzgaradi
    expect(((await putDesign(admin, builtin.id, { accent: "FF8800" }).expect(200)).body as AdminTemplateDetailDto).effective.accent).toBe("FF8800");
  }, 120_000);

  it("faylni almashtirish: qayta tahlil, ranglar qoladi, fon slaydlari unutiladi, shablon yashiriladi", async () => {
    const admin = await client(env);
    const res = await upload(admin, await markedPptx(), "Belgili shablon.pptx").expect(201);
    const d = await ready(admin, res.body.id);
    await admin.patch(`/api/admin/templates/${d.id}`).send({ enabled: true }).expect(200);
    await putDesign(admin, d.id, { accent: "00AA00", contentSlide: 3 }).expect(200);
    await ready(admin, d.id);

    const replaced = await admin.put(`/api/admin/templates/${d.id}/file`).attach("file", await markedPptx(), "yangi.pptx").expect(200);
    expect(replaced.body).toMatchObject({ status: "processing", enabled: false });
    const fresh = await ready(admin, d.id);
    expect(fresh.design).toEqual({ accent: "00AA00" });
    expect(fresh.roles).toEqual({ cover: 0, content: 1 });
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
    expect(slides).toHaveLength(SLIDE_KINDS.length - 1);
    const xml = (await Promise.all(slides.map((f) => zip.file(f)!.async("string")))).join("");
    expect(xml).not.toMatch(/\{\{title|\{\{bullets/);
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
    await user.put(`/api/admin/templates/${row.id}/design`).send({}).expect(403);
    await user.get(`/api/admin/templates/${row.id}/sample`).expect(403);
    await user.put(`/api/admin/templates/${row.id}/file`).send({}).expect(403);
    await user.post(`/api/admin/templates/${row.id}/test`).send({}).expect(403);
    await user.post(`/api/admin/templates/${row.id}/reanalyze`).send({}).expect(403);
  }, 30_000);
});

describe("git dagi shablon nomlari", () => {
  it("biology/history: eski (dizaynga mos boʻlmagan) nom tuzatiladi, admin oʻzgartirgani saqlanadi", async () => {
    await ensureBuiltins(db);
    await db.template.update({ where: { slug: "biology" }, data: { name: "Biologiya", category: "science" } });
    await db.template.update({ where: { slug: "history" }, data: { name: "Mening tarixim", category: "education" } });
    await ensureBuiltins(db);
    const rows = await db.template.findMany({ where: { slug: { in: ["biology", "history"] } }, select: { slug: true, name: true, category: true } });
    const by = Object.fromEntries(rows.map((r) => [r.slug, r]));
    expect(by.biology).toMatchObject({ name: "Tarix", category: "education" });
    expect(by.history).toMatchObject({ name: "Mening tarixim", category: "science" });
    expect(PREMIUM_THEMES.find((t) => t.id === "history")!.name.uz).toBe("Biologiya");
  });
});
