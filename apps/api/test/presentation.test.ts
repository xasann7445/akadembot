import JSZip from "jszip";
import { DECK_LAYOUTS, defaultAnswers, visibleSteps, DEFAULT_SETTINGS, FALLBACK_THEME, SAMPLE_SLIDES, calcPrice, layoutSlide, presentationWizard, renderDeckSlide, validateAnswers, type TypedDeck, type TypedSlide } from "@akadembot/shared";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createProvider } from "../src/ai/index.js";
import { buildPptx, imageSize } from "../src/documents/pptx.js";
import { processNextJob } from "../src/jobs/worker.js";
import { addTemplate, confirmDeck, importedTheme, TEST_THEMES } from "./template-fixture.js";
import { client, db, download, resetDb, testEnv } from "./helpers.js";

const env = testEnv({ SOFFICE_PATH: "/yoq/soffice" });
const deps = { db, env, ai: createProvider(env) };
beforeEach(resetDb);
afterAll(() => db.$disconnect());

const answers = (extra: object = {}) => ({
  language: "uz",
  topic: "Suv resurslarini tejash",
  refine: "no",
  subject: "Ekologiya",
  teacher: "N. Rahimova",
  planMode: "ai",
  chapters: 4,
  density: "short",
  template: "random",
  slides: 12,
  ...extra,
});

async function generate(extra: object = {}) {
  const me = await client(env);
  await addTemplate(env);
  const job = (await me.post("/api/jobs").send({ service: "presentation", answers: answers(extra), requestKey: "deck-key-0001" }).expect(201)).body;
  await processNextJob(deps);
  // Shablon matn tayyor boʻlgach tasdiqlanadi (birinchi faol shablon)
  await confirmDeck(me, job.id);
  return { me, job: (await me.get(`/api/jobs/${job.id}`).expect(200)).body };
}

const slideFiles = (zip: JSZip) => Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n));

describe("taqdimot", () => {
  it.each([8, 30])("%i sahifali .pptx yasaydi", async (count) => {
    const { me, job } = await generate({ slides: count });
    expect(job.status).toBe("done");
    expect(job.result.version).toBe(2);
    expect(job.result.slides).toHaveLength(count);
    const kinds = (job.result.slides as TypedSlide[]).map((s) => s.kind);
    expect(kinds[0]).toBe("title");
    expect(kinds[1]).toBe("plan");
    expect(kinds.at(-2)).toBe("summary");
    expect(kinds.at(-1)).toBe("thanks");
    // Bir tur ketma-ket takrorlanmaydi
    expect(kinds.some((k, i) => i > 0 && k === kinds[i - 1])).toBe(false);
    // Dizayn admin yuklagan shablondan va natijaga yoziladi (shablon keyin oʻchsa ham ochiladi).
    expect(job.result.theme).toBe("test-shablon");
    expect(job.result.themeData?.id).toBe("test-shablon");
    expect(job.pdfAvailable).toBe(false);

    const zip = await JSZip.loadAsync(await download(me.get(`/api/files/${job.files[0].id}`)));
    expect(slideFiles(zip)).toHaveLength(count);
    const first = await zip.file("ppt/slides/slide1.xml")!.async("string");
    expect(first).toContain("N. Rahimova");
    expect(Object.keys(zip.files).some((n) => n.startsWith("ppt/media/"))).toBe(true);
  });

  it("taqdimotda rasm yoʻq: slaydlarda rasm maydoni, rasm fayli va rasm shakli boʻlmaydi", async () => {
    const { me, job } = await generate({ slides: 12 });
    const deck = job.result as TypedDeck;
    for (const i of deck.slides.keys()) expect(renderDeckSlide(deck, i).elements.some((e) => e.kind === "image")).toBe(false);
    expect(JSON.stringify(deck)).not.toMatch(/imageQuery|"image"/);
    const zip = await JSZip.loadAsync(await download(me.get(`/api/files/${job.files[0].id}`)));
    // Slayd XML laridagi rasmlar faqat shablon bezagi; rasm "nom" va "AI soʻrovi" yoʻq.
    const xml = (await Promise.all(slideFiles(zip).map((f) => zip.file(f)!.async("string")))).join("");
    expect(xml).not.toMatch(/{{|}}/);
  });

  it("Rejasiz (standart): reja slaydi yoʻq, sahifa soni oʻzgarmaydi", async () => {
    const wizardDefault = defaultAnswers(presentationWizard);
    expect(wizardDefault.planMode).toBe("none");
    expect(visibleSteps(presentationWizard, wizardDefault).map((s) => s.id)).not.toContain("chapters");
    expect(visibleSteps(presentationWizard, { ...wizardDefault, planMode: "ai" }).map((s) => s.id)).toContain("chapters");
    await addTemplate(env);
    // Eski mijozdan kelgan `tier` javobi eʼtiborsiz qoldiriladi.
    for (const [n, extra] of [{ planMode: "none", slides: 10 }, { planMode: "none", slides: 10, tier: "premium", premiumTemplate: "random" }].entries()) {
      const me = await client(env, `rejasiz-${n}`);
      await db.user.update({ where: { id: me.id }, data: { realBalance: 20_000 } });
      const created = (await me.post("/api/jobs").send({ service: "presentation", answers: answers(extra), requestKey: `plan-key-${n}0001` }).expect(201)).body;
      expect((await db.job.findUniqueOrThrow({ where: { id: created.id } })).input).not.toHaveProperty("tier");
      await processNextJob(deps);
      const job = (await me.get(`/api/jobs/${created.id}`).expect(200)).body;
      const kinds = (job.result.slides as TypedSlide[]).map((x) => x.kind);
      expect(kinds).toHaveLength(10);
      expect(kinds).not.toContain("plan");
      expect(kinds[0]).toBe("title");
      expect(kinds.at(-1)).toBe("thanks");
      expect(kinds.at(-2)).toBe("summary");
    }
  });

  it("AI tuzsin: reja slaydi bor, jami sahifa soni oʻzgarmaydi", async () => {
    const { job } = await generate({ planMode: "ai", slides: 10 });
    const kinds = (job.result.slides as TypedSlide[]).map((x) => x.kind);
    expect(kinds).toHaveLength(10);
    expect(kinds[1]).toBe("plan");
  });

  it("foydalanuvchi rejasi reja slaydiga tushadi", async () => {
    const { job } = await generate({ planMode: "manual", planText: "1. Kirish\n2. Muammo\n3. Yechim" });
    expect(job.result.slides[1].data.items).toEqual(["Kirish", "Muammo", "Yechim"]);
  });

  it("LibreOffice boʻlmasa PDF yoʻli yopiq", async () => {
    const { me, job } = await generate();
    const res = await me.post(`/api/jobs/${job.id}/pdf`).expect(503);
    expect(res.body.error).toBe("pdf_unavailable");
  });

  it("har bir shablon (va zaxira dizayn) barcha maketlarni chiza oladi", async () => {
    const layouts = DECK_LAYOUTS;
    for (const theme of [...TEST_THEMES, await importedTheme(), FALLBACK_THEME]) {
      const slides = layouts.map((layout) => ({ ...SAMPLE_SLIDES[2]!, layout }));
      const buffer = await buildPptx({ title: "T", theme: theme.id, themeData: theme, slides }, new Map());
      expect(slideFiles(await JSZip.loadAsync(buffer))).toHaveLength(layouts.length);
      slides.forEach((slide, i) => {
        for (const el of layoutSlide(slide, theme, i).elements) {
          expect(el.w).toBeGreaterThan(0);
          expect(el.h).toBeGreaterThan(0);
        }
      });
    }
  });

  it("imageSize JPEG va PNG oʻlchamini oʻqiydi (eski ishlar uchun)", () => {
    const png = Buffer.alloc(24);
    png.writeUInt32BE(0x89504e47, 0);
    png.writeUInt32BE(300, 16);
    png.writeUInt32BE(200, 20);
    expect(imageSize(png)).toEqual({ w: 300, h: 200 });
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0x01, 0x90, 0x02, 0x58, 3, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(imageSize(jpg)).toEqual({ w: 600, h: 400 });
    expect(imageSize(Buffer.from("matn"))).toBeNull();
  });

describe("bitta taqdimot turi", () => {
  const rich = async (extra: object = {}, key = "one-key-0001") => {
    const me = await client(env);
    await db.user.update({ where: { id: me.id }, data: { realBalance: 20_000 } });
    const job = (await me.post("/api/jobs").send({ service: "presentation", answers: answers(extra), requestKey: key }).expect(201)).body;
    return { me, job };
  };

  it("wizardda tarif qadami yoʻq, narx bitta (boshlangʻich 3 000) va admin sozlamasidan", async () => {
    expect(presentationWizard.steps.map((s) => s.id)).not.toContain("tier");
    expect(presentationWizard.steps.map((s) => s.id)).not.toContain("premiumTemplate");
    expect(JSON.stringify(presentationWizard)).not.toMatch(/Premium|Standart|Standard/);
    expect(validateAnswers(presentationWizard, answers()).ok).toBe(true);
    expect(DEFAULT_SETTINGS["price.presentation"]).toBe(3000);
    expect(calcPrice("presentation", { tier: "premium" }, { ...DEFAULT_SETTINGS })).toBe(3000);
    expect(calcPrice("presentation", {}, { ...DEFAULT_SETTINGS, "price.presentation": 4500 })).toBe(4500);

    const admin = await client(env);
    await admin.put("/api/admin/settings").send({ values: { "price.presentation": 4500 } }).expect(200);
    await addTemplate(env);
    const me = await client(env, "narx");
    await db.user.update({ where: { id: me.id }, data: { realBalance: 20_000 } });
    const job = (await me.post("/api/jobs").send({ service: "presentation", answers: answers(), requestKey: "price-key-001" }).expect(201)).body;
    expect((await db.job.findUniqueOrThrow({ where: { id: job.id } })).price).toBe(4500);
  });

  it("bonus balans bilan ham toʻlanadi", async () => {
    await addTemplate(env);
    const me = await client(env);
    await db.user.update({ where: { id: me.id }, data: { realBalance: 0, bonusBalance: 50_000 } });
    const job = (await me.post("/api/jobs").send({ service: "presentation", answers: answers(), requestKey: "bonus-key-001" }).expect(201)).body;
    const row = await db.job.findUniqueOrThrow({ where: { id: job.id } });
    expect([row.price, row.paidReal, row.paidBonus]).toEqual([3000, 0, 3000]);
  });

  it("turli slayd turlari, rasmsiz, har slaydda maʼruzachi izohi", async () => {
    await addTemplate(env);
    const { me, job: created } = await rich({ slides: 16, density: "short" });
    await processNextJob(deps);
    await confirmDeck(me, created.id);
    const job = (await me.get(`/api/jobs/${created.id}`).expect(200)).body;
    expect(job.status).toBe("done");
    const result = job.result as TypedDeck;
    expect(new Set(result.slides.map((x) => x.kind)).size).toBeGreaterThanOrEqual(10);
    expect(result.slides.slice(2, -2).every((x) => (x.notes ?? "").length > 10)).toBe(true);
    const zip = await JSZip.loadAsync(await download(me.get(`/api/files/${job.files[0].id}`)));
    expect(slideFiles(zip)).toHaveLength(16);
  });

  it("shablon wizardda tanlanmaydi; matn tayyor boʻlgach tanlanadi: yoʻq yoki yashirin shablon qabul qilinmaydi; nomi ish javobiga yoziladi", async () => {
    await addTemplate(env, { name: "Birinchi" });
    await addTemplate(env, { name: "Ikkinchi", colors: ["222222", "FAFAFA"] });
    await addTemplate(env, { name: "Yashirin", enabled: false });
    const { me, job: created } = await rich();
    // javobda shablon boʻlsa ham e'tiborga olinmaydi: wizardda bunday qadam yoʻq
    expect((await db.job.findUniqueOrThrow({ where: { id: created.id } })).input).not.toHaveProperty("template");
    await processNextJob(deps);
    // Birinchi koʻrinish: birinchi faol shablon
    expect((await me.get(`/api/jobs/${created.id}`).expect(200)).body.result.theme).toBe("birinchi");
    expect(((await me.get(`/api/jobs/${created.id}/templates`).expect(200)).body.items as { id: string }[]).map((t) => t.id)).toEqual(["birinchi", "ikkinchi"]);
    for (const slug of ["zumrad", "yashirin", "biology"]) {
      expect((await me.post(`/api/jobs/${created.id}/confirm`).send({ template: slug }).expect(409)).body.error).toBe("template_unavailable");
    }
    await confirmDeck(me, created.id, "ikkinchi");
    expect((await db.job.findUniqueOrThrow({ where: { id: created.id } })).input).toMatchObject({ template: "ikkinchi", templateName: "Ikkinchi" });
    expect((await me.get("/api/templates").expect(200)).body.items.map((t: { id: string }) => t.id)).toEqual(["birinchi", "ikkinchi"]);
  });

  it("shablon yoʻq: neytral dizayn bilan matn yoziladi, fayl esa shablon tasdiqlangandan keyin", async () => {
    const me = await client(env);
    expect((await me.get("/api/templates/available").expect(200)).body).toEqual({ available: false });
    expect((await me.get("/api/templates").expect(200)).body.items).toEqual([]);
    // Shablon yoʻq ham ish yaratiladi: birinchi koʻrinish neytral dizaynda, shablon keyin tanlanadi
    await db.user.update({ where: { id: me.id }, data: { realBalance: 20_000 } });
    const res = await me.post("/api/jobs").send({ service: "presentation", answers: answers(), requestKey: "none-key-0001" }).expect(201);
    expect(await db.job.count()).toBe(1);
    await processNextJob(deps);
    const got = (await me.get(`/api/jobs/${res.body.id}`).expect(200)).body;
    expect(got.status).toBe("done");
    expect(got.result.themeData).toBeUndefined();
    expect(got.files).toEqual([]);
    await addTemplate(env, { enabled: false });
    expect((await me.get("/api/templates/available").expect(200)).body).toEqual({ available: false });
    await addTemplate(env, { name: "Yoqilgan" });
    expect((await me.get("/api/templates/available").expect(200)).body).toEqual({ available: true });
  });

  it("eski taqdimot (avvalgi ichki shablon, Premium tarif) ochiladi va fayli yuklanadi", async () => {
    const me = await client(env);
    const deck: TypedDeck = { version: 2, title: "Eski", theme: "biology", slides: [{ kind: "title", data: { title: "Eski taqdimot" } }, { kind: "thanks", data: { title: "Rahmat!" } }] };
    const job = await db.job.create({
      data: { userId: me.id, service: "presentation", title: "Eski", status: "DONE", progress: 100, chargeState: "CAPTURED", price: 6000, paidReal: 6000, input: { ...answers(), tier: "premium", premiumTemplate: "biology", template: "biology" }, result: deck as never, finishedAt: new Date() },
    });
    const storagePath = path.posix.join("old", "eski.pptx");
    mkdirSync(path.join(env.FILES_DIR, "old"), { recursive: true });
    const file = await buildPptx(deck);
    writeFileSync(path.join(env.FILES_DIR, storagePath), file);
    await db.generatedFile.create({ data: { jobId: job.id, userId: me.id, kind: "PPTX", name: "eski.pptx", storagePath, size: file.length } });

    const got = (await me.get(`/api/jobs/${job.id}`).expect(200)).body;
    expect(got.status).toBe("done");
    // Dizayn endi yoʻq: neytral dizayn bilan chiziladi
    expect(renderDeckSlide(got.result as TypedDeck, 0).elements.length).toBeGreaterThan(0);
    expect((await download(me.get(`/api/files/${got.files[0].id}`))).length).toBe(file.length);
    expect((await me.get("/api/jobs").expect(200)).body.jobs.some((j: { id: string }) => j.id === job.id)).toBe(true);
  });
});
});
