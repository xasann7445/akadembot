import type request from "supertest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import pptxModule from "pptxgenjs";
import type { Template } from "@prisma/client";
import { FALLBACK_THEME, type DeckTheme } from "@akadembot/shared";
import type { Env } from "../src/env.js";
import { setUploadedTemplatesRoot } from "../src/documents/pptx.js";
import { importTemplate } from "../src/templates/import.js";
import { createTemplates } from "../src/templates/service.js";
import { db } from "./helpers.js";

type PptxClass = new () => {
  layout: string;
  addSlide: () => { background: { color: string }; addShape: (shape: string, options: object) => void };
  write: (options: { outputType: "nodebuffer" }) => Promise<unknown>;
};
const PptxGenJS = ((pptxModule as unknown as { default?: PptxClass }).default ?? pptxModule) as unknown as PptxClass;

/**
 * Kichik test shabloni (Canva uslubi): 1-slayd titul foni chetdagi bezak bilan, 2-slayd oddiy fon.
 * Ichki shablonlar yoʻq: testlar shablonni shu fayldan admin yuklash yoʻli bilan oladi.
 */
export async function templatePptx(colors: [string, string] = ["0B3D2E", "F4F1EA"]): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  const cover = pptx.addSlide();
  cover.background = { color: colors[0] };
  cover.addShape("rect", { x: 0, y: 6.9, w: 13.33, h: 0.6, fill: { color: "F2B441" } });
  pptx.addSlide().background = { color: colors[1] };
  return (await pptx.write({ outputType: "nodebuffer" })) as Buffer;
}

/** Shablonni admin yuklagandek import qiladi va (odatda) yoqadi. */
export async function addTemplate(env: Env, options: { name?: string; enabled?: boolean; category?: "minimal" | "science"; colors?: [string, string] } = {}): Promise<Template> {
  const templates = createTemplates(db, env);
  setUploadedTemplatesRoot(templates.root);
  const name = options.name ?? "Test shablon";
  const row = await templates.upload({ file: await templatePptx(options.colors), filename: `${name}.pptx`, name, category: options.category, adminId: "test" });
  await templates.idle();
  const ready = await db.template.findUniqueOrThrow({ where: { id: row.id } });
  if (ready.status !== "ready") throw new Error(`test shablon import boʻlmadi: ${ready.error}`);
  return options.enabled === false ? ready : db.template.update({ where: { id: row.id }, data: { enabled: true } });
}

/** Test shablonidan import qilingan dizayn (bazasiz): bezak va xavfsiz hudud bilan, sigʻish testlari uchun. */
export async function importedTheme(): Promise<DeckTheme> {
  const dir = mkdtempSync(path.join(tmpdir(), "akadembot-theme-"));
  setUploadedTemplatesRoot(dir);
  const { theme } = await importTemplate({
    pptx: await templatePptx(),
    id: "testtheme",
    name: { uz: "Test", ru: "Test", en: "Test" },
    assetsDir: path.join(dir, "testtheme", "assets"),
    previewDir: path.join(dir, "testtheme", "previews"),
    assetRef: (file) => `@testtheme/${file}`,
    previewUrl: (n) => `/p/${n}.jpg`,
  });
  return theme;
}

/** Rasmsiz (kodda) mavzular: renderer va sigʻish testlari uchun, bazasiz. */
export const TEST_THEMES: DeckTheme[] = [
  { ...FALLBACK_THEME, id: "test-light" },
  { ...FALLBACK_THEME, id: "test-dark", bg: "111827", surface: "1F2937", title: "F9FAFB", text: "E5E7EB", accent: "F59E0B", onAccent: "111111" },
];

/** Matn tayyor boʻlgach foydalanuvchi shablonni tasdiqlaydi (slug berilmasa — birinchi faol shablon). Yangilangan ish qaytadi. */
export async function confirmDeck(user: { get: (url: string) => request.Test; post: (url: string) => request.Test }, jobId: string, slug?: string) {
  const chosen = slug ?? ((await user.get(`/api/jobs/${jobId}/templates`).expect(200)).body.items[0].id as string);
  return (await user.post(`/api/jobs/${jobId}/confirm`).send({ template: chosen }).expect(200)).body;
}
