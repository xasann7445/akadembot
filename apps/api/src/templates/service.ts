import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Template } from "@prisma/client";
import type { TemplateCategory } from "@akadembot/shared";
import type { Db } from "../db.js";
import type { Env } from "../env.js";
import { HttpError } from "../lib/errors.js";
import { analyzePptx, type Analysis } from "./analyze.js";
import { ImportError, LIMITS, importTemplate, openPptx, slug as slugify } from "./import.js";
import { renderPreviews } from "./previews.js";
import { storedDesign, themeOf } from "./themes.js";

/** Xato kodi → admin koʻradigan matn. */
const ERRORS: Record<string, string> = {
  file_too_large: "Fayl 60 MB dan katta.",
  not_pptx: "Bu haqiqiy .pptx fayl emas yoki buzuq.",
  zip_bomb: "Fayl juda katta ochiladi (hajm yoki fayllar soni chegaradan oshdi).",
  unsafe_xml: "Faylda xavfli XML (DOCTYPE/ENTITY) bor.",
  too_few_slides: "Shablonda kamida 2 slayd boʻlishi kerak.",
  import_timeout: "Import 5 daqiqada tugamadi.",
};
const message = (error: unknown) => (error instanceof ImportError ? `${ERRORS[error.code] ?? error.code}${error.message && error.message !== error.code ? ` (${error.message})` : ""}` : "Import xatosi. Fayl buzuq boʻlishi mumkin.");

interface Upload {
  file: Buffer;
  filename: string;
  name?: string;
  description?: string;
  category?: TemplateCategory;
  source?: string;
  license?: string;
  author?: string;
  adminId: string;
}

/**
 * Yuklangan shablonlar: fayllar FILES_DIR/templates/<id>/ da (source.pptx, assets/, previews/).
 * Import fon ishi sifatida bajariladi; bir vaqtda bitta (kutubxona navbati).
 */
export function createTemplates(db: Db, env: Env) {
  const root = path.join(env.FILES_DIR, "templates");
  const dir = (id: string) => {
    if (!/^[a-z0-9]+$/i.test(id)) throw new HttpError(404, "not_found");
    return path.join(root, id);
  };
  let pending = Promise.resolve();

  async function run(id: string) {
    const row = await db.template.findUnique({ where: { id } });
    if (!row || !row.sourcePath) return;
    try {
      const pptx = await readFile(path.join(env.FILES_DIR, row.sourcePath));
      // Admin fon slaydlarini qoʻlda tanlagan boʻlsa, dizayn shu slaydlardan olinadi.
      const design = storedDesign(row);
      const roles = { cover: design.coverSlide, content: design.contentSlide };
      const { theme, picked } = await Promise.race([
        importTemplate({
          pptx,
          id: row.slug,
          name: { uz: row.name, ru: row.name, en: row.name },
          assetsDir: path.join(dir(id), "assets"),
          previewDir: path.join(dir(id), "previews"),
          assetRef: (file) => `@${id}/${file}`,
          previewUrl: (n) => `/api/templates/${id}/preview/preview-${n}.jpg?v=${Date.now()}`,
          roles,
        }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new ImportError("import_timeout")), LIMITS.timeoutMs + 10_000).unref()),
      ]);
      const analysis: Analysis = { ...(await analyzePptx(await openPptx(pptx))), picked };
      const ready = await db.template.update({ where: { id }, data: { status: "ready", error: null, theme: theme as never, analysis: analysis as never } });
      // Namuna rasmlar admin sozlamalari (rang, shrift, hudud) bilan qayta yasaladi
      await refresh(ready);
    } catch (error) {
      console.error("templates import:", error instanceof ImportError ? error.code : (error as Error).message);
      await db.template.update({ where: { id }, data: { status: "failed", error: message(error) } }).catch(() => {});
    }
  }

  /** Namuna rasmlarni (titul + 2 slayd) hozirgi dizayn bilan qayta yasaydi; xato boʻlsa eski rasmlar qoladi. */
  async function refresh(row: Template): Promise<void> {
    const theme = themeOf(row);
    if (!theme) return;
    try {
      await renderPreviews(theme, path.join(dir(row.id), "assets"), path.join(dir(row.id), "previews"));
    } catch (error) {
      console.error("templates previews:", (error as Error).message);
    }
  }

  const enqueue = (id: string) => {
    pending = pending.then(() => run(id)).catch(() => {});
    return pending;
  };

  /** Fayl avval tekshiriladi (ZIP, hajm), keyin saqlanadi. */
  async function check(file: Buffer) {
    if (file.length > LIMITS.maxBytes) throw new HttpError(413, "file_too_large");
    try {
      await openPptx(file);
    } catch (error) {
      if (error instanceof ImportError) throw new HttpError(400, error.code === "file_too_large" ? "file_too_large" : error.code === "zip_bomb" ? "template_zip_bomb" : "template_not_pptx");
      throw error;
    }
  }

  return {
    root,
    dir,
    refreshPreviews: refresh,
    /** Sinov va yopilish uchun: navbatdagi importlar tugashini kutadi. */
    idle: () => pending,

    async upload(input: Upload): Promise<Template> {
      await check(input.file);
      const base = path.basename(input.filename).replace(/\.pptx$/i, "");
      const name = (input.name?.trim() || base).slice(0, 80) || "Shablon";
      let slug = slugify(name);
      for (let n = 2; await db.template.findUnique({ where: { slug } }); n++) slug = `${slugify(name)}-${n}`;
      const position = ((await db.template.aggregate({ _max: { position: true } }))._max.position ?? -1) + 1;
      const row = await db.template.create({
        data: {
          slug,
          name,
          description: input.description || null,
          category: input.category ?? "minimal",
          status: "processing",
          position,
          source: input.source || null,
          license: input.license || null,
          author: input.author || null,
          uploadedById: input.adminId,
        },
      });
      const sourcePath = path.posix.join("templates", row.id, "source.pptx");
      await mkdir(dir(row.id), { recursive: true });
      await writeFile(path.join(env.FILES_DIR, sourcePath), input.file);
      const saved = await db.template.update({ where: { id: row.id }, data: { sourcePath } });
      void enqueue(row.id);
      return saved;
    },

    /** Faylni almashtiradi: yangi fayl qayta tahlil qilinadi. Shablon tayyor boʻlguncha yashirinadi. */
    async replaceFile(id: string, file: Buffer): Promise<Template> {
      const row = await db.template.findUnique({ where: { id } });
      if (!row) throw new HttpError(404, "not_found");
      if (row.status === "processing") throw new HttpError(409, "template_busy");
      await check(file);
      const sourcePath = path.posix.join("templates", row.id, "source.pptx");
      await mkdir(dir(row.id), { recursive: true });
      await writeFile(path.join(env.FILES_DIR, sourcePath), file);
      // Yangi faylda slaydlar boshqacha: tanlangan fon slaydlari unutiladi, ranglar va hudud qoladi.
      const { coverSlide: _cover, contentSlide: _content, ...keep } = storedDesign(row);
      const updated = await db.template.update({ where: { id }, data: { sourcePath, status: "processing", error: null, enabled: false, design: keep as never } });
      void enqueue(id);
      return updated;
    },

    /** Qayta import (xato boʻlganda yoki namuna slaydlar oʻzgarganda). */
    async reimport(id: string): Promise<Template> {
      const row = await db.template.findUnique({ where: { id } });
      if (!row) throw new HttpError(404, "not_found");
      if (row.status === "processing") throw new HttpError(409, "template_busy");
      const updated = await db.template.update({ where: { id }, data: { status: "processing", error: null } });
      void enqueue(id);
      return updated;
    },

    async retry(id: string): Promise<Template> {
      return this.reimport(id);
    },

    /** Server qayta ishga tushganda yarim qolgan importlar davom ettiriladi. */
    async resume() {
      const rows = await db.template.findMany({ where: { status: "processing" }, select: { id: true } });
      for (const { id } of rows) void enqueue(id);
    },

    /** Shablon papkasini (asl .pptx, bezak rasmlari, previewlar) volume dan butunlay oʻchiradi. */
    async remove(id: string) {
      await rm(dir(id), { recursive: true, force: true });
    },

    /** Yuklangan shablon fayli (asset yoki preview) yoʻli; yoʻl chiqib ketmaydi. */
    file(id: string, kind: "assets" | "previews", name: string): string {
      if (!/^[\w.-]{1,80}$/.test(name) || name.startsWith(".")) throw new HttpError(404, "not_found");
      return path.join(dir(id), kind, name);
    },
  };
}

export type Templates = ReturnType<typeof createTemplates>;
