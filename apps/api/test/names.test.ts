import { capitalizeName, findWizard, profileAnswers, validateAnswers } from "@akadembot/shared";
import mammoth from "mammoth";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createProvider } from "../src/ai/index.js";
import { processNextJob } from "../src/jobs/worker.js";
import { client, db, download, essayAnswers, resetDb, testEnv } from "./helpers.js";
import { addTemplate } from "./template-fixture.js";

const env = testEnv();
const deps = { db, env, ai: createProvider(env) };
beforeEach(resetDb);
afterAll(() => db.$disconnect());

const SERVICES = ["presentation", "referat", "independent", "essay"] as const;

describe("ismlar", () => {
  it.each([
    ["xasan", "Xasan"],
    ["  xasan   yarashov ", "Xasan Yarashov"],
    ["a.karimova", "A.Karimova"],
    ["abdulla-qori", "Abdulla-Qori"],
    ["oʻtkir hoshimov", "Oʻtkir Hoshimov"],
    ["xasan anvar oʻgʻli", "Xasan Anvar oʻgʻli"],
    ["nilufar karim qizi", "Nilufar Karim qizi"],
    ["иван петров", "Иван Петров"],
    ["McDonald", "McDonald"],
  ])("%j → %s", (input, expected) => expect(capitalizeName(input)).toBe(expected));

  it.each(SERVICES)("%s wizardida tayyorlovchi qadami bor va profildan toʻladi", (service) => {
    const wizard = findWizard(service)!;
    const ids = wizard.steps.map((s) => s.id);
    expect(wizard.steps.find((s) => s.id === "author")?.title.uz).toBe("Tayyorlovchi (sizning ismingiz)");
    expect(profileAnswers(wizard, "xasan")).toEqual({ author: "Xasan" });
    expect(ids).not.toContain("student");
    if (service !== "essay") {
      expect(ids.indexOf("author")).toBeLessThan(ids.indexOf("teacher"));
      const teacher = wizard.steps.find((s) => s.id === "teacher")!;
      expect(teacher).toMatchObject({ optional: true, title: { uz: "Oʻqituvchi ism-sharifi" } });
    }
  });

  it("server ismlarni bosh harf bilan saqlaydi", () => {
    const { answers } = validateAnswers(findWizard("presentation")!, { topic: "suv", author: "xasan", teacher: "n. rahimova" });
    expect(answers).toMatchObject({ topic: "suv", author: "Xasan", teacher: "N. Rahimova" });
  });
});

async function generate(service: (typeof SERVICES)[number], names: { author?: string; teacher?: string }) {
  const me = await client(env);
  await db.user.updateMany({ data: { realBalance: 100_000 } });
  const base = {
    presentation: { language: "uz", topic: "Suv resurslari", refine: "no", slides: 8 },
    referat: { language: "uz", institution: "TDPU", subject: "Ekologiya", topic: "Suv resurslari", pages: 5 },
    independent: { language: "uz", institution: "TDPU", subject: "Ekologiya", topic: "Suv resurslari", pages: 5 },
    essay: essayAnswers(),
  }[service];
  const created = (await me.post("/api/jobs").send({ service, answers: { ...base, ...names }, requestKey: "name-key-0001" }).expect(201)).body;
  await processNextJob(deps);
  const job = (await me.get(`/api/jobs/${created.id}`).expect(200)).body;
  expect(job.status).toBe("done");
  if (service === "presentation") return { text: ((job.result.slides[0].data.meta ?? []) as string[]).join("\n") };
  const file = await download(me.get(`/api/files/${job.files[0].id}`));
  return { text: (await mammoth.extractRawText({ buffer: file })).value };
}

describe("titul", () => {
  // Taqdimot uchun kamida bitta yoqilgan shablon kerak (ichki shablonlar yoʻq).
  beforeEach(() => addTemplate(env).then(() => undefined));
  it.each(SERVICES)("%s: faqat kiritilgan ism yoziladi", async (service) => {
    const { text } = await generate(service, { author: "xasan" });
    expect(text).toContain("Tayyorladi:");
    expect(text).toContain("Xasan");
    expect(text).not.toContain("Test foydalanuvchi");
    expect(text).not.toContain("Qabul qildi");
  });

  it.each(SERVICES)("%s: ism boʻsh boʻlsa qator chiqmaydi", async (service) => {
    const { text } = await generate(service, { author: "", teacher: "" });
    expect(text).not.toContain("Tayyorladi");
    expect(text).not.toContain("Qabul qildi");
    expect(text).not.toContain("Test foydalanuvchi");
  });

  it.each(["presentation", "referat"] as const)("%s: faqat oʻqituvchi boʻlsa, faqat uning qatori chiqadi", async (service) => {
    const { text } = await generate(service, { teacher: "a. sodiqov" });
    expect(text).toContain("Qabul qildi:");
    expect(text).toContain("A. Sodiqov");
    expect(text).not.toContain("Tayyorladi");
  });
});

describe("chatda ismlar", () => {
  it.each(SERVICES)("%s: avval ism, keyin oʻqituvchi alohida soʻraladi", async (service) => {
    const me = await client(env);
    let thread = (await me.post("/api/chat/threads").send({}).expect(201)).body;
    const post = async (path: string, body: object) => (await me.post(`/api/chat/threads/${thread.id}/${path}`).send(body).expect(200)).body;
    thread = await post("service", { service });

    const required: Record<string, unknown> = { type: "free", topic: "Suv resurslari", institution: "TDPU", subject: "Ekologiya" };
    while (thread.state.stepId !== "author") {
      const { stepId } = thread.state;
      thread = await post("answer", { stepId, value: required[stepId] ?? null });
    }
    expect(thread.messages.at(-1).content).toBe("Ismingiz nima? (titulga yoziladi)");
    thread = await post("messages", { text: "xasan" });
    expect(thread.state.answers.author).toBe("Xasan");
    expect(thread.state.answers.teacher).toBeUndefined();
    if (service === "essay") return;

    expect(thread.state.stepId).toBe("teacher");
    expect(thread.messages.at(-1).content).toBe("Oʻqituvchi ism-sharifi? (ixtiyoriy, oʻtkazib yuborish mumkin)");
    thread = await post("messages", { text: "oʻtkazib yuborish" });
    expect(thread.state.answers).toMatchObject({ author: "Xasan" });
    expect(thread.state.answers.teacher).toBeUndefined();
  });
});
