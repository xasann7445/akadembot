import mammoth from "mammoth";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createProvider } from "../src/ai/index.js";
import { claimJob, processNextJob } from "../src/jobs/worker.js";
import { client, db, download, essayAnswers, resetDb, testEnv, user } from "./helpers.js";

const env = testEnv();
const deps = { db, env, ai: createProvider(env) };
beforeEach(resetDb);
afterAll(() => db.$disconnect());

const create = async (me: Awaited<ReturnType<typeof client>>, key = "job-key-0001") =>
  (await me.post("/api/jobs").send({ service: "essay", answers: essayAnswers({ author: "Ali Valiyev" }), requestKey: key }).expect(201)).body;

describe("navbat va insho", () => {
  it("ishni bajaradi, .docx beradi va pulni capture qiladi", async () => {
    const me = await client(env);
    const job = await create(me);
    expect(await processNextJob(deps)).toBe(true);
    expect(await processNextJob(deps)).toBe(false);

    const done = (await me.get(`/api/jobs/${job.id}`).expect(200)).body;
    expect(done.status).toBe("done");
    expect(done.progress).toBe(100);
    expect(done.result.words).toBeGreaterThan(350);
    expect(done.result.words).toBeLessThan(700);

    const file = await download(me.get(`/api/files/${done.files[0].id}`));
    const { value } = await mammoth.extractRawText({ buffer: file });
    expect(value).toContain("Ali Valiyev");
    expect(value).toContain("Kitob oʻqishning foydasi");

    expect((await db.job.findUniqueOrThrow({ where: { id: job.id } })).chargeState).toBe("CAPTURED");
    expect((await user(me.id)).bonusBalance).toBe(1000);
    expect(await db.notification.count({ where: { userId: me.id } })).toBe(1);
    expect(await db.apiUsage.count({ where: { jobId: job.id, purpose: "essay.write" } })).toBe(1);
  });

  it("xato boʻlsa pulni bir marta qaytaradi", async () => {
    const me = await client(env);
    const job = await create(me);
    await processNextJob({ ...deps, generators: { essay: async () => Promise.reject(new Error("AI yiqildi")) } });
    const failed = (await me.get(`/api/jobs/${job.id}`)).body;
    expect(failed).toMatchObject({ status: "failed", refunded: true, error: "generation_failed" });
    expect((await user(me.id)).bonusBalance).toBe(3000);
    expect(await db.ledgerEntry.count({ where: { type: "REFUND" } })).toBe(1);
  });

  it("parallel ishchilar bitta ishni ikki marta olmaydi", async () => {
    const me = await client(env);
    await create(me);
    const claimed = await Promise.all([claimJob(db), claimJob(db), claimJob(db)]);
    expect(claimed.filter(Boolean)).toHaveLength(1);
  });

  it("egasiz qolgan ishni qayta oladi, 3 urinishdan keyin bekor qiladi", async () => {
    const me = await client(env);
    const job = await create(me);
    await claimJob(db);
    expect(await claimJob(db)).toBeNull();
    await db.job.update({ where: { id: job.id }, data: { lockedAt: new Date(Date.now() - 10 * 60_000), attempts: 3 } });
    await processNextJob(deps);
    expect((await db.job.findUniqueOrThrow({ where: { id: job.id } })).status).toBe("FAILED");
    expect((await user(me.id)).bonusBalance).toBe(3000);
  });

  it("SSE tayyor ish holatini beradi", async () => {
    const me = await client(env);
    const job = await create(me);
    await processNextJob(deps);
    const res = await me.get(`/api/jobs/${job.id}/events`).expect(200);
    expect(res.headers["content-type"]).toContain("text/event-stream");
    expect(res.text).toContain("event: snapshot");
    expect(res.text).toContain('"status":"done"');
  });

  it("faol ish oʻchmaydi, tayyor ish roʻyxatdan va diskdan oʻchadi; begonaga koʻrinmaydi", async () => {
    const me = await client(env);
    const other = await client(env, "begona");
    const job = await create(me);
    await me.delete(`/api/jobs/${job.id}`).expect(409);
    await processNextJob(deps);
    const file = (await me.get(`/api/jobs/${job.id}`)).body.files[0];
    await other.get(`/api/files/${file.id}`).expect(404);
    await other.delete(`/api/jobs/${job.id}`).expect(404);
    await me.delete(`/api/jobs/${job.id}`).expect(200);
    expect((await me.get("/api/jobs")).body.jobs).toHaveLength(0);
    await me.get(`/api/files/${file.id}`).expect(404);
  });
});
