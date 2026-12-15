import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createStorage } from "../src/files/storage.js";
import { createBot } from "../src/telegram/bot.js";
import { db, resetDb, testEnv } from "./helpers.js";

const pdfState = { fail: false, calls: 0 };
vi.mock("../src/documents/pdf.js", () => ({
  findSoffice: () => "/fake/soffice",
  toPdf: async () => {
    pdfState.calls++;
    if (pdfState.fail) throw new Error("timeout");
    return Buffer.from("%PDF-fake");
  },
}));

const env = testEnv({ TELEGRAM_BOT_TOKEN: "123:TEST", TELEGRAM_BOT_USERNAME: "akadem_test_bot" });
const storage = createStorage(env.FILES_DIR);
beforeEach(async () => {
  await resetDb();
  pdfState.fail = false;
  pdfState.calls = 0;
});
afterAll(() => db.$disconnect());

function fakeTelegram() {
  const calls: { method: string; body: Record<string, unknown> }[] = [];
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    const method = String(url).split("/").pop()!;
    const body = init?.body instanceof FormData ? Object.fromEntries(init.body.entries()) : JSON.parse(String(init?.body ?? "{}"));
    calls.push({ method, body });
    return Response.json({ ok: true, result: { message_id: 77 } });
  }) as typeof fetch;
  return { calls, bot: createBot(db, env, fetcher)! };
}

async function makeJob(service: string, kind: "PPTX" | "DOCX", name: string) {
  const user = await db.user.create({ data: { name: "Ali", accounts: { create: { provider: "TELEGRAM", providerUserId: "555" } } } });
  const job = await db.job.create({ data: { userId: user.id, service, title: "Quyosh", input: {}, price: 0, status: "DONE", finishedAt: new Date() } });
  const storagePath = await storage.save(`jobs/${user.id}/${job.id}`, kind.toLowerCase(), Buffer.from("fayl"));
  await db.generatedFile.create({ data: { jobId: job.id, userId: user.id, kind, name, storagePath, size: 4 } });
  return job;
}

describe("taqdimot botga: PPTX va PDF", () => {
  it("avval PPTX (ogohlantirish izohi bilan), keyin PDF; fayl nomi bir xil", async () => {
    const tg = fakeTelegram();
    const job = await makeJob("presentation", "PPTX", "Quyosh.pptx");
    expect(await tg.bot.sendJob(job)).toBe("sent");
    const docs = tg.calls.filter((c) => c.method === "sendDocument");
    expect(docs).toHaveLength(2);
    expect(String(docs[0]!.body.caption)).toContain("Taqdimotingiz tayyor!");
    expect(String(docs[0]!.body.caption)).toContain("pastdagi PDF faylni oching");
    expect((docs[0]!.body.document as File).name).toBe("Quyosh.pptx");
    expect(docs[1]!.body.caption).toBe("📄 Telefonda ko'rish uchun PDF nusxa");
    expect((docs[1]!.body.document as File).name).toBe("Quyosh.pdf");
    expect(tg.calls.some((c) => c.method === "editMessageCaption")).toBe(false);
    expect(await db.generatedFile.count({ where: { jobId: job.id, kind: "PDF" } })).toBe(1);
  });

  it("PDF yasalmasa PPTX baribir boradi, izohdan PDF jumlasi olib tashlanadi", async () => {
    pdfState.fail = true;
    const tg = fakeTelegram();
    const job = await makeJob("presentation", "PPTX", "Quyosh.pptx");
    expect(await tg.bot.sendJob(job)).toBe("sent");
    expect(tg.calls.filter((c) => c.method === "sendDocument")).toHaveLength(1);
    const edit = tg.calls.find((c) => c.method === "editMessageCaption")!;
    expect(edit.body).toMatchObject({ message_id: 77, caption: "📊 Taqdimotingiz tayyor!" });
    expect((await db.job.findUniqueOrThrow({ where: { id: job.id } })).deliveredAt).not.toBeNull();
  });

  it("boshqa turlar (insho) oʻzgarmaydi: PDF yoʻq", async () => {
    const tg = fakeTelegram();
    const job = await makeJob("essay", "DOCX", "Insho.docx");
    await tg.bot.sendJob(job);
    expect(tg.calls.filter((c) => c.method === "sendDocument")).toHaveLength(1);
    expect(pdfState.calls).toBe(0);
  });
});
