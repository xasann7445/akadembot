import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import JSZip from "jszip";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { MIN_SAFE, dragSafe, safeProblem, type SafeArea } from "@akadembot/shared";
import { createProvider } from "../src/ai/index.js";
import { processNextJob } from "../src/jobs/worker.js";
import { addTemplate, confirmDeck } from "./template-fixture.js";
import { client, db, download, resetDb, testEnv } from "./helpers.js";

// PDF LibreOffice bilan saqlangan .pptx dan yasaladi: qaysi fayl berilganini yozib olamiz (LibreOffice testda yoʻq).
const converted: Buffer[] = [];
vi.mock("../src/documents/pdf.js", () => ({
  findSoffice: (p?: string) => p ?? null,
  toPdf: async (_soffice: string, input: string) => {
    converted.push(readFileSync(input));
    return Buffer.from("%PDF-1.4 test");
  },
}));

const soffice = path.join(tmpdir(), "akadembot-soffice-test");
writeFileSync(soffice, "");
const env = testEnv({ SOFFICE_PATH: soffice });
const deps = { db, env, ai: createProvider(env) };
beforeEach(() => {
  converted.length = 0;
  return resetDb();
});
afterAll(() => db.$disconnect());

const EMU = 914400;
const W = 13.333;
const H = 7.5;

/** Slayddagi matnli shakllar (duymda) */
async function textShapes(zip: JSZip, file: string) {
  const xml = await zip.file(file)!.async("string");
  return [...xml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)]
    .map((m) => m[0])
    .filter((sp) => /<a:t>[^<]+<\/a:t>/.test(sp))
    .map((sp) => {
      const off = /<a:off x="(-?\d+)" y="(-?\d+)"\/>/.exec(sp)!;
      const ext = /<a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(sp)!;
      const text = [...sp.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((t) => t[1]).join("");
      return { text, x: +off[1]! / EMU, y: +off[2]! / EMU, w: +ext[1]! / EMU, h: +ext[2]! / EMU };
    });
}

const inches = (a: SafeArea) => ({ x: (a.x / 100) * W, y: (a.y / 100) * H, r: ((a.x + a.w) / 100) * W, b: ((a.y + a.h) / 100) * H });

describe("ramkani sudrash (dragSafe)", () => {
  const a = { x: 10, y: 10, w: 85, h: 80 };
  it("ichidan surish: oʻlcham oʻzgarmaydi, slayddan chiqmaydi", () => {
    expect(dragSafe(a, "move", 3.4, -2.6)).toEqual({ x: 13, y: 7, w: 85, h: 80 });
    expect(dragSafe(a, "move", 50, 50)).toEqual({ x: 15, y: 20, w: 85, h: 80 });
    expect(dragSafe(a, "move", -50, -50)).toEqual({ x: 0, y: 0, w: 85, h: 80 });
  });
  it("tomon va burchaklar: qarama-qarshi tomon joyida, MIN_SAFE dan kichik emas, slayddan chiqmaydi", () => {
    expect(dragSafe(a, "e", 3, 0)).toEqual({ x: 10, y: 10, w: 88, h: 80 });
    expect(dragSafe(a, "e", 30, 0)).toEqual({ x: 10, y: 10, w: 90, h: 80 });
    expect(dragSafe(a, "e", -30, 0).w).toBe(55);
    expect(dragSafe(a, "e", -90, 0).w).toBe(MIN_SAFE.w);
    expect(dragSafe(a, "w", -4, 0)).toEqual({ x: 6, y: 10, w: 89, h: 80 });
    expect(dragSafe(a, "w", 90, 0)).toEqual({ x: 95 - MIN_SAFE.w, y: 10, w: MIN_SAFE.w, h: 80 });
    expect(dragSafe(a, "n", 0, -30)).toEqual({ x: 10, y: 0, w: 85, h: 90 });
    expect(dragSafe(a, "s", 0, -90)).toEqual({ x: 10, y: 10, w: 85, h: MIN_SAFE.h });
    expect(dragSafe(a, "nw", 100, 100)).toEqual({ x: 95 - MIN_SAFE.w, y: 90 - MIN_SAFE.h, w: MIN_SAFE.w, h: MIN_SAFE.h });
    expect(MIN_SAFE).toEqual({ w: 45, h: 45 });
    expect(dragSafe(a, "se", 100, 100)).toEqual({ x: 10, y: 10, w: 90, h: 90 });
    for (const h of ["move", "n", "s", "e", "w", "ne", "nw", "se", "sw"] as const)
      for (const [dx, dy] of [[-200, -200], [200, 200], [7.7, -3.3]]) expect(safeProblem(dragSafe(a, h, dx!, dy!)), `${h} ${dx},${dy}`).toBeNull();
  });
});

describe("admin saqlagan xavfsiz hudud", () => {
  it("botda yasalgan .pptx da aynan shu hudud ishlatiladi; PDF shu .pptx dan yasaladi", async () => {
    const admin = await client(env);
    const row = await addTemplate(env);
    // Kontent va titul hududi alohida, chetga surilgan (avtomatikdan farqli)
    const safe = { x: 17, y: 4, w: 80, h: 80 };
    const coverSafe = { x: 2, y: 20, w: 82, h: 78 };
    const saved = (await admin.put(`/api/admin/templates/${row.id}/design`).send({ safe, coverSafe }).expect(200)).body;
    expect(saved.design).toMatchObject({ safe, coverSafe });

    const job = (await admin.post("/api/jobs").send({ service: "presentation", answers: { language: "uz", topic: "Suv resurslari", refine: "no", subject: "Ekologiya", teacher: "N. Rahimova", planMode: "ai", chapters: 4, density: "short", template: "test-shablon", slides: 10 }, requestKey: "safe-key-0001" }).expect(201)).body;
    await processNextJob(deps);
    await confirmDeck(admin, job.id, "test-shablon");
    const done = (await admin.get(`/api/jobs/${job.id}`).expect(200)).body;
    expect(done.status).toBe("done");
    expect(done.result.themeData.design).toMatchObject({ safe, coverSafe });

    const pptx = await download(admin.get(`/api/files/${done.files[0].id}`));
    const zip = await JSZip.loadAsync(pptx);
    const kinds = (done.result.slides as { kind: string }[]).map((s) => s.kind);
    let checked = 0;
    const tops: number[] = [];
    for (const [i, kind] of kinds.entries()) {
      const area = inches(kind === "title" || kind === "thanks" ? coverSafe : safe);
      const shapes = await textShapes(zip, `ppt/slides/slide${i + 1}.xml`);
      expect(shapes.length, kind).toBeGreaterThan(0);
      let topMost = Infinity;
      for (const s of shapes) {
        // Sahifa raqami dizayn boʻyicha hudud ostida turadi
        if (s.text === String(i + 1) && s.y >= area.b - 0.05) continue;
        const at = `${i + 1}-slayd (${kind}) «${s.text.slice(0, 20)}»`;
        expect(s.x, at).toBeGreaterThanOrEqual(area.x - 0.02);
        expect(s.y, at).toBeGreaterThanOrEqual(area.y - 0.02);
        expect(s.x + s.w, at).toBeLessThanOrEqual(area.r + 0.02);
        expect(s.y + s.h, at).toBeLessThanOrEqual(area.b + 0.02);
        topMost = Math.min(topMost, s.y);
        checked++;
      }
      if (kind !== "title" && kind !== "thanks") tops.push(topMost - area.y);
    }
    expect(checked).toBeGreaterThan(20);
    // Hudud kattalashtirilmagan: sarlavhali kontent slaydlari hudud tepasidan boshlanadi (avtomatik hududdan emas)
    expect(tops.filter((t) => t < 0.2).length).toBeGreaterThan(tops.length / 2);

    await admin.post(`/api/jobs/${job.id}/pdf`).expect(200);
    expect(converted).toHaveLength(1);
    expect(converted[0]!.equals(pptx)).toBe(true);
  });

  it("slayddan chiqadigan yoki juda kichik hudud saqlanmaydi (kattalashtirilmaydi ham)", async () => {
    const admin = await client(env);
    const row = await addTemplate(env);
    expect((await admin.put(`/api/admin/templates/${row.id}/design`).send({ safe: { x: 25, y: 5, w: 80, h: 80 } }).expect(400)).body.error).toBe("invalid_input");
    expect((await admin.put(`/api/admin/templates/${row.id}/design`).send({ coverSafe: { x: 5, y: 5, w: 40, h: 80 } }).expect(400)).body.error).toBe("safe_too_small");
    const d = (await admin.get(`/api/admin/templates/${row.id}`).expect(200)).body;
    expect(d.design.safe).toBeUndefined();
    expect(d.design.coverSafe).toBeUndefined();
  });
});
