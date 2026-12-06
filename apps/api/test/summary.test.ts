import JSZip from "jszip";
import mammoth from "mammoth";
import request from "supertest";
import { calcPrice, DEFAULT_SETTINGS, findService, SERVICES } from "@akadembot/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createProvider } from "../src/ai/index.js";
import { createApp } from "../src/app.js";
import { processNextJob } from "../src/jobs/worker.js";
import { createStorage } from "../src/files/storage.js";
import { splitText } from "../src/jobs/generators/summary.js";
import { docxFile, pdfFile } from "./fixtures.js";
import { db, resetDb, testEnv, WEB } from "./helpers.js";

const env = testEnv();
beforeEach(resetDb);
afterAll(() => db.$disconnect());

const PARAGRAPH =
  "Suv resurslari daryolar, koʻllar va yer osti suvlaridan iborat boʻlib, ular qishloq xoʻjaligi va sanoat uchun asosiy manba hisoblanadi. Tomchilatib sugʻorish suvni tejaydi. ";
const LONG = Array.from({ length: 60 }, (_, i) => `${i + 1}-boʻlim. ${PARAGRAPH.repeat(2)}`).join("\n\n");

async function session() {
  const agent = request.agent(createApp(db, env));
  await agent.post("/api/auth/dev").set("origin", WEB).send({ as: "konspekt" }).expect(200);
  await db.user.updateMany({ data: { realBalance: 50_000 } });
  return {
    get: (url: string) => agent.get(url),
    post: (url: string, body: object) => agent.post(url).set("origin", WEB).send(body),
    upload: (data: Buffer, name: string) => agent.post("/api/uploads/source").set("origin", WEB).attach("file", data, name),
    async make(answers: object, key = `k-${Math.random()}`) {
      return agent.post("/api/jobs").set("origin", WEB).send({ service: "summary", answers, requestKey: key });
    },
  };
}
const run = () => processNextJob({ db, env, ai: createProvider(env) });

describe("konspekt", () => {
  it("katalogda: 5 ta xizmat olib tashlangan, konspekt ochiq", () => {
    const ids = SERVICES.map((s) => s.id);
    for (const gone of ["coursework", "thesis", "lessonPlan", "translation", "resume"]) expect(ids).not.toContain(gone);
    expect(SERVICES.filter((s) => s.category === "documents").map((s) => s.id)).toEqual(["essay", "referat", "independent", "summary"]);
    expect(findService("summary")?.available).toBe(true);
  });

  it("narx hajmga qarab, sozlamalardan olinadi", () => {
    const s = { ...DEFAULT_SETTINGS, "price.summary.short": 1, "price.summary.medium": 2, "price.summary.detailed": 3 };
    expect(["short", "medium", "detailed"].map((size) => calcPrice("summary", { size }, s))).toEqual([1, 2, 3]);
  });

  it("matn tashlab konspekt yaratadi: .docx, narx yechiladi, tuzilma toʻliq", async () => {
    const me = await session();
    const job = (await me.make({ source: "text", text: PARAGRAPH.repeat(4), size: "medium", language: "uz" }).then((r) => {
      expect(r.status).toBe(201);
      return r.body;
    })) as { id: string; price: number };
    expect(job.price).toBe(DEFAULT_SETTINGS["price.summary.medium"]);
    await run();
    const done = (await me.get(`/api/jobs/${job.id}`).expect(200)).body;
    expect(done.status).toBe("done");
    expect(done.result.sections.length).toBeGreaterThan(0);
    expect(done.result.conclusion.length).toBeGreaterThanOrEqual(3);
    expect(done.result.conclusionLabel).toBe("Xulosa");

    const after = (await me.get("/api/me").expect(200)).body;
    // Avval bonus, keyin asosiy balansdan yechiladi.
    expect(after.realBalance + after.bonusBalance).toBe(50_000 + 3000 - job.price);
  });

  it("PDF va DOCX fayldan matn ajratib, .docx da sarlavha, punkt va xulosa bor", async () => {
    const me = await session();
    for (const [data, name] of [
      [pdfFile("Suv resurslari daryolar koʻllar va yer osti suvlaridan iborat. ".repeat(3).slice(0, 180)), "manba.pdf"],
      [await docxFile(PARAGRAPH.repeat(3)), "manba.docx"],
    ] as const) {
      const up = (await me.upload(data, name).expect(201)).body;
      const created = await me.make({ source: "file", file: [up], size: "short", language: "uz" });
      expect(created.status).toBe(201);
      expect(created.body.title).toBe(name.replace(/\.\w+$/, ""));
      await run();
      const job = (await me.get(`/api/jobs/${created.body.id}`).expect(200)).body;
      expect(job.status).toBe("done");
      const stored = await db.generatedFile.findFirstOrThrow({ where: { jobId: job.id } });
      const buffer = await createStorage(env.FILES_DIR).read(stored.storagePath);
      const text = (await mammoth.extractRawText({ buffer })).value;
      expect(text).toContain("Xulosa");
      expect(text).toContain("Muhim atamalar");
      const xml = await (await JSZip.loadAsync(buffer)).file("word/document.xml")!.async("string");
      expect(xml).toContain("<w:numPr>");
    }
  });

  it("skanerlangan PDF rad etiladi (ish yaratilmaydi, pul yechilmaydi)", async () => {
    const me = await session();
    const up = (await me.upload(pdfFile(), "skan.pdf").expect(201)).body;
    expect(up.warning).toBe("scanned_pdf");
    const res = await me.make({ source: "file", file: [up], size: "short", language: "uz" });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("source_unreadable");
    expect(await db.job.count()).toBe(0);
    expect((await me.get("/api/me").expect(200)).body.realBalance).toBe(50_000);
  });

  it("10 MB dan katta fayl, qisqa matn va notoʻgʻri sozlama rad etiladi", async () => {
    const me = await session();
    const up = (await me.upload(Buffer.from("matn ".repeat(30)), "kichik.txt").expect(201)).body;
    await db.upload.update({ where: { id: up.id }, data: { size: 11 * 1024 * 1024 } });
    expect((await me.make({ source: "file", file: [up], size: "short", language: "uz" })).body.error).toBe("file_too_large");
    expect((await me.make({ source: "text", text: "qisqa", size: "short", language: "uz" })).status).toBe(400);
    expect((await me.make({ source: "text", text: PARAGRAPH, size: "huge", language: "uz" })).status).toBe(400);
    expect((await me.make({ source: "text", text: PARAGRAPH, size: "short", language: "de" })).status).toBe(400);
    // Boshqa foydalanuvchining fayli
    expect((await me.make({ source: "file", file: [{ id: "yoq", name: "x.txt", size: 1 }], size: "short", language: "uz" })).status).toBe(400);
  });

  it("uzun matn boʻlaklarga boʻlinib qayta ishlanadi va bitta konspektga birlashadi", async () => {
    const chunks = splitText(LONG, 6_000);
    expect(chunks.length).toBeGreaterThan(3);
    expect(chunks.every((c) => c.length <= 6_000)).toBe(true);
    expect(chunks.join(" ").replace(/\s+/g, " ").length).toBeGreaterThan(LONG.length * 0.95);

    const me = await session();
    const created = await me.make({ source: "text", text: LONG.slice(0, 59_000), size: "detailed", language: "uz" });
    expect(created.status).toBe(201);
    await run();
    const job = (await me.get(`/api/jobs/${created.body.id}`).expect(200)).body;
    expect(job.status).toBe("done");
    const calls = await db.apiUsage.findMany({ where: { jobId: created.body.id }, select: { purpose: true } });
    expect(calls.filter((c) => c.purpose === "summary.chunk").length).toBeGreaterThan(3);
    expect(calls.filter((c) => c.purpose === "summary.final").length).toBe(1);
    expect(job.result.sections.length).toBeLessThanOrEqual(16);
  });

  it("splitText juda uzun bitta abzasni ham kesadi", () => {
    const chunks = splitText("a".repeat(20_000), 6_000);
    expect(chunks.length).toBe(4);
  });
});
