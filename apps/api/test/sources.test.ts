import mammoth from "mammoth";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createProvider, type AiProvider } from "../src/ai/index.js";
import { normalizeUzbek, orthography } from "../src/ai/orthography.js";
import { systemPrompt } from "../src/ai/prompts.js";
import { noUsage } from "../src/ai/types.js";
import { accessDate, candidateSources, gostEntry, pickSources } from "../src/documents/sources.js";
import { countWords } from "../src/documents/words.js";
import { dropAnnouncements, lengthRule, trimToWords } from "../src/jobs/generators/length.js";
import { processNextJob } from "../src/jobs/worker.js";
import { client, db, download, essayAnswers, resetDb, testEnv } from "./helpers.js";

const env = testEnv();
beforeEach(resetDb);
afterAll(() => db.$disconnect());

describe("oʻzbek imlosi", () => {
  it.each(["'", "`", "‘", "’", "ʼ", "´"])("o va g dan keyin %j → ʻ (katta-kichik)", (mark) => {
    expect(normalizeUzbek(`o${mark}zbek O${mark}ktam tog${mark} G${mark}ayrat`)).toBe("oʻzbek Oʻktam togʻ Gʻayrat");
  });

  it.each(["'", "`", "‘", "’", "´", "ʼ"])("qolgan joyda %j → ʼ", (mark) => {
    expect(normalizeUzbek(`ma${mark}lumot san${mark}at E${mark}lon`)).toBe("maʼlumot sanʼat Eʼlon");
  });

  it("toʻgʻri matn oʻzgarmaydi, tirnoq ichidagi soʻz «» ga oʻtadi, havolaga tegilmaydi", () => {
    expect(normalizeUzbek("Oʻzbek maʼlumoti")).toBe("Oʻzbek maʼlumoti");
    expect(normalizeUzbek("‘Alpomish’ dostoni va 'Yashil makon' loyihasi")).toBe("«Alpomish» dostoni va «Yashil makon» loyihasi");
    expect(normalizeUzbek("‘Oʻgʻri bola’ hikoyasi")).toBe("«Oʻgʻri bola» hikoyasi");
    expect(normalizeUzbek("O'z saytimiz: https://a.uz/o'zbek")).toBe("Oʻz saytimiz: https://a.uz/o'zbek");
  });

  it("faqat lotin yozuvidagi oʻzbekchaga qoʻllanadi", () => {
    expect(orthography("en")("student's")).toBe("student's");
    expect(orthography("uz-new")("ma'no")).toBe("maʼno");
  });
});

const sentence = "Bu gap aynan oltita soʻzdan iborat.";
const block = (n: number) => Array.from({ length: n }, () => sentence).join(" ");

/** Matn soʻrovlariga navbat bilan berilgan gaplar sonini qaytaradi. */
async function essay(sentences: number[]) {
  const mock = createProvider(env);
  const prompts: string[] = [];
  const provider: AiProvider = {
    id: mock.id,
    model: mock.model,
    json: (r) => mock.json(r),
    async text(r) {
      prompts.push(r.prompt);
      return { value: `Sarlavha\n\n${block(sentences[Math.min(prompts.length - 1, sentences.length - 1)]!)}`, usage: noUsage() };
    },
  };
  const me = await client(env);
  const created = (await me.post("/api/jobs").send({ service: "essay", answers: essayAnswers({ words: 300 }), requestKey: "max-key-0001" }).expect(201)).body;
  await processNextJob({ db, env, ai: provider });
  const job = (await me.get(`/api/jobs/${created.id}`).expect(200)).body;
  const purposes = (await db.apiUsage.findMany({ where: { jobId: created.id }, orderBy: { createdAt: "asc" } })).map((c) => c.purpose);
  return { job, prompts, purposes };
}

describe("hajm chegarasi", () => {
  it("oraliq va abzaslar soni aytiladi", () => {
    expect(lengthRule(300)).toContain("between 285 and 330 words, in 3 paragraph(s)");
  });

  it("eng uzun abzasdan gap olib qisqartiradi, initsialni boʻlmaydi", () => {
    const cut = trimToWords(`${block(10)}\n\n${block(2)}`, 50, countWords);
    expect(countWords(cut)).toBeLessThanOrEqual(50);
    expect(cut.split("\n\n")).toHaveLength(2);
    expect(trimToWords("Muallif A. Navoiy haqida gap. Ikkinchi gap shu.", 6, countWords)).toBe("Muallif A. Navoiy haqida gap.");
  });

  it("115% dan uzun boʻlsa qisqartirishni soʻraydi", async () => {
    const { job, purposes, prompts } = await essay([80, 50]);
    expect(purposes).toEqual(["essay.write", "essay.shorten"]);
    expect(prompts[1]).toContain("between 270 and 345 words");
    expect(job.words).toBe(300);
  });

  it("model qisqartirmasa ham natija chegaradan oshmaydi", async () => {
    const { job, prompts } = await essay([100]);
    expect(prompts).toHaveLength(3);
    expect(job.words).toBeGreaterThanOrEqual(270);
    expect(job.words).toBeLessThanOrEqual(345);
  });
});

describe("meta jumlalar", () => {
  it("system promptda taqiqlangan", () => {
    const prompt = systemPrompt("Role", "uz");
    for (const phrase of ["Kirishda ... beriladi", "Ushbu matnda ... oʻrganiladi", "Ushbu referatda"]) expect(prompt).toContain(phrase);
  });
});

describe("kirishdagi eʼlon gaplari", () => {
  it("olib tashlanadi, mazmunli gaplar qoladi", () => {
    expect(dropAnnouncements(["Suv muhim. Bu masalalar koʻrib chiqiladi.", "Shuningdek, oqimlar ham o‘rganiladi."])).toEqual(["Suv muhim."]);
    expect(dropAnnouncements(["Suvga eʼtibor beriladi."])).toEqual(["Suvga eʼtibor beriladi."]);
  });
});

describe("adabiyotlar", () => {
  it("fanga mos guruh oldinda turadi", () => {
    const ids = candidateSources("Ekologiya", "Oʻzbekistonda suv resurslari").map((s) => s.id);
    expect(ids.slice(0, 3)).toEqual(["water", "agro", "fao"]);
    expect(ids).toEqual(expect.arrayContaining(["eco", "lex", "stat", "ziyonet"]));
    expect(candidateSources("Huquq", "Konstitutsiya")[0]!.id).toBe("constitution");
    expect(candidateSources("Nimadir", "Boshqa").map((s) => s.id)).toEqual(["lex", "gov", "stat", "ziyonet", "natlib"]);
  });

  it("roʻyxatda yoʻq identifikator tashlanadi, 3 tadan 6 tagacha", () => {
    const all = candidateSources("Ekologiya", "suv");
    expect(pickSources(all, ["oylab-topilgan", "lex"]).map((s) => s.id)).toEqual(["lex", "water", "agro"]);
    expect(pickSources(all, all.map((s) => s.id))).toHaveLength(6);
  });

  it("GOST yozuvi", () => {
    const lex = candidateSources("", "").find((s) => s.id === "lex")!;
    expect(gostEntry(lex, "uz", "05.12.2026")).toBe(
      "Oʻzbekiston Respublikasi Qonunchilik maʼlumotlari milliy bazasi [Elektron resurs]. – URL: https://lex.uz (murojaat sanasi: 05.12.2026).",
    );
    expect(gostEntry(lex, "ru", "05.12.2026")).toContain("(дата обращения: 05.12.2026)");
    expect(accessDate(Date.parse("2026-12-05T20:00:00Z"))).toBe("06.12.2026");
  });

  it("referatda AI yozgan nom chiqmaydi: faqat rasmiy manbalar, oxirida izoh", async () => {
    const mock = createProvider(env);
    const inventive: AiProvider = {
      id: mock.id,
      model: mock.model,
      text: async (r) => ({ value: `Bu o'ta ma'lum gap. ${(await mock.text(r)).value}`, usage: noUsage() }),
      async json(r) {
        const { value, usage } = await mock.json(r);
        Object.assign(value as object, { references: ["Karimov M. X. Oʻylab topilgan kitob, 2020"], sourceIds: ["soxta", "stat", "lex", "eco"] });
        return { value, usage };
      },
    };
    const me = await client(env);
    await db.user.updateMany({ data: { realBalance: 100_000 } });
    const answers = { language: "uz", institution: "O'zbekiston universiteti", subject: "Ekologiya", topic: "Suv", pages: 5 };
    const created = (await me.post("/api/jobs").send({ service: "referat", answers, requestKey: "src-key-0001" }).expect(201)).body;
    await processNextJob({ db, env, ai: inventive });
    const job = (await me.get(`/api/jobs/${created.id}`).expect(200)).body;
    expect(job.result.references).toHaveLength(3);
    expect(job.result.references.join(" ")).not.toContain("Karimov");
    for (const entry of job.result.references) expect(entry).toMatch(/URL: https:\/\/\S+ \(murojaat sanasi: \d{2}\.\d{2}\.\d{4}\)\.$/);
    const { value } = await mammoth.extractRawText({ buffer: await download(me.get(`/api/files/${job.files[0].id}`)) });
    expect(value).toContain("Qoʻshimcha manbalarni oʻqituvchingiz tavsiyasi boʻyicha qoʻshing.");
    expect(value).toContain("OʻZBEKISTON UNIVERSITETI");
    expect(value).toContain("Bu oʻta maʼlum gap.");
    expect(value).not.toMatch(/[oOgG]['‘’]/);
  });
});

describe("referat hajmi", () => {
  it("model juda uzun yozsa ham umumiy hajm moʻljaldan 15% dan oshmaydi", async () => {
    const mock = createProvider(env);
    const verbose: AiProvider = {
      id: mock.id,
      model: mock.model,
      json: (r) => mock.json(r),
      text: async () => ({ value: block(150), usage: noUsage() }),
    };
    const me = await client(env);
    await db.user.updateMany({ data: { realBalance: 100_000 } });
    const answers = { language: "uz", institution: "TDPU", subject: "Ekologiya", topic: "Suv", pages: 10 };
    const created = (await me.post("/api/jobs").send({ service: "referat", answers, requestKey: "page-key-0001" }).expect(201)).body;
    await processNextJob({ db, env, ai: verbose });
    const job = (await me.get(`/api/jobs/${created.id}`).expect(200)).body;
    // 10 bet: (10 − 3) × 240 = 1680 soʻz
    expect(job.words).toBeGreaterThan(1680 * 0.85);
    expect(job.words).toBeLessThanOrEqual(1680 * 1.15);
  });
});
