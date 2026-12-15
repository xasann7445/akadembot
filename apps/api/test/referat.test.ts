import JSZip from "jszip";
import mammoth from "mammoth";
import request from "supertest";
import { DOC_THEMES } from "@akadembot/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createProvider, type AiProvider } from "../src/ai/index.js";
import { createApp } from "../src/app.js";
import { processNextJob } from "../src/jobs/worker.js";
import { docxFile, pdfFile } from "./fixtures.js";
import { client, db, download, resetDb, spendableUser, testEnv, WEB } from "./helpers.js";

const env = testEnv();
beforeEach(resetDb);
afterAll(() => db.$disconnect());

const answers = (extra: object = {}) => ({
  language: "uz",
  institution: "Toshkent davlat universiteti",
  ministry: "Oliy taʼlim, fan va innovatsiyalar vazirligi",
  subject: "Ekologiya",
  topic: "Orol dengizi muammosi",
  author: "Karimova Dilnoza",
  teacher: "A. Sodiqov",
  city: "Samarqand",
  pages: 10,
  planMode: "ai",
  template: "classic",
  ...extra,
});

/** Kirgan foydalanuvchi: fayl yuklash uchun xom supertest agenti ham beradi. */
async function session(as?: string) {
  const agent = request.agent(createApp(db, env));
  await agent.post("/api/auth/dev").set("origin", WEB).send(as ? { as } : {}).expect(200);
  await spendableUser((await agent.get("/api/me").expect(200)).body.id);
  return {
    get: (url: string) => agent.get(url),
    post: (url: string, body: object) => agent.post(url).set("origin", WEB).send(body),
    upload: (data: Buffer, name: string) => agent.post("/api/uploads/source").set("origin", WEB).attach("file", data, name),
  };
}

async function topUp() {
  await db.user.updateMany({ data: { realBalance: 100_000 } });
}

async function run(provider: AiProvider = createProvider(env)) {
  await processNextJob({ db, env, ai: provider });
}

describe("manba fayllar", () => {
  it("DOCX, PDF va TXT matnini ajratadi", async () => {
    const me = await session();
    for (const [data, name] of [
      [await docxFile("Orol dengizi qurib bormoqda."), "manba.docx"],
      [pdfFile("The Aral Sea has been shrinking since the nineteen sixties because of irrigation."), "manba.pdf"],
      [Buffer.from("Oddiy matnli manba — oʻzbekcha."), "Eslatma oʻzim.txt"],
    ] as const) {
      const res = await me.upload(data, name).expect(201);
      expect(res.body.warning).toBeNull();
      expect(res.body.name).toBe(name);
      const saved = await db.upload.findUniqueOrThrow({ where: { id: res.body.id } });
      expect(saved.text.length).toBeGreaterThan(20);
    }
  });

  it("skanerlangan PDF uchun ogohlantiradi", async () => {
    const me = await session();
    const res = await me.upload(pdfFile(), "skan.pdf").expect(201);
    expect(res.body.warning).toBe("scanned_pdf");
  });

  it("notoʻgʻri tur, soxta kengaytma va katta faylni rad etadi", async () => {
    const me = await session();
    expect((await me.upload(Buffer.from("MZ..."), "virus.exe").expect(400)).body.error).toBe("file_type");
    expect((await me.upload(Buffer.from("bu pdf emas"), "soxta.pdf").expect(400)).body.error).toBe("file_type");
    expect((await me.upload(Buffer.from("PK\u0003\u0004buzilgan"), "buzuq.docx").expect(400)).body.error).toBe("file_type");
    expect((await me.upload(Buffer.alloc(20 * 1024 * 1024 + 1, 97), "katta.txt").expect(413)).body.error).toBe("file_too_large");
  });

  it("birovning faylini ishga ulab boʻlmaydi", async () => {
    const owner = await session("egasi");
    const file = (await owner.upload(Buffer.from("maxfiy matn"), "maxfiy.txt").expect(201)).body;
    const other = await session("begona");
    await topUp();
    await other.post("/api/jobs", { service: "referat", answers: answers({ sources: [file] }), requestKey: "ref-key-00001" }).expect(400);
  });
});

describe("referat", () => {
  it("titul, mundarija, boʻlimlar va adabiyotlar bilan .docx yasaydi", async () => {
    const me = await session();
    await topUp();
    const source = (await me.upload(Buffer.from("SEHRLISOZ degan maxsus manba matni."), "manbam.txt").expect(201)).body;

    const prompts: string[] = [];
    const mock = createProvider(env);
    const spy: AiProvider = {
      id: mock.id,
      model: mock.model,
      json: (r) => (prompts.push(r.prompt), mock.json(r)),
      text: (r) => (prompts.push(r.prompt), mock.text(r)),
    };

    const job = (await me.post("/api/jobs", { service: "referat", answers: answers({ sources: [source] }), requestKey: "ref-key-00002" }).expect(201)).body;
    expect(job.price).toBe(4000);
    await run(spy);
    const done = (await me.get(`/api/jobs/${job.id}`).expect(200)).body;
    expect(done.status).toBe("done");

    // Mundarija 1 ta + har boʻlimga alohida soʻrov
    expect(prompts).toHaveLength(1 + done.result.sections.length);
    expect(prompts.every((p) => p.includes("SEHRLISOZ"))).toBe(true);
    expect(done.result.sections[0].title).toBe("Kirish");
    expect(done.result.sections.at(-1).title).toBe("Xulosa");
    expect(done.result.references[0]).toBe("manbam.txt");
    // 10 bet ≈ 7 bet matn
    expect(done.result.words).toBeGreaterThan(1600);
    expect(done.result.words).toBeLessThan(2400);

    const file = await download(me.get(`/api/files/${done.files[0].id}`));
    const { value } = await mammoth.extractRawText({ buffer: file });
    for (const expected of ["TOSHKENT DAVLAT UNIVERSITETI", "Karimova Dilnoza", "A. Sodiqov", "Mavzu: Orol dengizi muammosi", "Foydalanilgan adabiyotlar"]) {
      expect(value).toContain(expected);
    }
    const zip = await JSZip.loadAsync(file);
    const xml = await zip.file("word/document.xml")!.async("string");
    expect(xml).toContain("TOC");
    expect(xml).toMatch(/w:pgMar [^>]*w:left="1701"/);
    const footers = await Promise.all(Object.keys(zip.files).filter((n) => /footer\d\.xml/.test(n)).map((n) => zip.file(n)!.async("string")));
    expect(footers.join("")).toContain("PAGE");
    // Shahar va yil titul varagʻi footerida
    expect(footers.join("")).toContain("Samarqand – ");
    const styles = await zip.file("word/styles.xml")!.async("string");
    expect(styles).toContain("Times New Roman");
    expect(styles).toMatch(/w:line="360" w:lineRule="auto"|w:lineRule="auto" w:line="360"/);
  });

  it("narx betga qarab oshadi, mustaqil ish va qoʻlda reja ishlaydi", async () => {
    const me = await session();
    await topUp();
    const job = (
      await me.post("/api/jobs", { service: "independent", answers: answers({ pages: 20, planMode: "manual", planText: "1. Sabablar\n2. Oqibatlar", template: "frame" }), requestKey: "ref-key-00003" }).expect(201)
    ).body;
    expect(job.price).toBe(5000);
    await run();
    const done = (await me.get(`/api/jobs/${job.id}`).expect(200)).body;
    expect(done.result.sections.map((s: { title: string }) => s.title)).toEqual(["Kirish", "1. Sabablar", "2. Oqibatlar", "Xulosa"]);
    const file = await download(me.get(`/api/files/${done.files[0].id}`));
    expect((await mammoth.extractRawText({ buffer: file })).value).toContain("MUSTAQIL ISH");
    const xml = await (await JSZip.loadAsync(file)).file("word/document.xml")!.async("string");
    expect(xml).toContain("w:pgBorders");
  });

  it("barcha hujjat shablonlari va kirill yozuvi ishlaydi", async () => {
    await client(env);
    await topUp();
    const me = await session();
    for (const [i, theme] of DOC_THEMES.entries()) {
      const job = (await me.post("/api/jobs", { service: "referat", answers: answers({ template: theme.id, pages: 5, language: "uz-cyrl" }), requestKey: `ref-theme-${i}-key` }).expect(201)).body;
      await run();
      const done = (await me.get(`/api/jobs/${job.id}`).expect(200)).body;
      expect(done.status).toBe("done");
      expect(done.result.contentsLabel).toBe("Мундарижа");
    }
  });
});
