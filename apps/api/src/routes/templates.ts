import { createReadStream, existsSync } from "node:fs";
import { Readable } from "node:stream";
import { Prisma, type Template } from "@prisma/client";
import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { applyAutoAccents, isManualAccents, weakManualAccents } from "../templates/accents.js";
import { AI_BODY_KINDS, cleanDisabledKinds, enoughKinds, cleanDecor, cleanTemplateElements, COLOR_KEY, DEFAULT_SAFE, FONT_NAMES, SLIDE_KINDS, fontsFor, TEMPLATE_CATEGORIES, clampSafe, paletteFor, safeFor, safeProblem, sampleSlides, type AdminTemplateDetailDto, type DeckTheme, type SlideKind, type StoredTemplateDesign, type TemplateDto, type TypedDeck } from "@akadembot/shared";
import { audit } from "../admin/audit.js";
import { isAdmin } from "../auth/admin.js";
import { requireAuth } from "../auth/session.js";
import type { Db } from "../db.js";
import type { Env } from "../env.js";
import { singleFile } from "../files/upload.js";
import { HttpError } from "../lib/errors.js";
import { parse } from "../lib/validate.js";
import { buildPptx } from "../documents/pptx.js";
import { attachMath } from "../documents/math.js";
import { slideSvg } from "../documents/slide-svg.js";
import type { Analysis } from "../templates/analyze.js";
import { LIMITS } from "../templates/import.js";
import type { Templates } from "../templates/service.js";
import { storedDesign, templatesAvailable, themeOf, templateUsage, toAdminDto, toPublicDto, visibleTemplates } from "../templates/themes.js";

const id = z.string().regex(/^[A-Za-z0-9]{1,40}$/);
const text = (max: number) => z.string().trim().max(max).optional();
const category = z.enum(TEMPLATE_CATEGORIES);
const uploadFields = z.object({ name: text(80), description: text(500), category: category.optional(), source: text(300), license: text(200), author: text(120) });
const patchBody = z
  .object({
    name: z.string().trim().min(1).max(80),
    description: z.string().trim().max(500).nullable(),
    category,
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
  status: z.enum(["active", "inactive", "processing", "failed"]).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(5).max(100).default(15),
});
const hexColor = z
  .string()
  .regex(/^#?[0-9A-Fa-f]{6}$/)
  .transform((v) => v.replace("#", "").toUpperCase());
const pct = z.number().min(0).max(100);
const area = z.object({ x: pct, y: pct, w: pct, h: pct });
const slideNo = z.number().int().min(0).max(500);
/** null — avtomatik qiymatga qaytarish. */
const fontName = z.string().refine((f) => FONT_NAMES.includes(f));
/** Element ranglari: kalit "rol" yoki "rol.N", qiymat hex; titul va kontent alohida */
const colorMap = z.record(z.string().regex(COLOR_KEY), hexColor).refine((m) => Object.keys(m).length <= 200);
const colorsBody = z.object({ cover: colorMap.optional(), content: colorMap.optional() }).strict();
const designBody = z
  .object({
    text: hexColor.nullable(),
    title: hexColor.nullable(),
    accent: hexColor.nullable(),
    accent2: hexColor.nullable(),
    accent3: hexColor.nullable(),
    headFont: fontName.nullable(),
    bodyFont: fontName.nullable(),
    panel: z.boolean().nullable(),
    colors: colorsBody.nullable(),
    elements: z.record(z.string(), z.unknown()).nullable(),
    decor: z.record(z.string(), z.unknown()).nullable(),
    disabledTypes: z.array(z.string()).max(100).nullable(),
    safe: area.nullable(),
    coverSafe: area.nullable(),
    coverSlide: slideNo.nullable(),
    contentSlide: slideNo.nullable(),
  })
  .partial();
const sampleQuery = z.object({ kind: z.enum(SLIDE_KINDS).default("cards_3") });
const moveBody = z.object({ direction: z.enum(["up", "down"]) });

function* chunks(buf: Buffer, size = 64 * 1024) {
  for (let i = 0; i < buf.length; i += size) yield buf.subarray(i, i + size);
}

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
  router.get("/templates", requireAuth, async (_req, res) => {
    const list = await visibleTemplates(db);
    res.json({ items: list.map((x) => toPublicDto(x.row, x.theme)) satisfies TemplateDto[] });
  });

  /** Taqdimot xizmati ishlaydimi: kamida bitta yoqilgan shablon bor. */
  router.get("/templates/available", requireAuth, async (_req, res) => {
    res.json({ available: await templatesAvailable(db) });
  });

  /**
   * Shablon dizayni (titul fonida tayyorlanayotgan ishni koʻrsatish uchun). Yoqilgan shablon hammaga; nofaol
   * shablon faqat uni ishlatgan foydalanuvchiga. Oʻchirilgan shablon — 404 (brauzer neytral dizaynda chizadi).
   */
  router.get("/templates/:slug/theme", requireAuth, async (req, res) => {
    const slug = String(req.params.slug);
    const row = await db.template.findUnique({ where: { slug } });
    const theme = row && row.status === "ready" ? themeOf(row) : null;
    if (!row || !theme) throw new HttpError(404, "not_found");
    if (!row.enabled) {
      const used = await db.job.count({ where: { userId: req.user!.id, service: "presentation", deletedAt: null, input: { path: ["template"], equals: slug } } });
      if (used === 0) throw new HttpError(404, "not_found");
    }
    res.setHeader("Cache-Control", "private, no-cache");
    res.json(theme);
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
    const analysis = (row.analysis ?? null) as Analysis | null;
    const content = theme ? paletteFor(theme, false) : null;
    return {
      slides: (analysis?.slides ?? []).map((x) => ({ index: x.index, summary: x.summary, markers: x.markers, hasTable: x.hasTable, shapes: x.shapes.slice(0, 12) })),
      design: storedDesign(row),
      accentsManual: theme ? isManualAccents(row, row.theme as unknown as DeckTheme) : false,
      effective: {
        safe: theme ? safeFor(theme, false) : DEFAULT_SAFE,
        coverSafe: theme ? safeFor(theme, true) : DEFAULT_SAFE,
        text: content?.text ?? "333333",
        title: content?.title ?? "111111",
        accent: content?.accent ?? "0E6E5C",
        accents: content?.accents ?? ["0E6E5C"],
        ...(theme ? fontsFor(theme) : { head: "Calibri", body: "Calibri" }),
      },
      roles: analysis?.picked
        ? { cover: analysis.picked.cover, content: analysis.picked.content, source: analysis.picked.source ?? "slides", ...(analysis.picked.layouts ? { layouts: analysis.picked.layouts } : {}) }
        : null,
      theme,
    };
  };

  /** Shablon bilan namunaviy taqdimot (AI siz): barcha turlar haqiqiy namuna matn bilan. */
  const sampleDeckOf = (theme: DeckTheme, kinds?: SlideKind[]): TypedDeck =>
    attachMath({ version: 2, title: "Namuna", theme: theme.id, themeData: theme, slides: sampleSlides(kinds) });

  admin.get("/", async (req, res) => {
    const q = parse(listQuery, req.query);
    const where: Prisma.TemplateWhereInput = {
      ...(q.q ? { name: { contains: q.q, mode: "insensitive" } } : {}),
      ...(q.category ? { category: q.category } : {}),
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
    await audit(db, req.user!.id, "template.upload", row.id, { slug: row.slug, name: row.name, size: file.size });
    res.status(201).json(toAdminDto(row));
  });

  const find = async (rawId: unknown) => {
    const row = await db.template.findUnique({ where: { id: parse(id, rawId) } });
    if (!row) throw new HttpError(404, "not_found");
    return row;
  };

  /**
   * Hamma shablonning avtomatik urgʻu ranglarini yangi qoidalar bilan qayta hisoblaydi (kontrast ≥4.5, farqli, kulrang emas).
   * Qoʻlda berilganlarga tegmaydi; ulardan kontrasti past boʻlganlari hisobotda.
   */
  admin.post("/recompute-accents", async (req, res) => {
    const rows = await db.template.findMany({ where: { status: "ready" }, orderBy: { position: "asc" } });
    const changed: { id: string; name: string }[] = [];
    const untouched: { id: string; name: string; weak: string[] }[] = [];
    for (const row of rows) {
      const base = row.theme as unknown as DeckTheme | null;
      if (!base) continue;
      if (isManualAccents(row, base)) {
        untouched.push({ id: row.id, name: row.name, weak: weakManualAccents(row, base) });
        continue;
      }
      const r = await applyAutoAccents(db, row);
      if (r.changed) {
        await templates.refreshPreviews(r.row);
        changed.push({ id: row.id, name: row.name });
      }
    }
    await audit(db, req.user!.id, "template.recompute_accents", "all", { changed: changed.length, untouched: untouched.length } as never);
    res.json({ changed, untouched });
  });

  /** Bitta shablon: qoʻlda oʻzgartirilgan urgʻu ranglarini avtomatikka qaytaradi. */
  admin.post("/:id/auto-accents", async (req, res) => {
    const row = await find(req.params.id);
    if (row.status !== "ready") throw new HttpError(409, "template_not_ready");
    const r = await applyAutoAccents(db, row);
    if (r.changed) await templates.refreshPreviews(r.row);
    await audit(db, req.user!.id, "template.auto_accents", row.id, { slug: row.slug });
    res.json({ ...toAdminDto(r.row), ...(await detailOf(r.row)) });
  });

  admin.get("/:id", async (req, res) => {
    const row = await find(req.params.id);
    res.json({ ...toAdminDto(row, await templateUsage(db, row.slug)), ...(await detailOf(row)) });
  });

  /** Faollashtirish sharti: shablon tayyor (fonlar import qilingan). */
  const assertActivatable = (row: Template) => {
    if (row.status !== "ready" || !themeOf(row)) throw new HttpError(409, "template_not_ready");
  };

  admin.patch("/:id", async (req, res) => {
    const row = await find(req.params.id);
    const { position, ...body } = parse(patchBody, req.body);
    if (body.enabled) assertActivatable(row);
    const updated = await db.template.update({ where: { id: row.id }, data: { ...body, ...(position === undefined ? {} : { position }) } });
    const action = body.enabled === undefined ? "template.update" : body.enabled ? "template.enable" : "template.disable";
    await audit(db, req.user!.id, action, row.id, { slug: row.slug, ...body, ...(position === undefined ? {} : { position }) } as never);
    res.json(toAdminDto(updated));
  });

  /**
   * Dizayn: matn/sarlavha/urgʻu ranglari, xavfsiz hudud (foizda, minimal oʻlchamdan kichik emas) va fon olinadigan
   * slaydlar. null — avtomatik qiymat. Fon slaydi oʻzgarsa (faqat yuklangan shablonda) dizayn qayta import qilinadi.
   */
  admin.put("/:id/design", async (req, res) => {
    const row = await find(req.params.id);
    if (row.status === "processing") throw new HttpError(409, "template_busy");
    if (row.status !== "ready" || !themeOf(row)) throw new HttpError(409, "template_not_ready");
    const body = parse(designBody, req.body);
    const before = storedDesign(row);
    const next: StoredTemplateDesign = { ...before };
    const slides = ((row.analysis ?? null) as Analysis | null)?.slides.length ?? 0;
    for (const key of ["text", "title", "accent", "accent2", "accent3", "headFont", "bodyFont"] as const) if (body[key] !== undefined) next[key] = body[key] ?? undefined;
    if (body.accent !== undefined || body.accent2 !== undefined || body.accent3 !== undefined) {
      // Admin urgʻu rangini oʻzi berdi: keyingi avtomatik qayta hisoblashlar tegmaydi. Hammasi tozalansa — avtomatik.
      const any = [next.accent, next.accent2, next.accent3].some(Boolean);
      next.accentsManual = any ? true : undefined;
    }
    if (body.panel !== undefined) next.panel = body.panel ? true : undefined;
    if (body.disabledTypes !== undefined) {
      const off = cleanDisabledKinds(body.disabledTypes ?? []);
      // Majburiy turlar oʻchirilmaydi; kamida 6 asosiy tur yoqiq qolishi shart
      if ((body.disabledTypes ?? []).some((k) => !(AI_BODY_KINDS as string[]).includes(k)) || !enoughKinds(off)) throw new HttpError(400, "min_slide_types");
      next.disabledTypes = off.length ? off : undefined;
    }
    if (body.decor !== undefined) {
      const dec = cleanDecor(body.decor ?? {});
      next.decor = Object.keys(dec).length ? dec : undefined;
    }
    if (body.elements !== undefined) {
      const els = cleanTemplateElements(body.elements ?? {});
      next.elements = Object.keys(els).length ? els : undefined;
    }
    if (body.colors !== undefined) {
      const c = body.colors ?? {};
      const up = (m?: Record<string, string>) => (m && Object.keys(m).length ? Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v.toUpperCase()])) : undefined);
      const colors = Object.fromEntries(Object.entries({ cover: up(c.cover), content: up(c.content) }).filter(([, v]) => v));
      next.colors = Object.keys(colors).length ? colors : undefined;
    }
    for (const key of ["safe", "coverSafe"] as const) {
      if (body[key] === undefined) continue;
      const area = body[key];
      // Kichik yoki slayddan chiqadigan hudud jimgina oʻzgartirilmaydi: admin aniq xato koʻradi.
      const problem = area ? safeProblem(area) : null;
      if (problem) throw new HttpError(400, problem);
      next[key] = area ? clampSafe(area, DEFAULT_SAFE, { w: 1, h: 1 }) : undefined;
    }
    for (const key of ["coverSlide", "contentSlide"] as const) {
      if (body[key] === undefined) continue;
      if (body[key] !== null && body[key]! >= slides) throw new HttpError(400, "invalid_input");
      next[key] = body[key] ?? undefined;
    }
    const clean = Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined));
    let updated = await db.template.update({ where: { id: row.id }, data: { design: Object.keys(clean).length ? (clean as never) : Prisma.DbNull } });
    const moved = before.coverSlide !== next.coverSlide || before.contentSlide !== next.contentSlide;
    if (moved) updated = await templates.reimport(row.id);
    // Qayta import oʻzi namunalarni yangilaydi; boshqa oʻzgarishda (rang, shrift, hudud) shu yerda, bir marta.
    else await templates.refreshPreviews(updated);
    await audit(db, req.user!.id, "template.design", row.id, { slug: row.slug, ...body, redesign: moved } as never);
    res.json({ ...toAdminDto(updated), ...(await detailOf(updated)) });
  });

  /** Namuna slayd (SVG): admin sozlamalarni saqlamasdan oldin ham koʻrishi uchun `design` soʻrovda berilishi mumkin. */
  admin.get("/:id/sample", async (req, res) => {
    const row = await find(req.params.id);
    const theme = themeOf(row);
    if (row.status !== "ready" || !theme) throw new HttpError(409, "template_not_ready");
    const { kind } = parse(sampleQuery, req.query);
    const deck = sampleDeckOf(theme, [kind]);
    res.type("image/svg+xml").setHeader("Cache-Control", "no-store");
    res.send(slideSvg(deck, 0));
  });

  /** Faylni almashtirish: qayta tahlil qilinadi, turlar va limitlar yangidan hisoblanadi; shablon yashiriladi. */
  admin.put("/:id/file", singleFile(LIMITS.maxBytes), async (req, res) => {
    const row = await find(req.params.id);
    const file = req.file;
    if (!file) throw new HttpError(400, "invalid_input");
    if (!/\.pptx$/i.test(file.originalname)) throw new HttpError(400, "template_not_pptx");
    const updated = await templates.replaceFile(row.id, file.buffer);
    await audit(db, req.user!.id, "template.replace", row.id, { slug: row.slug, size: file.size });
    res.json(toAdminDto(updated));
  });

  /** Sinov: shablon bilan barcha slayd turlarini namunaviy matn bilan yasab yuklab beradi (AI ishlatilmaydi). */
  admin.post("/:id/test", async (req, res) => {
    const row = await find(req.params.id);
    const theme = themeOf(row);
    if (row.status !== "ready" || !theme) throw new HttpError(409, "template_not_ready");
    const file = await buildPptx(sampleDeckOf(theme));
    await audit(db, req.user!.id, "template.test", row.id, { slug: row.slug });
    res.setHeader("Content-Disposition", `attachment; filename="${row.slug}-sinov.pptx"`);
    res.type("application/vnd.openxmlformats-officedocument.presentationml.presentation");
    res.setHeader("Content-Length", file.length);
    // Katta javob boʻlaklab (backpressure bilan) yuboriladi, xuddi fayl yuklab olishdagidek.
    Readable.from(chunks(file)).pipe(res);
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
   * Oʻchirish: shablon butunlay oʻchadi (roʻyxat, baza, volume dagi fayllar), yoqilgan-yoqilmaganidan qatʼi nazar.
   * Eski taqdimotlar: tayyor .pptx/.pdf fayllari ishning oʻzida saqlangan (oʻzgarmaydi); natijadagi dizayn nusxasi
   * (`themeData`, oʻchadigan rasmlarga havola) olib tashlanadi — saytda neytral dizaynda koʻrinadi.
   * Navbatdagi yoki tayyorlanayotgan ish shu shablonni ishlatayotgan boʻlsa, oʻchirilmaydi (409, sababi bilan).
   */
  admin.delete("/:id", async (req, res) => {
    const row = await find(req.params.id);
    if (row.status === "processing") throw new HttpError(409, "template_busy");
    const usedBy = await templateUsage(db, row.slug);
    const deleted = await db.$transaction(async (tx) => {
      // Ish yaratish shu tranzaksiyadan keyin shablonni topa olmaydi; hozir navbatda/jarayonda turganlari tekshiriladi.
      const active = await tx.job.count({ where: { service: "presentation", status: { in: ["QUEUED", "PROCESSING"] }, input: { path: ["template"], equals: row.slug } } });
      if (active > 0) return active;
      await tx.$executeRaw`UPDATE "Job" SET "result" = "result" - 'themeData' WHERE "service" = 'presentation' AND "result" -> 'themeData' IS NOT NULL AND ("input"->>'template' = ${row.slug} OR "result"->'themeData'->>'id' = ${row.slug})`;
      await tx.template.delete({ where: { id: row.id } });
      return 0;
    });
    if (deleted > 0) throw new HttpError(409, "template_in_use");
    await templates.remove(row.id);
    await audit(db, req.user!.id, "template.delete", row.id, { slug: row.slug, name: row.name, usedBy });
    res.json({ ok: true, usedBy });
  });

  router.use("/admin/templates", admin);
  return router;
}
