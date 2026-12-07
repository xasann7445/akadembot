import { existsSync } from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import pptxModule from "pptxgenjs";
import sharp from "sharp";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PREMIUM_THEMES, SAMPLE_SLIDES, type AdminTemplateDto, type SlideData } from "@akadembot/shared";
import { createProvider } from "../src/ai/index.js";
import { buildPptx } from "../src/documents/pptx.js";
import { processNextJob } from "../src/jobs/worker.js";
import { LIMITS } from "../src/templates/import.js";
import { mapFont } from "../src/templates/fonts.js";
import { client, db, download, resetDb, testEnv } from "./helpers.js";

type PptxClass = typeof pptxModule.default;
const PptxGenJS = ((pptxModule as unknown as { default?: PptxClass }).default ?? pptxModule) as unknown as PptxClass;

const env = testEnv({ SOFFICE_PATH: "/yoq/soffice" });
const deps = { db, env, ai: createProvider(env) };
beforeEach(resetDb);
afterAll(() => db.$disconnect());

/** Sinov shabloni (pptxgenjs bilan): `slides` ta slayd, rasmli bezak va rangli shakl bilan. */
async function makePptx(slides = 3): Promise<Buffer> {
  const png = await sharp({ create: { width: 60, height: 40, channels: 4, background: "#E4572E" } }).png().toBuffer();
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  for (let i = 0; i < slides; i++) {
    const s = pptx.addSlide();
    s.background = { color: i === 1 ? "FFF8E7" : "102A43" };
    if (i === 0) s.addImage({ data: `image/png;base64,${png.toString("base64")}`, x: 0, y: 0, w: 3, h: 2 });
    s.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.333, h: 0.3, fill: { color: "D1495B" } });
    s.addText(i === 1 ? "Sarlavha" : "Mavzu", { x: 0.7, y: 0.6, w: 10, h: 1, fontSize: 32, bold: true, color: i === 1 ? "1B1B1B" : "FFFFFF", fontFace: "Poppins" });
    s.addText("Asosiy matn shu yerda turadi", { x: 0.7, y: 2.4, w: 8, h: 2, fontSize: 18, color: i === 1 ? "333333" : "DDDDDD", fontFace: "Poppins" });
  }
  return (await pptx.write({ outputType: "nodebuffer" })) as Buffer;
}

const rich = async () => {
  const me = await client(env, "oddiy");
  await db.user.update({ where: { id: me.id }, data: { realBalance: 50_000 } });
  return me;
};

type Admin = Awaited<ReturnType<typeof client>>;
const upload = (admin: Admin, file: Buffer, filename = "Sinov shablon.pptx", fields: Record<string, string> = {}) => {
  let req = admin.post("/api/admin/templates");
  for (const [k, v] of Object.entries(fields)) req = req.field(k, v);
  return req.attach("file", file, filename);
};
const list = async (admin: Admin) => (await admin.get("/api/admin/templates?pageSize=100").expect(200)).body.items as AdminTemplateDto[];
async function settle(admin: Admin, id: string) {
  await vi.waitFor(async () => expect((await list(admin)).find((t) => t.id === id)?.status).not.toBe("processing"), { timeout: 60_000, interval: 300 });
  return (await list(admin)).find((t) => t.id === id)!;
}

describe("Admin: shablon yuklash", () => {
  it("toʻgʻri .pptx: processing → ready, 3 preview, yashirin; koʻrsatilgach wizardda chiqadi", async () => {
    const admin = await client(env);
    const user = await client(env, "oddiy");
    const res = await upload(admin, await makePptx(), "Sinov shablon.pptx", { tier: "premium", source: "https://example.test", license: "CC0", author: "Muallif" }).expect(201);
    expect(res.body).toMatchObject({ name: "Sinov shablon", slug: "sinov-shablon", status: "processing", enabled: false, builtin: false, tier: "premium", license: "CC0" });
    const ready = await settle(admin, res.body.id);
    expect(ready).toMatchObject({ status: "ready", error: null, enabled: false });
    expect(ready.previews).toHaveLength(3);

    // Previewlar API orqali, kesh sarlavhasi bilan
    const preview = await user.get(new URL(ready.previews![0]!, "http://x").pathname).expect(200);
    expect(preview.headers["cache-control"]).toContain("max-age");
    expect(preview.headers["content-type"]).toBe("image/jpeg");
    const folder = path.join(env.FILES_DIR, "templates", res.body.id);
    expect(existsSync(path.join(folder, "source.pptx"))).toBe(true);
    expect(existsSync(path.join(folder, "previews", "preview-3.jpg"))).toBe(true);

    // Yangi shablon yashirin: wizardda yoʻq
    const before = (await user.get("/api/templates?tier=premium").expect(200)).body.items as { id: string }[];
    expect(before.map((t) => t.id)).not.toContain("sinov-shablon");
    expect(before.length).toBe(PREMIUM_THEMES.length);
    await admin.patch(`/api/admin/templates/${res.body.id}`).send({ enabled: true }).expect(200);
    const after = (await user.get("/api/templates?tier=premium").expect(200)).body.items as { id: string; previews: string[] }[];
    expect(after.map((t) => t.id)).toContain("sinov-shablon");
    expect(after.find((t) => t.id === "sinov-shablon")!.previews).toHaveLength(3);

    const actions = (await db.auditLog.findMany()).map((a) => a.action);
    expect(actions).toEqual(expect.arrayContaining(["template.upload", "template.enable"]));
  }, 90_000);

  it("tayyor va yoqilgan shablon bilan taqdimot yaratiladi (rasmli bezak pptx ga kiradi)", async () => {
    const admin = await client(env);
    const res = await upload(admin, await makePptx()).expect(201);
    await settle(admin, res.body.id);
    await admin.patch(`/api/admin/templates/${res.body.id}`).send({ enabled: true }).expect(200);

    const me = await rich();
    const body = { language: "uz", topic: "Suv resurslari", refine: "no", subject: "Ekologiya", teacher: "N. Rahimova", planMode: "none", tier: "premium", premiumTemplate: "sinov-shablon", density: "short", slides: 8, chapters: 4, template: "random" };
    const created = (await me.post("/api/jobs").send({ service: "presentation", answers: body, requestKey: "tpl-key-0001" }).expect(201)).body;
    expect((await db.job.findUniqueOrThrow({ where: { id: created.id } })).input).toMatchObject({ template: "sinov-shablon" });
    await processNextJob(deps);
    const job = (await me.get(`/api/jobs/${created.id}`).expect(200)).body;
    expect(job.status).toBe("done");
    const result = job.result as { theme: string; themeData?: { id: string }; slides: SlideData[] };
    expect(result.theme).toBe("sinov-shablon");
    expect(result.themeData?.id).toBe("sinov-shablon");
    const zip = await JSZip.loadAsync(await download(me.get(`/api/files/${job.files[0].id}`)));
    expect(Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))).toHaveLength(8);
    // Bezak rasmi (FILES_DIR dagi asset) pptx ichiga kirgan
    expect(Object.keys(zip.files).filter((n) => /^ppt\/media\//.test(n)).length).toBeGreaterThan(0);
    // Veb koʻrinish uchun rasm API orqali beriladi
    const assetRef = (result.themeData as unknown as { premium: { cover: { deco: { kind: string; asset?: string }[] } } } | undefined) ?? null;
    const pic = (await db.template.findUniqueOrThrow({ where: { slug: "sinov-shablon" } })).theme as { premium: { cover: { deco: { kind: string; asset?: string }[] } } };
    const asset = pic.premium.cover.deco.find((e) => e.kind === "picture")!.asset!;
    expect(asset.startsWith("@")).toBe(true);
    void assetRef;
    const [id, file] = asset.slice(1).split("/");
    const got = await me.get(`/api/templates/${id}/asset/${file}`).expect(200);
    expect(got.headers["cache-control"]).toContain("max-age");
  }, 120_000);

  it("yashirin yoki yoʻq shablon bilan ish yaratilmaydi; ichki shablonni yashirish mumkin", async () => {
    const admin = await client(env);
    const res = await upload(admin, await makePptx()).expect(201);
    await settle(admin, res.body.id);
    const me = await rich();
    const answers = { language: "uz", topic: "Suv", refine: "no", subject: "E", teacher: "N", planMode: "none", tier: "premium", premiumTemplate: "sinov-shablon", density: "short", slides: 8, chapters: 4, template: "random" };
    // yashirin
    await me.post("/api/jobs").send({ service: "presentation", answers, requestKey: "hid-key-0001" }).expect(400);
    // ichki Premium shablon yashirilsa wizardda yoʻq
    const rows = await list(admin);
    const builtin = rows.find((t) => t.builtin)!;
    await admin.patch(`/api/admin/templates/${builtin.id}`).send({ enabled: false }).expect(200);
    const visible = (await me.get("/api/templates?tier=premium").expect(200)).body.items as { id: string }[];
    expect(visible.map((t) => t.id)).not.toContain(builtin.slug);
    await me.post("/api/jobs").send({ service: "presentation", answers: { ...answers, premiumTemplate: builtin.slug }, requestKey: "hid-key-0002" }).expect(400);
    // ichki shablon oʻchirilmaydi
    await admin.delete(`/api/admin/templates/${builtin.id}`).expect(400);
  }, 90_000);

  it("tartibni oʻzgartirish, tahrirlash, oʻchirish (fayllar bilan) va audit", async () => {
    const admin = await client(env);
    const a = (await upload(admin, await makePptx(), "Birinchi.pptx").expect(201)).body;
    const b = (await upload(admin, await makePptx(), "Ikkinchi.pptx").expect(201)).body;
    await settle(admin, a.id);
    await settle(admin, b.id);
    await admin.post(`/api/admin/templates/${b.id}/move`).send({ direction: "up" }).expect(200);
    const rows = await list(admin);
    expect(rows.findIndex((t) => t.id === b.id)).toBeLessThan(rows.findIndex((t) => t.id === a.id));
    const edited = (await admin.patch(`/api/admin/templates/${a.id}`).send({ name: "Yangi nom", license: "MIT" }).expect(200)).body;
    expect(edited).toMatchObject({ name: "Yangi nom", license: "MIT" });
    const folder = path.join(env.FILES_DIR, "templates", a.id);
    expect(existsSync(folder)).toBe(true);
    await admin.delete(`/api/admin/templates/${a.id}`).expect(200);
    expect(existsSync(folder)).toBe(false);
    expect((await list(admin)).map((t) => t.id)).not.toContain(a.id);
    expect((await db.auditLog.findMany()).map((x) => x.action)).toEqual(expect.arrayContaining(["template.move", "template.update", "template.delete"]));
  }, 90_000);

  it("ishda ishlatilgan shablon oʻchirilsa soft delete (nofaol, fayllar qoladi); ishlatilmaganniki toʻliq oʻchadi", async () => {
    const admin = await client(env);
    const res = await upload(admin, await makePptx()).expect(201);
    await settle(admin, res.body.id);
    await admin.patch(`/api/admin/templates/${res.body.id}`).send({ enabled: true }).expect(200);
    expect((await list(admin)).find((t) => t.id === res.body.id)!.usedBy).toBe(0);

    const me = await rich();
    const body = { language: "uz", topic: "Suv resurslari", refine: "no", subject: "Ekologiya", teacher: "N. Rahimova", planMode: "none", tier: "premium", premiumTemplate: "sinov-shablon", density: "short", slides: 8, chapters: 4, template: "random" };
    const created = (await me.post("/api/jobs").send({ service: "presentation", answers: body, requestKey: "del-key-0001" }).expect(201)).body;
    await processNextJob(deps);
    expect((await list(admin)).find((t) => t.id === res.body.id)!.usedBy).toBe(1);

    const folder = path.join(env.FILES_DIR, "templates", res.body.id);
    const pic = (await db.template.findUniqueOrThrow({ where: { id: res.body.id } })).theme as { premium: { cover: { deco: { kind: string; asset?: string }[] } } };
    const file = pic.premium.cover.deco.find((e) => e.kind === "picture")!.asset!.split("/")[1]!;
    const del = (await admin.delete(`/api/admin/templates/${res.body.id}`).expect(200)).body;
    expect(del).toMatchObject({ usedBy: 1, softDeleted: true });
    // roʻyxatda nofaol sifatida qoladi, wizarddan yoʻqoladi, fayllar joyida
    expect((await list(admin)).find((t) => t.id === res.body.id)).toMatchObject({ enabled: false, usedBy: 1 });
    expect((await me.get("/api/templates?tier=premium").expect(200)).body.items.map((t: { id: string }) => t.id)).not.toContain("sinov-shablon");
    expect(existsSync(path.join(folder, "assets", file))).toBe(true);
    expect(existsSync(path.join(folder, "source.pptx"))).toBe(true);
    await me.get(`/api/templates/${res.body.id}/asset/${file}`).expect(200);
    // eski taqdimot hamon yuklanadi
    const zip = await JSZip.loadAsync(await download(me.get(`/api/files/${(await me.get(`/api/jobs/${created.id}`).expect(200)).body.files[0].id}`)));
    expect(Object.keys(zip.files).filter((n) => /^ppt\/media\//.test(n)).length).toBeGreaterThan(0);
    await me.post("/api/jobs").send({ service: "presentation", answers: body, requestKey: "del-key-0002" }).expect(400);

    // ishlatilmagan: butunlay oʻchadi
    const other = await upload(admin, await makePptx(), "Boshqa shablon.pptx").expect(201);
    await settle(admin, other.body.id);
    const del2 = (await admin.delete(`/api/admin/templates/${other.body.id}`).expect(200)).body;
    expect(del2).toMatchObject({ usedBy: 0, softDeleted: false });
    expect((await list(admin)).map((t) => t.id)).not.toContain(other.body.id);
    expect(existsSync(path.join(env.FILES_DIR, "templates", other.body.id))).toBe(false);
  }, 120_000);

  it("yetarli slayd yoʻq: failed + xato matni; qayta urinish", async () => {
    const admin = await client(env);
    const res = await upload(admin, await makePptx(1), "Bitta.pptx").expect(201);
    const failed = await settle(admin, res.body.id);
    expect(failed.status).toBe("failed");
    expect(failed.error).toContain("2 slayd");
    await admin.patch(`/api/admin/templates/${res.body.id}`).send({ enabled: true }).expect(409);
    const again = await admin.post(`/api/admin/templates/${res.body.id}/retry`).send({}).expect(200);
    expect(again.body.status).toBe("processing");
    expect((await settle(admin, res.body.id)).status).toBe("failed");
    await admin.post(`/api/admin/templates/${res.body.id}/retry`).send({}).expect(200);
    await settle(admin, res.body.id);
  }, 90_000);
});

describe("Admin: xavfsizlik", () => {
  it("admin boʻlmagan 403, kirmagan 401", async () => {
    const user = await client(env, "oddiy");
    const admin = await client(env);
    const row = (await upload(admin, await makePptx()).expect(201)).body;
    await settle(admin, row.id);
    await user.get("/api/admin/templates").expect(403);
    await upload(user, await makePptx()).expect(403);
    await user.patch(`/api/admin/templates/${row.id}`).send({ enabled: true }).expect(403);
    await user.post(`/api/admin/templates/${row.id}/move`).send({ direction: "up" }).expect(403);
    await user.post(`/api/admin/templates/${row.id}/retry`).send({}).expect(403);
    await user.delete(`/api/admin/templates/${row.id}`).expect(403);
    const { default: request } = await import("supertest");
    const { createApp } = await import("../src/app.js");
    await request(createApp(db, env, { bot: null })).get("/api/admin/templates").expect(401);
    expect(await db.template.findUnique({ where: { id: row.id } })).not.toBeNull();
  }, 60_000);

  it("buzuq, .pptx emas, ZIP lekin pptx emas, katta fayl va ZIP-bomba rad etiladi", async () => {
    const admin = await client(env);
    const bad = (code: string) => ({ status: 400, error: code });
    // buzuq (ZIP emas)
    expect((await upload(admin, Buffer.from("bu zip emas, oddiy matn"), "buzuq.pptx")).body).toMatchObject({ error: "template_not_pptx" });
    // kengaytma .pptx emas
    await upload(admin, await makePptx(), "rasm.png").expect(400);
    // ZIP, lekin ppt/presentation.xml yoʻq
    const plain = new JSZip();
    plain.file("hello.txt", "salom");
    const notPptx = await plain.generateAsync({ type: "nodebuffer" });
    expect((await upload(admin, notPptx, "oddiy.pptx").expect(400)).body.error).toBe(bad("template_not_pptx").error);
    // 3000 dan koʻp fayl
    const many = new JSZip();
    many.file("ppt/presentation.xml", "<p/>");
    for (let i = 0; i <= LIMITS.maxFiles; i++) many.file(`f/${i}.txt`, "x");
    expect((await upload(admin, await many.generateAsync({ type: "nodebuffer" }), "kop.pptx").expect(400)).body.error).toBe("template_zip_bomb");
    // 300 MB dan katta ochilish (chegara sinov uchun pasaytiriladi; ochilgan hajm ochmasdan eʼlon qilingan oʻlchamdan tekshiriladi)
    const big = new JSZip();
    big.file("ppt/presentation.xml", "<p/>");
    big.file("ppt/zeros.bin", Buffer.alloc(3 * 1024 * 1024));
    const bomb = await big.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
    expect(bomb.length).toBeLessThan(50_000);
    const saved = LIMITS.maxUnpacked;
    LIMITS.maxUnpacked = 1024 * 1024;
    try {
      expect((await upload(admin, bomb, "bomba.pptx").expect(400)).body.error).toBe("template_zip_bomb");
    } finally {
      LIMITS.maxUnpacked = saved;
    }
    // 60 MB dan katta
    const huge = Buffer.alloc(LIMITS.maxBytes + 1024 * 1024, 1);
    await upload(admin, huge, "katta.pptx").expect(413);
    expect(await db.template.count({ where: { builtin: false } })).toBe(0);
  }, 90_000);

  it("DOCTYPE/ENTITY li XML rad etiladi (failed)", async () => {
    const admin = await client(env);
    const zip = await JSZip.loadAsync(await makePptx());
    const xml = await zip.file("ppt/presentation.xml")!.async("string");
    zip.file("ppt/presentation.xml", `<?xml version="1.0"?><!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]>${xml.replace(/^<\?xml[^>]*>/, "")}`);
    const res = await upload(admin, await zip.generateAsync({ type: "nodebuffer" }), "xxe.pptx").expect(201);
    const row = await settle(admin, res.body.id);
    expect(row.status).toBe("failed");
    expect(row.error).toContain("xavfli");
  }, 60_000);

  it("fayl yoʻli chiqib ketmaydi", async () => {
    const user = await client(env, "oddiy");
    await user.get("/api/templates/..%2F..%2Fx/asset/a.png").expect(404);
    await user.get("/api/templates/abc/asset/..%2F..%2Fpackage.json").expect(404);
    await user.get("/api/templates/abc/preview/preview-9.jpg").expect(404);
  });
});

describe("Shrift moslashtirish jadvali", () => {
  it("nostandart shriftlar standartga, standartlar oʻzgarmaydi", () => {
    expect(mapFont("Poppins Bold", "head")).toBe("Century Gothic");
    expect(mapFont("Montserrat", "body")).toBe("Century Gothic");
    expect(mapFont("Arial", "body")).toBe("Arial");
    expect(mapFont("Playfair Display", "head")).toBe("Georgia");
    expect(mapFont("Noma'lum Serif Font", "body")).toBe("Cambria");
    expect(mapFont("Qandaydir Font", "head")).toBe("Trebuchet MS");
    expect(mapFont("", "body")).toBe("Calibri");
  });

  it("ichki shablonlar sukut boʻyicha ikkala darajada; admin darajani oʻzgartiradi", async () => {
    const admin = await client(env);
    const me = await rich();
    const rows = await list(admin);
    expect(rows.length).toBe(PREMIUM_THEMES.length);
    expect(rows.every((t) => t.builtin && t.tier === "both")).toBe(true);
    const ids = async (tier: string) => ((await me.get(`/api/templates?tier=${tier}`).expect(200)).body.items as { id: string }[]).map((t) => t.id);
    expect(await ids("standard")).toHaveLength(rows.length);
    expect(await ids("premium")).toHaveLength(rows.length);

    const first = rows[0]!;
    await admin.patch(`/api/admin/templates/${first.id}`).send({ tier: "premium" }).expect(200);
    expect(await ids("standard")).not.toContain(first.slug);
    expect(await ids("premium")).toContain(first.slug);
    const std = { language: "uz", topic: "Suv", refine: "no", subject: "E", teacher: "N", planMode: "none", tier: "standard", density: "short", slides: 8, chapters: 4, template: first.slug };
    await me.post("/api/jobs").send({ service: "presentation", answers: std, requestKey: "tier-key-0001" }).expect(400);
    await admin.patch(`/api/admin/templates/${first.id}`).send({ tier: "standard" }).expect(200);
    expect(await ids("premium")).not.toContain(first.slug);
    expect(await ids("standard")).toContain(first.slug);
    await admin.patch(`/api/admin/templates/${first.id}`).send({ tier: "yoq" }).expect(400);
  }, 60_000);

  it("daraja uchun yoqilgan shablon qolmasa: wizardda tez orada (tiers=false), ish yaratilmaydi", async () => {
    const admin = await client(env);
    const me = await rich();
    const rows = await list(admin);
    expect((await me.get("/api/templates/tiers").expect(200)).body).toEqual({ standard: true, premium: true });
    for (const t of rows) await admin.patch(`/api/admin/templates/${t.id}`).send({ tier: "premium" }).expect(200);
    expect((await me.get("/api/templates/tiers").expect(200)).body).toEqual({ standard: false, premium: true });
    const std = { language: "uz", topic: "Suv", refine: "no", subject: "E", teacher: "N", planMode: "none", tier: "standard", density: "short", slides: 8, chapters: 4, template: "random" };
    const res = await me.post("/api/jobs").send({ service: "presentation", answers: std, requestKey: "tier-key-0002" }).expect(400);
    expect(res.body.error).toBe("service_unavailable");
    for (const t of rows) await admin.patch(`/api/admin/templates/${t.id}`).send({ enabled: false }).expect(200);
    expect((await me.get("/api/templates/tiers").expect(200)).body).toEqual({ standard: false, premium: false });
    expect((await me.post("/api/jobs").send({ service: "presentation", answers: { ...std, tier: "premium" }, requestKey: "tier-key-0003" }).expect(400)).body.error).toBe("service_unavailable");
  }, 90_000);

  it("eski (olib tashlangan) Standart shablon: qatori tozalanadi, eski taqdimot xatosiz chiziladi", async () => {
    const admin = await client(env);
    await db.template.create({ data: { slug: "zumrad", name: "Zumrad", tier: "standard", status: "ready", enabled: true, builtin: true, position: 0 } });
    expect((await list(admin)).map((t) => t.slug)).not.toContain("zumrad");
    expect(await db.template.count({ where: { slug: "zumrad" } })).toBe(0);
    const buffer = await buildPptx({ title: "Eski", theme: "zumrad", slides: [SAMPLE_SLIDES[0]!, SAMPLE_SLIDES[2]!] }, new Map());
    expect(Object.keys((await JSZip.loadAsync(buffer)).files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))).toHaveLength(2);
  });
});
