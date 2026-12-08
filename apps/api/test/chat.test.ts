import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createProvider } from "../src/ai/index.js";
import { mockIntent } from "../src/chat/intent.js";
import { processNextJob } from "../src/jobs/worker.js";
import { addTemplate } from "./template-fixture.js";
import { client, db, resetDb, testEnv } from "./helpers.js";

const env = testEnv();
beforeEach(resetDb);
afterAll(() => db.$disconnect());

type Me = Awaited<ReturnType<typeof client>>;
const start = async (me: Me, message?: string) => (await me.post("/api/chat/threads").send(message ? { message } : {}).expect(201)).body;
const post = async (me: Me, id: string, path: string, body: object = {}) =>
  (await me.post(`/api/chat/threads/${id}/${path}`).send(body).expect(200)).body;

describe("niyatni aniqlash (mock)", () => {
  it.each([
    ["Biologiyadan referat", { service: "referat", subject: "Biologiya", quantity: 0 }],
    ["Fizikadan 10 sahifalik taqdimot", { service: "presentation", subject: "Fizika", quantity: 10 }],
    ["Kitob oʻqish haqida insho yozib ber", { service: "essay", topic: "Kitob oʻqish" }],
    ["Tarixdan mustaqil ish kerak", { service: "independent", subject: "Tarix" }],
    ["A biology report", { service: "referat" }],
  ["Реферат по биологии", { service: "referat" }],
  ["A 10 slide physics presentation", { service: "presentation", quantity: 10 }],
  ["salom", { service: "none" }],
  ])("%s", (message, expected) => {
    expect(mockIntent(message)).toMatchObject(expected);
  });
});

describe("chat orqali buyurtma", () => {
  it("savollarni birma-bir beradi, narxni koʻrsatib oddiy ish yaratadi", async () => {
    const me = await client(env);
    await addTemplate(env);
    let thread = await start(me, "Fizikadan 10 sahifalik taqdimot");
    expect(thread.state).toMatchObject({ service: "presentation", phase: "asking", stepId: "language" });
    expect(thread.state.answers).toMatchObject({ slides: 10, subject: "Fizika" });
    const id = thread.id;

    // Erkin yozilgan javoblar ham tushuniladi
    thread = await post(me, id, "messages", { text: "Oʻzbekcha (lotin)" });
    expect(thread.state.stepId).toBe("topic");
    thread = await post(me, id, "messages", { text: "Nyuton qonunlari" });
    expect(thread.state.stepId).toBe("author");
    thread = await post(me, id, "messages", { text: "xasan" });
    expect(thread.state.answers.author).toBe("Xasan");
    expect(thread.state.stepId).toBe("teacher");
    thread = await post(me, id, "messages", { text: "oʻtkazib yuborish" });
    expect(thread.state.answers.teacher).toBeUndefined();

    const asked: string[] = [];
    while (thread.state.phase === "asking") {
      asked.push(thread.state.stepId);
      thread = await post(me, id, "answer", { stepId: thread.state.stepId, value: null });
    }
    expect(asked).toEqual(["density", "template"]);
    expect(thread.state.phase).toBe("confirm");
    expect(await db.job.count()).toBe(0);

    thread = await post(me, id, "confirm", { expectedPrice: 3000 });
    expect(thread.state.phase).toBe("created");
    await post(me, id, "confirm");
    expect(await db.job.count()).toBe(1);
    await processNextJob({ db, env, ai: createProvider(env) });
    const job = (await me.get(`/api/jobs/${thread.state.jobId}`).expect(200)).body;
    expect(job).toMatchObject({ status: "done", service: "presentation", title: "Nyuton qonunlari" });
    expect(job.result.slides).toHaveLength(10);

    // Suhbat saqlanadi
    const list = (await me.get("/api/chat/threads").expect(200)).body;
    expect(list).toHaveLength(1);
    expect((await me.get(`/api/chat/threads/${id}`).expect(200)).body.messages.length).toBeGreaterThan(10);
  });

  it("tanlangan shablon chatda nomi bilan yoziladi; shablon yoʻq boʻlsa ish yaratilmaydi", async () => {
    const me = await client(env);
    const template = await addTemplate(env, { name: "Yashil dizayn" });
    let thread = await start(me, "Fizikadan 10 sahifalik taqdimot");
    const id = thread.id;
    for (const text of ["Oʻzbekcha (lotin)", "Nyuton qonunlari", "xasan", "oʻtkazib yuborish"]) thread = await post(me, id, "messages", { text });
    while (thread.state.phase === "asking") {
      const value = thread.state.stepId === "template" ? template.slug : null;
      thread = await post(me, id, "answer", { stepId: thread.state.stepId, value });
    }
    const said = (await me.get(`/api/chat/threads/${id}`).expect(200)).body.messages.map((m: { content: string }) => m.content);
    expect(said).toContain("Yashil dizayn");
    expect(said).not.toContain(template.slug);

    // Admin shablonni yashirdi: tasdiqlashda tushunarli xato, pul yechilmaydi
    await db.template.update({ where: { id: template.id }, data: { enabled: false } });
    const res = await me.post(`/api/chat/threads/${id}/confirm`).send({ expectedPrice: 3000 }).expect(400);
    expect(res.body.error).toBe("invalid_input");
    expect(await db.job.count()).toBe(0);
  });

  it("notoʻgʻri va eskirgan javoblarni qabul qilmaydi", async () => {
    const me = await client(env);
    let thread = await start(me, "salom");
    expect(thread.state.phase).toBe("idle");
    thread = await post(me, thread.id, "service", { service: "essay" });
    expect(thread.state.stepId).toBe("type");
    await me.post(`/api/chat/threads/${thread.id}/answer`).send({ stepId: "topic", value: "x" }).expect(409);
    await me.post(`/api/chat/threads/${thread.id}/answer`).send({ stepId: "type", value: "yoq-tur" }).expect(400);
    await me.post(`/api/chat/threads/${thread.id}/confirm`).send({}).expect(409);
    thread = await post(me, thread.id, "messages", { text: "nimadir" });
    expect(thread.state.stepId).toBe("type");
    thread = await post(me, thread.id, "messages", { text: "bekor qilish" });
    expect(thread.state.service).toBeNull();
  });

  it("pul yetmasa ish yaratilmaydi, suhbat tasdiqlashda qoladi", async () => {
    const me = await client(env);
    await db.user.updateMany({ data: { bonusBalance: 0 } });
    let thread = await start(me, "Kitob haqida insho");
    while (thread.state.phase === "asking") {
      const { stepId } = thread.state;
      thread = await post(me, thread.id, "answer", { stepId, value: stepId === "type" ? "free" : null });
    }
    const res = await me.post(`/api/chat/threads/${thread.id}/confirm`).send({}).expect(402);
    expect(res.body.error).toBe("insufficient_funds");
    expect(await db.job.count()).toBe(0);
  });

  it("birovning suhbatini koʻrsatmaydi", async () => {
    const owner = await client(env, "egasi");
    const thread = await start(owner, "salom");
    const other = await client(env, "begona");
    await other.get(`/api/chat/threads/${thread.id}`).expect(404);
    await other.post(`/api/chat/threads/${thread.id}/messages`).send({ text: "hi" }).expect(404);
    await other.delete(`/api/chat/threads/${thread.id}`).expect(404);
  });
});
