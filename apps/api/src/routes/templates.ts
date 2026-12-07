import { createReadStream, existsSync } from "node:fs";
import type { Prisma, Template } from "@prisma/client";
import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { SLIDE_TYPES, TEMPLATE_CATEGORIES, defaultPlaceholders, readTypePlaceholders, type AdminTemplateDetailDto, type SlideType, type TemplateDto } from "@akadembot/shared";
import { audit } from "../admin/audit.js";
import { isAdmin } from "../auth/admin.js";
import { requireAuth } from "../auth/session.js";
import type { Db } from "../db.js";
import type { Env } from "../env.js";
import { singleFile } from "../files/upload.js";
import { HttpError } from "../lib/errors.js";
import { parse } from "../lib/validate.js";
import { buildPptx } from "../documents/pptx.js";
import { sampleDeck } from "../presentation/sample.js";
import type { Analysis } from "../templates/analyze.js";
import { LIMITS } from "../templates/import.js";
import { ensureLayouts, missingRequired, replaceLayouts, type LayoutEntry } from "../templates/layouts.js";
import type { Templates } from "../templates/service.js";
import { ensureBuiltins, themeOf, templateUsage, tierAvailability, toAdminDto, toPublicDto, visibleTemplates } from "../templates/themes.js";

const id = z.string().regex(/^[A-Za-z0-9]{1,40}$/);
const tier = z.enum(["standard", "premium"]);
const anyTier = z.enum(["standard", "premium", "both"]);
const text = (max: number) => z.string().trim().max(max).optional();
const category = z.enum(TEMPLATE_CATEGORIES);
const uploadFields = z.object({ name: text(80), description: text(500), category: category.optional(), tier: anyTier.default("both"), source: text(300), license: text(200), author: text(120) });
const patchBody = z
  .object({
    name: z.string().trim().min(1).max(80),
    description: z.string().trim().max(500).nullable(),
    category,
    tier: anyTier,
    source: text(300).nullable(),
    license: text(200).nullable(),
    author: text(120).nullable(),
    enabled: z.boolean(),
    position: z.number().int().min(0).max(100_000),
  })
  .partial();
const listQuery = z.object({
  q: z.string().trim().max(80).optional(),
  category: category.optional(),
  tier: anyTier.optional(),
  status: z.enum(["active", "inactive", "processing", "failed"]).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(5).max(100).default(15),
});
const layoutsBody = z.object({
  layouts: z
    .array(z.object({ slideType: z.enum(SLIDE_TYPES), slideIndex: z.number().int().min(0).max(500), placeholders: z.record(z.string(), z.unknown()) }))
    .max(SLIDE_TYPES.length),
});
const moveBody = z.object({ direction: z.enum(["up", "down"]) });

/** Brauzer keshi: fayl nomi oʻzgarmas (versiya ?v= bilan), shuning uchun uzoq. */
const CACHE = "public, max-age=86400, stale-while-revalidate=604800";

/** Admin boʻlmaganga 403 (yoki kirmaganga 401). */
const adminOnly = (env: Env): RequestHandler => (req, _res, next) => {
  if (!req.user || !isAdmin(req.user, env)) {
    // Yuklanayotgan fayl oʻqib tashlanadi, aks holda ulanish uzilib qoladi.
    req.resume();
    throw new HttpError(req.user ? 403 : 401, req.user ? "forbidden" : "unauthorized");
  }
  next();
};

export function templateRoutes(db: Db, env: Env, templates: Templates) {
  const router = Router();

  // ----- Ommaviy: wizard uchun roʻyxat, rasm va preview -----
  router.get("/templates", requireAuth, async (req, res) => {
    const t = parse(z.object({ tier }), { tier: req.query.tier });
    const list = await visibleTemplates(db, t.tier);
    res.json({ items: list.map((x) => toPublicDto(x.row, x.theme, t.tier)) satisfies TemplateDto[] });
  });

  router.get("/templates/tiers", requireAuth, async (_req, res) => {
    res.json(await tierAvailability(db));
  });

  const sendFile = (kind: "assets" | "previews", ext: RegExp) => (req: import("express").Request, res: import("express").Response) => {
    const tid = id.safeParse(req.params.id);
    if (!tid.success) throw new HttpError(404, "not_found");
    const name = String(req.params.file ?? "");
    if (!ext.test(name)) throw new HttpError(404, "not_found");
    const file = templates.file(tid.data, kind, name);
    if (!existsSync(file)) throw new HttpError(404, "not_found");
    res.setHeader("Cache-Control", CACHE);
    res.type(name.endsWith(".png") ? "image/png" : "image/jpeg");
    createReadStream(file).pipe(res);
  };
  // Rasm va preview shablon rasmi: sessiyasiz ham ochiladi (<img> uchun), nomlari taxmin qilinmaydi.
  router.get("/templates/:id/asset/:file", sendFile("assets", /^[\w-]+\.(png|jpg)$/));
  router.get("/templates/:id/preview/:file", sendFile("previews", /^preview-[1-3]\.jpg$/));

  // ----- Admin -----
  const admin = Router();
  admin.use(requireAuth, adminOnly(env));

  const detailOf = async (row: Template): Promise<AdminTemplateDetailDto> => {
    const theme = themeOf(row);
    const entries = theme ? await ensureLayouts(db, row, theme) : [];
    const analysis = (row.analysis ?? null) as Analysis | null;
    return {
      slides: (analysis?.slides ?? []).map((x) => ({ index: x.index, summary: x.summary, markers: x.markers, hasTable: x.hasTable, guess: x.guess, shapes: x.shapes.slice(0, 12) })),
      layouts: entries.map((e) => ({ slideType: e.slideType, slideIndex: e.slideIndex, placeholders: e.placeholders })),
      defaults: theme ? defaultPlaceholders(theme) : ({} as AdminTemplateDetailDto["defaults"]),
      missingRequired: missingRequired(entries),
      theme,
    };
  };

  admin.get("/", async (req, res) => {
    await ensureBuiltins(db);
    const q = parse(listQuery, req.query);
    const where: Prisma.TemplateWhereInput = {
      ...(q.q ? { name: { contains: q.q, mode: "insensitive" } } : {}),
      ...(q.category ? { category: q.category } : {}),
      ...(q.tier ? { tier: q.tier } : {}),
      ...(q.status === "active" ? { enabled: true, status: "ready" } : q.status === "inactive" ? { enabled: false, status: "ready" } : q.status ? { status: q.status } : {}),
    };
    const [total, rows] = await Promise.all([
      db.template.count({ where }),
      db.template.findMany({ where, orderBy: [{ position: "asc" }, { createdAt: "asc" }], skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
    ]);
    const items = await Promise.all(rows.map(async (r) => toAdminDto(r, await templateUsage(db, r.slug))));
    res.json({ items, total, page: q.page, pageSize: q.pageSize, limits: { maxMb: LIMITS.maxBytes / 1024 / 1024 } });
  });

  admin.post("/", singleFile(LIMITS.maxBytes), async (req, res) => {
    const file = req.file;
    if (!file) throw new HttpError(400, "invalid_input");
    const fields = parse(uploadFields, req.body ?? {});
    if (!/\.pptx$/i.test(file.originalname)) throw new HttpError(400, "template_not_pptx");
    const row = await templates.upload({ file: file.buffer, filename: file.originalname, ...fields, adminId: req.user!.id });
    await audit(db, req.user!.id, "template.upload", row.id, { slug: row.slug, name: row.name, tier: row.tier, size: file.size });
    res.status(201).json(toAdminDto(row));
  });

  const find = async (rawId: unknown) => {
    const row = await db.template.findUnique({ where: { id: parse(id, rawId) } });
    if (!row) throw new HttpError(404, "not_found");
    return row;
  };

  admin.get("/:id", async (req, res) => {
    const row = await find(req.params.id);
    res.json({ ...toAdminDto(row, await templateUsage(db, row.slug)), ...(await detailOf(row)) });
  });

  /** Faollashtirish sharti: tayyor shablon va majburiy turlar (titul, kontent, xulosa) biriktirilgan. */
  const assertActivatable = async (row: Template) => {
    const theme = themeOf(row);
    if (row.status !== "ready" || !theme) throw new HttpError(409, "template_not_ready");
    if (missingRequired(await ensureLayouts(db, row, theme)).length) throw new HttpError(409, "template_layouts_incomplete");
  };

  admin.patch("/:id", async (req, res) => {
    const row = await find(req.params.id);
    const { position, ...body } = parse(patchBody, req.body);
    if (body.enabled) await assertActivatable(row);
    if (row.builtin && body.name !== undefined) throw new HttpError(400, "invalid_input");
    const updated = await db.template.update({ where: { id: row.id }, data: { ...body, ...(position === undefined ? {} : { position }) } });
    const action = body.enabled === undefined ? "template.update" : body.enabled ? "template.enable" : "template.disable";
    await audit(db, req.user!.id, action, row.id, { slug: row.slug, ...body, ...(position === undefined ? {} : { position }) } as never);
    res.json(toAdminDto(updated));
  });

  /**
   * Slayd turlari: namuna slayd raqami va limitlar. Yuborilgan roʻyxat toʻliq: unda yoʻq tur olib tashlanadi,
   * yoqilgan shablonda majburiy turni olib tashlab boʻlmaydi. Titul/kontent/rahmat namuna slaydi oʻzgarsa dizayn qayta import qilinadi.
   */
  admin.put("/:id/layouts", async (req, res) => {
    const row = await find(req.params.id);
    if (row.status === "processing") throw new HttpError(409, "template_busy");
    const theme = themeOf(row);
    if (row.status !== "ready" || !theme) throw new HttpError(409, "template_not_ready");
    const body = parse(layoutsBody, req.body);
    const analysis = (row.analysis ?? null) as Analysis | null;
    const slideCount = analysis?.slides.length ?? Number.MAX_SAFE_INTEGER;
    const seen = new Set<string>();
    const entries: LayoutEntry[] = body.layouts.map((l) => {
      if (seen.has(l.slideType) || l.slideIndex >= slideCount) throw new HttpError(400, "invalid_input");
      seen.add(l.slideType);
      return { slideType: l.slideType, slideIndex: l.slideIndex, placeholders: readTypePlaceholders(l.slideType, l.placeholders, theme) };
    });
    if (row.enabled && missingRequired(entries).length) throw new HttpError(409, "template_layouts_incomplete");
    const before = await ensureLayouts(db, row, theme);
    await replaceLayouts(db, row.id, entries);
    // Dizayn manbai boʻlgan namuna slaydlar oʻzgargan boʻlsa (faqat yuklangan shablonlarda) qayta import.
    const at = (list: LayoutEntry[], type: SlideType) => list.find((e) => e.slideType === type)?.slideIndex;
    const roles = ["title", "content", "thanks"] as const;
    const moved = !row.builtin && roles.some((t) => at(entries, t) !== undefined && at(entries, t) !== at(before, t));
    const updated = moved ? await templates.reimport(row.id) : row;
    await audit(db, req.user!.id, "template.layouts", row.id, { slug: row.slug, types: entries.map((e) => e.slideType), redesign: moved } as never);
    res.json({ ...toAdminDto(updated), ...(await detailOf(updated)) });
  });

  /** Faylni almashtirish: qayta tahlil qilinadi, turlar va limitlar yangidan hisoblanadi; shablon yashiriladi. */
  admin.put("/:id/file", singleFile(LIMITS.maxBytes), async (req, res) => {
    const row = await find(req.params.id);
    const file = req.file;
    if (!file) throw new HttpError(400, "invalid_input");
    if (!/\.pptx$/i.test(file.originalname)) throw new HttpError(400, "template_not_pptx");
    if (row.builtin) throw new HttpError(400, "template_builtin");
    const updated = await templates.replaceFile(row.id, file.buffer);
    await audit(db, req.user!.id, "template.replace", row.id, { slug: row.slug, size: file.size });
    res.json(toAdminDto(updated));
  });

  /** Sinov: shablon bilan namunaviy mavzuda prezentatsiya yasab yuklab beradi (AI ishlatilmaydi). */
  admin.post("/:id/test", async (req, res) => {
    const row = await find(req.params.id);
    const theme = themeOf(row);
    if (row.status !== "ready" || !theme) throw new HttpError(409, "template_not_ready");
    await ensureLayouts(db, row, theme);
    const deck = await sampleDeck(db, row.slug);
    const file = await buildPptx(deck);
    await audit(db, req.user!.id, "template.test", row.id, { slug: row.slug });
    res.setHeader("Content-Disposition", `attachment; filename="${row.slug}-sinov.pptx"`);
    res.type("application/vnd.openxmlformats-officedocument.presentationml.presentation");
    res.send(file);
  });

  admin.post("/:id/move", async (req, res) => {
    const row = await find(req.params.id);
    const { direction } = parse(moveBody, req.body);
    await db.$transaction(async (tx) => {
      const all = await tx.template.findMany({ orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
      const index = all.findIndex((t) => t.id === row.id);
      const other = all[direction === "up" ? index - 1 : index + 1];
      if (!other) return;
      all[index] = other;
      all[direction === "up" ? index - 1 : index + 1] = row;
      // Tartib raqamlari qayta yoziladi (bir xil raqamlar boʻlsa ham aniq boʻlsin).
      const base = Math.min(...all.map((t) => t.position));
      for (const [i, t] of all.entries()) if (t.position !== base + i) await tx.template.update({ where: { id: t.id }, data: { position: base + i } });
    });
    await audit(db, req.user!.id, "template.move", row.id, { slug: row.slug, direction });
    res.json({ ok: true });
  });

  /** Qayta tahlil: tayyor shablonning faylini qayta oʻqiydi (avval yuklangan shablonlarda tahlil yoʻq). */
  admin.post("/:id/reanalyze", async (req, res) => {
    const row = await find(req.params.id);
    if (row.builtin) throw new HttpError(400, "template_builtin");
    const updated = await templates.reimport(row.id);
    await audit(db, req.user!.id, "template.reanalyze", row.id, { slug: row.slug });
    res.json(toAdminDto(updated));
  });

  admin.post("/:id/retry", async (req, res) => {
    const row = await find(req.params.id);
    if (row.status !== "failed") throw new HttpError(409, "template_busy");
    const updated = await templates.retry(row.id);
    await audit(db, req.user!.id, "template.retry", row.id, { slug: row.slug });
    res.json(toAdminDto(updated));
  });

  /**
   * Oʻchirish. Shablon bilan yaratilgan ishlar bor boʻlsa — soft delete: shablon nofaol boʻladi (eski taqdimotlar buzilmasin).
   * Ishlatilmagan boʻlsa butunlay oʻchadi.
   */
  admin.delete("/:id", async (req, res) => {
    const row = await find(req.params.id);
    if (row.builtin) throw new HttpError(400, "template_builtin");
    if (row.status === "processing") throw new HttpError(409, "template_busy");
    const usedBy = await templateUsage(db, row.slug);
    if (usedBy > 0) {
      await db.template.update({ where: { id: row.id }, data: { enabled: false } });
      await audit(db, req.user!.id, "template.softdelete", row.id, { slug: row.slug, name: row.name, usedBy });
      res.json({ ok: true, usedBy, softDeleted: true });
      return;
    }
    await db.template.delete({ where: { id: row.id } });
    await templates.remove(row.id);
    await audit(db, req.user!.id, "template.delete", row.id, { slug: row.slug, name: row.name, usedBy });
    res.json({ ok: true, usedBy, softDeleted: false });
  });

  router.use("/admin/templates", admin);
  return router;
}
