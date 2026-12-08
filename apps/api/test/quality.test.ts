import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { cleanItem, cleanItems } from "../src/ai/clean.js";
import { createProvider, type AiProvider } from "../src/ai/index.js";
import { systemPrompt } from "../src/ai/prompts.js";
import { noUsage } from "../src/ai/types.js";
import { toParagraphs } from "../src/documents/common.js";
import { countWords } from "../src/documents/words.js";
import { processNextJob } from "../src/jobs/worker.js";
import { client, db, essayAnswers, resetDb, testEnv } from "./helpers.js";
import { addTemplate } from "./template-fixture.js";

const env = testEnv();
beforeEach(resetDb);
afterAll(() => db.$disconnect());

describe("cleanItem", () => {
  it.each([
    ["1‑‑ Quyosh energiyasining asoslari", "Quyosh energiyasining asoslari"],
    ["1. Kirish", "Kirish"],
    ["2) Muammo", "Muammo"],
    ["(3) Yechim", "Yechim"],
    ["1 - Sabablar", "Sabablar"],
    ["— Oqibatlar", "Oqibatlar"],
    ["‑‑ Xulosa;", "Xulosa"],
    ["• 2. **Muhim** band,", "Muhim band"],
    ["-  Suv  tejash​ —", "Suv tejash"],
    ["## Sarlavha", "Sarlavha"],
    ["Uy ‑‑ sanoat", "Uy — sanoat"],
  ])("%j", (input, expected) => expect(cleanItem(input)).toBe(expected));

  it.each(["1960-yillarda suv kamaydi.", "21-asr muammosi", "1.5 million kishi", "-5 °C gacha sovuq", "3 ta asosiy sabab", "2024 yil. Natija"])(
    "mazmundagi raqam saqlanadi: %s",
    (text) => expect(cleanItem(text)).toBe(text),
  );

  it("boʻsh qolgan bandlar tashlanadi", () => {
    expect(cleanItems(["•", "1.", " — ", "Band"])).toEqual(["Band"]);
    expect(toParagraphs("1. Birinchi abzas.\n\n•\n— Ikkinchi abzas.")).toEqual(["Birinchi abzas.", "Ikkinchi abzas."]);
  });
});

describe("soʻz soni va prompt", () => {
  it("yolgʻiz tire soʻz emas, boʻshliqsiz yozuvlar ham sanaladi", () => {
    expect(countWords("Suv — hayot manbai !")).toBe(3);
    expect(countWords("水是生命之源", "zh")).toBeGreaterThan(2);
  });

  it("raqamlar va imlo haqidagi koʻrsatmalar bor", () => {
    const uz = systemPrompt("Role", "uz");
    expect(uz).toContain("only if it is widely known and reliable");
    expect(uz).toContain("Never invent statistics");
    expect(uz).toContain("Do not mix English");
    expect(systemPrompt("Role", "en")).not.toContain("Do not mix English");
  });
});

const sentence = (words: number) => `${Array.from({ length: words }, () => "soʻz").join(" ")}.`;

/** Matn soʻrovlariga navbat bilan berilgan hajmlarni qaytaradi. */
function scripted(sizes: (number | Error)[]) {
  const mock = createProvider(env);
  const prompts: string[] = [];
  const provider: AiProvider = {
    id: mock.id,
    model: mock.model,
    json: (r) => mock.json(r),
    async text(r) {
      prompts.push(r.prompt);
      const next = sizes[Math.min(prompts.length - 1, sizes.length - 1)]!;
      if (next instanceof Error) throw next;
      // Sarlavha faqat birinchi javobda; keyingilari qoʻshimcha abzaslar.
      return { value: `${prompts.length === 1 ? "Sarlavha\n\n" : ""}${sentence(next)}`, usage: noUsage() };
    },
  };
  return { provider, prompts };
}

async function essay(sizes: (number | Error)[]) {
  const me = await client(env);
  const created = (await me.post("/api/jobs").send({ service: "essay", answers: essayAnswers({ words: 300 }), requestKey: "len-key-0001" }).expect(201)).body;
  const ai = scripted(sizes);
  await processNextJob({ db, env, ai: ai.provider });
  const job = (await me.get(`/api/jobs/${created.id}`).expect(200)).body;
  const row = await db.job.findUniqueOrThrow({ where: { id: created.id } });
  const calls = await db.apiUsage.findMany({ where: { jobId: created.id }, orderBy: { createdAt: "asc" } });
  return { job, row, prompts: ai.prompts, purposes: calls.map((c) => c.purpose) };
}

describe("hajm nazorati", () => {
  it("90% dan kam boʻlsa kengaytiradi va soʻz sonini Job ga yozadi", async () => {
    const { job, row, prompts, purposes } = await essay([200, 110]);
    expect(purposes).toEqual(["essay.write", "essay.expand"]);
    expect(prompts[1]).toContain("only 200 words");
    expect(prompts[1]).toContain("<draft>");
    expect(row.words).toBe(310);
    expect(job.words).toBe(310);
    expect(job.result.words).toBe(310);
  });

  it("yetarli (90%) boʻlsa qayta soʻramaydi", async () => {
    const { prompts, row } = await essay([270]);
    expect(prompts).toHaveLength(1);
    expect(row.words).toBe(270);
  });

  it("koʻpi bilan 2 marta davom ettiradi, qoʻshimchalar yigʻiladi", async () => {
    const { job, prompts } = await essay([100, 50, 20, 400]);
    expect(prompts).toHaveLength(3);
    expect(job.status).toBe("done");
    expect(job.words).toBe(170);
    expect(prompts[1]).toContain("about 200 words");
  });

  it("kengaytirish xato bersa, bor matn bilan tugaydi", async () => {
    const { job } = await essay([200, new Error("limit")]);
    expect(job.status).toBe("done");
    expect(job.words).toBe(200);
  });

  it("referatning har bir qisqa boʻlimi kengaytiriladi", async () => {
    const me = await client(env);
    await db.user.updateMany({ data: { realBalance: 100_000 } });
    const answers = { language: "uz", institution: "TDPU", subject: "Ekologiya", topic: "Suv resurslari", author: "Ali Valiyev", pages: 5 };
    const created = (await me.post("/api/jobs").send({ service: "referat", answers, requestKey: "len-key-0002" }).expect(201)).body;
    const ai = scripted([20]);
    await processNextJob({ db, env, ai: ai.provider });
    const job = (await me.get(`/api/jobs/${created.id}`).expect(200)).body;
    expect(job.status).toBe("done");
    expect(ai.prompts).toHaveLength(job.result.sections.length * 3);
    expect(job.words).toBe(job.result.words);
  });
});

describe("taqdimotning doimiy sarlavhalari", () => {
  beforeEach(() => addTemplate(env).then(() => undefined));
  it.each([
    ["uz", "Reja", "Xulosa", "Eʼtiboringiz uchun rahmat!"],
    ["ru", "План", "Заключение", "Спасибо за внимание!"],
    ["kk", "Жоспар", "Қорытынды", "Назарларыңызға рақмет!"],
  ])("%s: AI qaytargan sarlavha ishlatilmaydi", async (language, agenda, conclusion, thanks) => {
    const mock = createProvider(env);
    const english: AiProvider = {
      id: mock.id,
      model: mock.model,
      text: (r) => mock.text(r),
      async json(r) {
        const { value, usage } = await mock.json(r);
        const deck = value as unknown as { slides: { type: string; data: Record<string, unknown> }[] };
        deck.slides.find((s) => s.type === "plan")!.data = { title: "Outline", items: ["1‑‑ Birinchi", "• Ikkinchi", "Uchinchi"] };
        deck.slides.find((s) => s.type === "summary")!.data.title = "Conclusion and future";
        return { value, usage };
      },
    };
    const me = await client(env);
    const answers = { language, topic: "Quyosh energiyasi", refine: "no", slides: 8, planMode: "ai" };
    const created = (await me.post("/api/jobs").send({ service: "presentation", answers, requestKey: "title-key-0001" }).expect(201)).body;
    await processNextJob({ db, env, ai: english });
    const { result, words } = (await me.get(`/api/jobs/${created.id}`).expect(200)).body;
    expect(result.slides[1]).toMatchObject({ kind: "plan", data: { title: agenda, items: ["Birinchi", "Ikkinchi", "Uchinchi"] } });
    expect(result.slides.at(-2)).toMatchObject({ kind: "summary", data: { title: conclusion } });
    expect(result.slides.at(-1).data.title).toBe(thanks);
    expect(words).toBeNull();
  });
});
