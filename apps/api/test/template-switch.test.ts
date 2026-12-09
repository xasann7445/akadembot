import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import JSZip from "jszip";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { deckWarnings, type TypedDeck } from "@akadembot/shared";
import { createProvider } from "../src/ai/index.js";
import { processNextJob } from "../src/jobs/worker.js";
import { addTemplate, confirmDeck } from "./template-fixture.js";
import { client, db, download, resetDb, testEnv } from "./helpers.js";

// PDF LibreOffice dan yasaladi: qaysi .pptx berilganini yozib olamiz (LibreOffice testda yoʻq).
const converted: Buffer[] = [];
vi.mock("../src/documents/pdf.js", () => ({
  findSoffice: (p?: string) => p ?? null,
  toPdf: async (_soffice: string, input: string) => {
    converted.push(readFileSync(input));
    return Buffer.from("%PDF-1.4 test");
  },
}));

const soffice = path.join(tmpdir(), "akadembot-soffice-switch");
writeFileSync(soffice, "");
const env = testEnv({ SOFFICE_PATH: soffice });
const deps = { db, env, ai: createProvider(env) };
beforeEach(() => {
  converted.length = 0;
  return resetDb();
});
afterAll(() => db.$disconnect());

const answers = (template: string) => ({ language: "uz", topic: "Suv resurslari", refine: "no", subject: "Ekologiya", teacher: "N. Rahimova", planMode: "ai", chapters: 4, density: "short", template, slides: 10 });
const mtime = (file: string) => statSync(file).mtimeMs;
const previewFile = (id: string, n = 1) => path.join(env.FILES_DIR, "templates", id, "previews", `preview-${n}.jpg`);

/** Ikki shablon va birinchisi bilan tayyor taqdimot */
async function setup() {
  const user = await client(env);
  const a = await addTemplate(env, { name: "Birinchi", colors: ["0B3D2E", "F4F1EA"] });
  const b = await addTemplate(env, { name: "Ikkinchi", colors: ["1B2A6B", "FFFFFF"] });
  const job = (await user.post("/api/jobs").send({ service: "presentation", answers: answers(a.slug), requestKey: "switch-key-0001" }).expect(201)).body;
  await processNextJob(deps);
  // Matn tayyor, shablon tasdiqlanadi (birinchisi) — shundan keyin almashtirish sinaladi
  await confirmDeck(user, job.id, a.slug);
  const done = (await user.get(`/api/jobs/${job.id}`).expect(200)).body;
  expect(done.status).toBe("done");
  return { user, a, b, job: done };
}

describe("namuna rasmlar keshi", () => {
  it("shablon saqlanganda bir marta yasaladi; soʻrovlarda qayta chizilmaydi; dizayn oʻzgarsa yangilanadi", async () => {
    const admin = await client(env);
    const a = await addTemplate(env, { name: "Birinchi" });
    for (const n of [1, 2, 3]) expect(existsSync(previewFile(a.id, n))).toBe(true);
    const before = mtime(previewFile(a.id));
    const list = (await admin.get("/api/templates").expect(200)).body.items as { id: string; previews: string[] }[];
    const url = list.find((t) => t.id === a.slug)!.previews[0]!;
    const img = await download(admin.get(url.split("?")[0]!));
    expect(img.subarray(0, 2).toString("hex")).toBe("ffd8");
    await admin.get(url.split("?")[0]!).expect(200);
    expect(mtime(previewFile(a.id))).toBe(before);

    await new Promise((r) => setTimeout(r, 30));
    await admin.put(`/api/admin/templates/${a.id}/design`).send({ colors: { cover: { title: "FF0000" } }, accent: "00AA55" }).expect(200);
    expect(mtime(previewFile(a.id))).toBeGreaterThan(before);
    const after = (await admin.get("/api/templates").expect(200)).body.items as { id: string; previews: string[] }[];
    expect(after.find((t) => t.id === a.slug)!.previews[0]).not.toBe(url);
    // Saqlash bilan bogʻliq boʻlmagan soʻrov (yoqish/oʻchirish ham) rasmni qayta yasamaydi
    const saved = mtime(previewFile(a.id));
    await admin.get("/api/templates").expect(200);
    expect(mtime(previewFile(a.id))).toBe(saved);
  });
});

describe("shablon dizayni (tayyorlanayotgan ish uchun)", () => {
  it("yoqilgan hammaga; nofaol faqat uni ishlatganga; oʻchirilgan — 404", async () => {
    const { user, a } = await setup();
    const stranger = await client(env, "begona");
    const admin = await client(env);
    const hidden = await addTemplate(env, { name: "Yashirin", enabled: false });
    expect((await stranger.get(`/api/templates/${a.slug}/theme`).expect(200)).body.id).toBe(a.slug);
    await stranger.get(`/api/templates/${hidden.slug}/theme`).expect(404);
    await admin.patch(`/api/admin/templates/${a.id}`).send({ enabled: false }).expect(200);
    await stranger.get(`/api/templates/${a.slug}/theme`).expect(404);
    expect((await user.get(`/api/templates/${a.slug}/theme`).expect(200)).body.id).toBe(a.slug);
    await admin.delete(`/api/admin/templates/${a.id}`).expect(200);
    await user.get(`/api/templates/${a.slug}/theme`).expect(404);
  });
});

describe("tayyor taqdimotda shablonni almashtirish", () => {
  it("matn oʻzgarmaydi, AI chaqirilmaydi, pul yechilmaydi; fayl yangisi bilan almashadi, PDF yangidan yasaladi", async () => {
    const { user, a, b, job } = await setup();
    const oldFile = job.files.find((f: { kind: string }) => f.kind === "PPTX");
    const oldPptx = await download(user.get(`/api/files/${oldFile.id}`));
    await user.post(`/api/jobs/${job.id}/pdf`).expect(200);
    const oldRow = await db.generatedFile.findFirstOrThrow({ where: { jobId: job.id, kind: "PPTX" } });
    const usage = await db.apiUsage.count();
    const ledger = await db.ledgerEntry.count();
    const balance = await db.user.findUniqueOrThrow({ where: { id: user.id } });

    const switched = (await user.post(`/api/jobs/${job.id}/template`).send({ template: b.slug }).expect(200)).body;
    expect(switched.input.template).toBe(b.slug);
    expect(switched.result.theme).toBe(b.slug);
    expect(switched.result.themeData.id).toBe(b.slug);
    expect(switched.result.slides).toEqual(job.result.slides);
    expect(switched.title).toBe(job.title);
    expect(await db.apiUsage.count()).toBe(usage);
    expect(await db.ledgerEntry.count()).toBe(ledger);
    const after = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    expect([after.realBalance, after.bonusBalance]).toEqual([balance.realBalance, balance.bonusBalance]);

    // Fayl: bitta PPTX (yangisi), eskisi diskdan oʻchgan, eskirgan PDF yoʻq
    const files = await db.generatedFile.findMany({ where: { jobId: job.id } });
    expect(files.map((f) => f.kind)).toEqual(["PPTX"]);
    expect(files[0]!.id).toBe(oldRow.id);
    expect(files[0]!.storagePath).not.toBe(oldRow.storagePath);
    expect(existsSync(path.join(env.FILES_DIR, oldRow.storagePath))).toBe(false);
    const newPptx = await download(user.get(`/api/files/${oldFile.id}`));
    expect(newPptx.equals(oldPptx)).toBe(false);
    const bg = async (buf: Buffer) => (await (await JSZip.loadAsync(buf)).file("ppt/slides/slide1.xml")!.async("string")).match(/<p:bg>[\s\S]*?val="([0-9A-F]{6})"/)?.[1];
    expect(await bg(oldPptx)).toBe("0B3D2E");
    expect(await bg(newPptx)).toBe("1B2A6B");
    // PDF qayta soʻralsa — yangi .pptx dan
    expect((await user.post(`/api/jobs/${job.id}/pdf`).expect(200)).body.files.map((f: { kind: string }) => f.kind).sort()).toEqual(["PDF", "PPTX"]);
    expect(converted.at(-1)!.equals(newPptx)).toBe(true);

    // Orqaga qaytish ham ishlaydi; roʻyxatda ish yangi shablon bilan hisoblanadi
    const back = (await user.post(`/api/jobs/${job.id}/template`).send({ template: a.slug }).expect(200)).body;
    expect(back.result.theme).toBe(a.slug);
    expect(await bg(await download(user.get(`/api/files/${oldFile.id}`)))).toBe("0B3D2E");
  });

  it("rad etiladi: nofaol, oʻchirilgan, yoʻq shablon; begona ish; tayyor boʻlmagan ish", async () => {
    const { user, a, b, job } = await setup();
    const admin = await client(env);
    const stranger = await client(env, "begona");
    await stranger.post(`/api/jobs/${job.id}/template`).send({ template: b.slug }).expect(404);
    await user.post(`/api/jobs/${job.id}/template`).send({ template: "yoq-shablon" }).expect(409);
    await user.post(`/api/jobs/${job.id}/template`).send({}).expect(400);
    await admin.patch(`/api/admin/templates/${b.id}`).send({ enabled: false }).expect(200);
    expect((await user.post(`/api/jobs/${job.id}/template`).send({ template: b.slug }).expect(409)).body.error).toBe("template_unavailable");
    await admin.delete(`/api/admin/templates/${b.id}`).expect(200);
    expect((await user.post(`/api/jobs/${job.id}/template`).send({ template: b.slug }).expect(409)).body.error).toBe("template_unavailable");
    // Rad etilganda hech narsa oʻzgarmagan
    const same = (await user.get(`/api/jobs/${job.id}`).expect(200)).body;
    expect(same.result.theme).toBe(a.slug);
    // Tayyor boʻlmagan (jarayondagi) ish
    const c = await addTemplate(env, { name: "Uchinchi" });
    await db.job.update({ where: { id: job.id }, data: { status: "PROCESSING" } });
    expect((await user.post(`/api/jobs/${job.id}/template`).send({ template: c.slug }).expect(409)).body.error).toBe("job_active");
  });

  it("hududga sigʻmagan matn: kichik hududli shablonga almashtirilsa slayd ogohlantiriladi", async () => {
    const { user, b, job } = await setup();
    const admin = await client(env);
    const roomy = deckWarnings(job.result as TypedDeck);
    await admin.put(`/api/admin/templates/${b.id}/design`).send({ safe: { x: 30, y: 30, w: 45, h: 45 } }).expect(200);
    const switched = (await user.post(`/api/jobs/${job.id}/template`).send({ template: b.slug }).expect(200)).body;
    const tight = deckWarnings(switched.result as TypedDeck);
    expect(tight.length).toBeGreaterThan(roomy.length);
    expect(tight.every((w) => w.index >= 0 && w.index < switched.result.slides.length && w.warnings.length > 0)).toBe(true);
  });
});

describe("shablon oʻchirilsa yoki nofaol qilinsa mavjud taqdimot buzilmaydi", () => {
  it("nofaol: dizayn, rasm va fayllar joyida; oʻchirilgan: fayllar joyida, dizayn neytral", async () => {
    const { user, a, job } = await setup();
    const admin = await client(env);
    const file = job.files.find((f: { kind: string }) => f.kind === "PPTX");
    const pptx = await download(user.get(`/api/files/${file.id}`));

    await admin.patch(`/api/admin/templates/${a.id}`).send({ enabled: false }).expect(200);
    const inactive = (await user.get(`/api/jobs/${job.id}`).expect(200)).body;
    expect(inactive.result.themeData.id).toBe(a.slug);
    await user.get(`/api/templates/${a.id}/preview/preview-1.jpg`).expect(200);
    expect((await download(user.get(`/api/files/${file.id}`))).equals(pptx)).toBe(true);
    await user.post(`/api/jobs/${job.id}/pdf`).expect(200);

    await admin.delete(`/api/admin/templates/${a.id}`).expect(200);
    const deleted = (await user.get(`/api/jobs/${job.id}`).expect(200)).body;
    expect(deleted.status).toBe("done");
    expect(deleted.result.slides).toEqual(job.result.slides);
    expect(deleted.result.themeData).toBeUndefined();
    expect((await download(user.get(`/api/files/${file.id}`))).equals(pptx)).toBe(true);
    expect((await user.get(`/api/jobs/${job.id}`).expect(200)).body.files.map((f: { kind: string }) => f.kind).sort()).toEqual(["PDF", "PPTX"]);
  });

  it("almashtirilgan taqdimot: eski shablon oʻchirilsa tegmaydi, yangisi oʻchirilsa neytral boʻladi", async () => {
    const { user, a, b, job } = await setup();
    const admin = await client(env);
    await user.post(`/api/jobs/${job.id}/template`).send({ template: b.slug }).expect(200);
    await admin.delete(`/api/admin/templates/${a.id}`).expect(200);
    expect((await user.get(`/api/jobs/${job.id}`).expect(200)).body.result.themeData.id).toBe(b.slug);
    await admin.delete(`/api/admin/templates/${b.id}`).expect(200);
    expect((await user.get(`/api/jobs/${job.id}`).expect(200)).body.result.themeData).toBeUndefined();
  });
});
