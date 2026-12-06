import JSZip from "jszip";
import { DECK_LAYOUTS, defaultAnswers, visibleSteps, DEFAULT_SETTINGS, FALLBACK_THEME, PREMIUM_LAYOUTS, PREMIUM_THEMES, SAMPLE_SLIDES, calcPrice, layoutSlide, presentationWizard, validateAnswers, type SlideData } from "@akadembot/shared";
import { existsSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createProvider } from "../src/ai/index.js";
import { PREMIUM_ASSETS, buildPptx, imageSize } from "../src/documents/pptx.js";
import { pexelsImage } from "../src/images/pexels.js";
import { pixabayImage } from "../src/images/pixabay.js";
import { stockImage } from "../src/images/provider.js";
import { processNextJob } from "../src/jobs/worker.js";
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
  tier: "standard",
  chapters: 4,
  density: "short",
  template: "random",
  slides: 12,
  ...extra,
});

async function generate(extra: object = {}) {
  const me = await client(env);
  const job = (await me.post("/api/jobs").send({ service: "presentation", answers: answers(extra), requestKey: "deck-key-0001" }).expect(201)).body;
  await processNextJob(deps);
  return { me, job: (await me.get(`/api/jobs/${job.id}`).expect(200)).body };
}

const slideFiles = (zip: JSZip) => Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n));

describe("taqdimot", () => {
  it.each([8, 30])("%i sahifali .pptx yasaydi", async (count) => {
    const { me, job } = await generate({ slides: count });
    expect(job.status).toBe("done");
    expect(job.result.slides).toHaveLength(count);
    expect(job.result.slides[0].layout).toBe("title");
    expect(job.result.slides[1].layout).toBe("agenda");
    expect(job.result.slides.at(-2).layout).toBe("conclusion");
    expect(job.result.slides.at(-1).layout).toBe("thanks");
    expect(PREMIUM_THEMES.map((t) => t.id)).toContain(job.result.theme);
    expect(job.pdfAvailable).toBe(false);

    const zip = await JSZip.loadAsync(await download(me.get(`/api/files/${job.files[0].id}`)));
    expect(slideFiles(zip)).toHaveLength(count);
    const first = await zip.file("ppt/slides/slide1.xml")!.async("string");
    expect(first).toContain("N. Rahimova");
    expect(Object.keys(zip.files).some((n) => n.startsWith("ppt/media/"))).toBe(true);
  });

  it("rasmni faqat egasiga beradi, notoʻgʻri nomni rad etadi", async () => {
    const { me, job } = await generate();
    const slide = job.result.slides.find((s: { image?: string }) => s.image);
    const image = await download(me.get(`/api/jobs/${job.id}/images/${slide.image}`));
    expect(image.subarray(1, 4).toString()).toBe("PNG");
    await me.get(`/api/jobs/${job.id}/images/..%2F..%2Fsecret.png`).expect(404);
    const other = await client(env, "begona");
    await other.get(`/api/jobs/${job.id}/images/${slide.image}`).expect(404);
  });

  it("Rejasiz (standart): reja slaydi yoʻq, sahifa soni oʻzgarmaydi", async () => {
    const wizardDefault = defaultAnswers(presentationWizard);
    expect(wizardDefault.planMode).toBe("none");
    expect(visibleSteps(presentationWizard, wizardDefault).map((s) => s.id)).not.toContain("chapters");
    expect(visibleSteps(presentationWizard, { ...wizardDefault, planMode: "ai" }).map((s) => s.id)).toContain("chapters");
    for (const extra of [{ planMode: "none", slides: 10 }, { planMode: "none", slides: 10, tier: "premium", premiumTemplate: "random" }]) {
      const me = await client(env, `rejasiz-${"tier" in extra ? "p" : "s"}`);
      await db.user.update({ where: { id: me.id }, data: { realBalance: 20_000 } });
      const created = (await me.post("/api/jobs").send({ service: "presentation", answers: answers(extra), requestKey: `plan-key-${"tier" in extra ? "p" : "s"}001` }).expect(201)).body;
      await processNextJob(deps);
      const job = (await me.get(`/api/jobs/${created.id}`).expect(200)).body;
      const layouts = (job.result.slides as SlideData[]).map((x) => x.layout);
      expect(layouts).toHaveLength(10);
      expect(layouts).not.toContain("agenda");
      expect(layouts[0]).toBe("title");
      expect(layouts.at(-1)).toBe("thanks");
      expect(layouts.at(-2)).toBe("conclusion");
    }
  });

  it("AI tuzsin: reja slaydi bor, jami sahifa soni oʻzgarmaydi", async () => {
    const { job } = await generate({ planMode: "ai", slides: 10 });
    const layouts = (job.result.slides as SlideData[]).map((x) => x.layout);
    expect(layouts).toHaveLength(10);
    expect(layouts[1]).toBe("agenda");
  });

  it("foydalanuvchi rejasi reja slaydiga tushadi", async () => {
    const { job } = await generate({ planMode: "manual", planText: "1. Kirish\n2. Muammo\n3. Yechim" });
    expect(job.result.slides[1].bullets).toEqual(["Kirish", "Muammo", "Yechim"]);
  });

  it("LibreOffice boʻlmasa PDF yoʻli yopiq", async () => {
    const { me, job } = await generate();
    const res = await me.post(`/api/jobs/${job.id}/pdf`).expect(503);
    expect(res.body.error).toBe("pdf_unavailable");
  });

  it("har bir shablon (va zaxira dizayn) barcha maketlarni chiza oladi", async () => {
    const layouts = DECK_LAYOUTS;
    for (const theme of [...PREMIUM_THEMES, FALLBACK_THEME]) {
      const slides = layouts.map((layout) => ({ ...SAMPLE_SLIDES[2]!, layout }));
      const buffer = await buildPptx({ title: "T", theme: theme.id, slides }, new Map());
      expect(slideFiles(await JSZip.loadAsync(buffer))).toHaveLength(layouts.length);
      slides.forEach((slide, i) => {
        for (const el of layoutSlide(slide, theme, i).elements) {
          expect(el.w).toBeGreaterThan(0);
          expect(el.h).toBeGreaterThan(0);
        }
      });
    }
  });

  it("Pexels xatosi yoki begona manzil boʻlsa null qaytaradi", async () => {
    const fail = (async () => new Response("no", { status: 500 })) as typeof fetch;
    expect(await pexelsImage("k", "water", 0, fail)).toBeNull();
    const foreign = (async () => Response.json({ photos: [{ src: { original: "https://evil.example/x.jpg" } }] })) as typeof fetch;
    expect(await pexelsImage("k", "water", 0, foreign)).toBeNull();
  });

  describe("Pixabay", () => {
    const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 1)]);
    const search = (hit: object) =>
      (async (url: string | URL | Request) => {
        const u = String(url);
        if (u.startsWith("https://pixabay.com/api/")) return Response.json({ hits: [hit] });
        return new Response(new Uint8Array(JPG));
      }) as typeof fetch;

    it("soʻrovda photo/safesearch/horizontal bor, rasm yuklab olinadi", async () => {
      const urls: string[] = [];
      const fetcher = (async (url: string | URL | Request) => {
        urls.push(String(url));
        return String(url).startsWith("https://pixabay.com/api/")
          ? Response.json({ hits: [{ largeImageURL: "https://pixabay.com/get/a_1280.jpg" }] })
          : new Response(new Uint8Array(JPG));
      }) as typeof fetch;
      const buf = await pixabayImage("KALIT", "water cycle", 0, fetcher);
      expect(buf?.equals(JPG)).toBe(true);
      const q = new URL(urls[0]!).searchParams;
      expect([q.get("image_type"), q.get("safesearch"), q.get("orientation"), q.get("q")]).toEqual(["photo", "true", "horizontal", "water cycle"]);
      expect(urls[1]).toBe("https://pixabay.com/get/a_1280.jpg");
    });
    it("xato, begona manzil va JPEG boʻlmagan fayl uchun null", async () => {
      expect(await pixabayImage("k", "x", 0, (async () => new Response("no", { status: 429 })) as typeof fetch)).toBeNull();
      expect(await pixabayImage("k", "x", 0, search({ largeImageURL: "https://evil.example/a.jpg" }))).toBeNull();
      expect(await pixabayImage("k", "x", 0, search({ largeImageURL: "https://notpixabay.com/a.jpg" }))).toBeNull();
      const notJpeg = (async (url: string | URL | Request) =>
        String(url).includes("/api/") ? Response.json({ hits: [{ webformatURL: "https://cdn.pixabay.com/a.png" }] }) : new Response("matn")) as typeof fetch;
      expect(await pixabayImage("k", "x", 0, notJpeg)).toBeNull();
      expect(await pixabayImage("k", "x", 0, (async () => { throw new Error("tarmoq"); }) as typeof fetch)).toBeNull();
    });
    it("provayder tanlovi: kalit yoʻq yoki none boʻlsa null", async () => {
      const ok = search({ largeImageURL: "https://pixabay.com/get/a.jpg" });
      const env = (extra: Record<string, string>) => testEnv(extra);
      expect(await stockImage(env({ IMAGE_PROVIDER: "pixabay", PIXABAY_API_KEY: "k" }), "q", 0, ok)).not.toBeNull();
      expect(await stockImage(env({ IMAGE_PROVIDER: "pixabay" }), "q", 0, ok)).toBeNull();
      expect(await stockImage(env({ IMAGE_PROVIDER: "none", PIXABAY_API_KEY: "k" }), "q", 0, ok)).toBeNull();
    });
    it("imageSize JPEG va PNG oʻlchamini oʻqiydi", () => {
      const png = Buffer.alloc(24);
      png.writeUInt32BE(0x89504e47, 0);
      png.writeUInt32BE(300, 16);
      png.writeUInt32BE(200, 20);
      expect(imageSize(png)).toEqual({ w: 300, h: 200 });
      const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0x01, 0x90, 0x02, 0x58, 3, 0, 0, 0, 0, 0, 0, 0, 0]);
      expect(imageSize(jpg)).toEqual({ w: 600, h: 400 });
      expect(imageSize(Buffer.from("matn"))).toBeNull();
    });
  });

describe("Premium daraja", () => {
  const premium = (extra: object = {}) => answers({ tier: "premium", premiumTemplate: "random", ...extra });
  const rich = async (extra: object = {}) => {
    const me = await client(env);
    await db.user.update({ where: { id: me.id }, data: { realBalance: 20_000 } });
    const job = (await me.post("/api/jobs").send({ service: "presentation", answers: premium(extra), requestKey: "premium-key-001" }).expect(201)).body;
    return { me, job };
  };

  it("PRO daraja yoʻq, Premium ochiq va 6 000 soʻm", () => {
    expect(validateAnswers(presentationWizard, answers({ tier: "pro" })).errors.tier).toBe("invalid");
    expect(validateAnswers(presentationWizard, premium()).ok).toBe(true);
    expect(DEFAULT_SETTINGS["price.presentation.premium"]).toBe(6000);
    expect(calcPrice("presentation", { tier: "premium" }, { ...DEFAULT_SETTINGS })).toBe(6000);
    expect(calcPrice("presentation", { tier: "standard" }, { ...DEFAULT_SETTINGS })).toBe(3000);
    expect(JSON.stringify(presentationWizard)).not.toMatch(/"pro"|PRO/);
  });

  it("faqat asosiy balansdan: bonus yetsa ham rad etiladi, narx 6 000", async () => {
    const me = await client(env);
    await db.user.update({ where: { id: me.id }, data: { realBalance: 2000, bonusBalance: 50_000 } });
    const res = await me.post("/api/jobs").send({ service: "presentation", answers: premium(), requestKey: "premium-key-001" }).expect(402);
    expect(res.body.error).toBe("insufficient_funds");
    await db.user.update({ where: { id: me.id }, data: { realBalance: 8000 } });
    const job = (await me.post("/api/jobs").send({ service: "presentation", answers: premium(), requestKey: "premium-key-002" }).expect(201)).body;
    const row = await db.job.findUniqueOrThrow({ where: { id: job.id } });
    expect([row.price, row.paidReal, row.paidBonus]).toEqual([6000, 6000, 0]);
    expect((await db.user.findUniqueOrThrow({ where: { id: me.id } })).bonusBalance).toBe(50_000);
  });

  it("Premium shablon, yangi slayd turlari, rasm va izohlar", async () => {
    const { me, job: created } = await rich({ slides: 16, density: "short" });
    await processNextJob(deps);
    const job = (await me.get(`/api/jobs/${created.id}`).expect(200)).body;
    expect(job.status).toBe("done");
    const result = job.result as { theme: string; slides: SlideData[] };
    expect(PREMIUM_THEMES.map((t) => t.id)).toContain(result.theme);
    const layouts = result.slides.map((x) => x.layout);
    for (const layout of PREMIUM_LAYOUTS) expect(layouts).toContain(layout);
    const body = result.slides.slice(2, -2);
    const photos = body.filter((x) => x.layout === "imageText" || x.layout === "quote").length;
    expect(photos / body.length).toBeGreaterThanOrEqual(0.6);
    // Premiumda har slaydda ma'ruzachi izohi bor
    expect(body.every((x) => (x.notes ?? "").length > 20)).toBe(true);
    for (const x of result.slides.filter((x) => x.layout === "timeline" || x.layout === "process")) expect(x.steps!.length).toBeGreaterThanOrEqual(3);
    for (const x of result.slides.filter((x) => x.layout === "comparison")) expect(x.table!.rows.length).toBeGreaterThanOrEqual(2);

    const zip = await JSZip.loadAsync(await download(me.get(`/api/files/${job.files[0].id}`)));
    expect(slideFiles(zip)).toHaveLength(16);
    expect(Object.keys(zip.files).filter((n) => /^ppt\/media\/.+/.test(n)).length).toBeGreaterThan(0);
  });

  it("Premium shablonni oʻzi tanlaydi; oʻchirilgan shablon nomi qabul qilinmaydi", async () => {
    const pick = PREMIUM_THEMES[1]!.id;
    const { me, job: created } = await rich({ premiumTemplate: pick });
    expect((await db.job.findUniqueOrThrow({ where: { id: created.id } })).input).toMatchObject({ template: pick });
    await me.post("/api/jobs").send({ service: "presentation", answers: premium({ premiumTemplate: "zumrad" }), requestKey: "premium-key-009" }).expect(400);
    // Oʻchirilgan (endi yoʻq) Standart shablon nomi qabul qilinmaydi
    await me.post("/api/jobs").send({ service: "presentation", answers: answers({ template: "zumrad" }), requestKey: "premium-key-010" }).expect(400);
  });

  it("Standartda yangi slayd turlari chiqmaydi", async () => {
    const { job } = await generate({ slides: 16 });
    const layouts = (job.result.slides as SlideData[]).map((x) => x.layout);
    for (const layout of PREMIUM_LAYOUTS) expect(layouts).not.toContain(layout);
  });

  it("har bir Premium shablon barcha maketlarni chizadi, bezaklar fayli bor", async () => {
    expect(PREMIUM_THEMES.length).toBeGreaterThan(0);
    for (const theme of PREMIUM_THEMES) {
      const slides: SlideData[] = DECK_LAYOUTS.map((layout) => ({
        layout,
        title: "Sarlavha",
        subtitle: "Taglavha",
        bullets: ["Birinchi", "Ikkinchi", "Uchinchi"],
        stats: [{ value: "1", label: "a" }, { value: "2", label: "b" }],
        steps: [1, 2, 3, 4].map((n) => ({ head: String(n), text: "Matn" })),
        table: { heads: ["A", "B"], rows: [["1", "2"], ["3", "4"]] },
      }));
      const zip = await JSZip.loadAsync(await buildPptx({ title: "T", theme: theme.id, slides }, new Map()));
      expect(slideFiles(zip)).toHaveLength(slides.length);
      const roles = [theme.premium!.cover, theme.premium!.content, theme.premium!.closing];
      for (const role of roles) {
        for (const el of role.deco) if (el.kind === "picture") expect(existsSync(path.join(PREMIUM_ASSETS, el.asset))).toBe(true);
        expect(role.title).toMatch(/^[0-9A-F]{6}$/);
      }
      expect(theme.previews).toHaveLength(3);
    }
  });
});
});
