import JSZip from "jszip";
import { DECK_THEMES, SAMPLE_SLIDES, layoutSlide } from "@akadembot/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createProvider } from "../src/ai/index.js";
import { buildPptx } from "../src/documents/pptx.js";
import { pexelsImage } from "../src/images/pexels.js";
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
    expect(DECK_THEMES.map((t) => t.id)).toContain(job.result.theme);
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

  it("foydalanuvchi rejasi reja slaydiga tushadi", async () => {
    const { job } = await generate({ planMode: "manual", planText: "1. Kirish\n2. Muammo\n3. Yechim" });
    expect(job.result.slides[1].bullets).toEqual(["Kirish", "Muammo", "Yechim"]);
  });

  it("LibreOffice boʻlmasa PDF yoʻli yopiq", async () => {
    const { me, job } = await generate();
    const res = await me.post(`/api/jobs/${job.id}/pdf`).expect(503);
    expect(res.body.error).toBe("pdf_unavailable");
  });

  it("Premium hozircha tanlab boʻlmaydi", async () => {
    const me = await client(env);
    await me.post("/api/jobs").send({ service: "presentation", answers: answers({ tier: "premium" }), requestKey: "deck-key-0002" }).expect(400);
  });

  it("8 ta shablonning har biri barcha maketlarni chiza oladi", async () => {
    const layouts = ["title", "agenda", "bullets", "imageText", "twoColumns", "stats", "conclusion", "thanks"] as const;
    for (const theme of DECK_THEMES) {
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
});
