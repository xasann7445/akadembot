import { createReadStream, existsSync } from "node:fs";
import { Router, type RequestHandler } from "express";
import { z } from "zod";
import type { TemplateDto } from "@akadembot/shared";
import { audit } from "../admin/audit.js";
import { isAdmin } from "../auth/admin.js";
import { requireAuth } from "../auth/session.js";
import type { Db } from "../db.js";
import type { Env } from "../env.js";
import { singleFile } from "../files/upload.js";
import { HttpError } from "../lib/errors.js";
import { parse } from "../lib/validate.js";
import { LIMITS } from "../templates/import.js";
import type { Templates } from "../templates/service.js";
import { ensureBuiltins, themeOf, templateUsage, tierAvailability, toAdminDto, toPublicDto, visibleTemplates } from "../templates/themes.js";

const id = z.string().regex(/^[A-Za-z0-9]{1,40}$/);
const tier = z.enum(["standard", "premium"]);
const anyTier = z.enum(["standard", "premium", "both"]);
const text = (max: number) => z.string().trim().max(max).optional();
const uploadFields = z.object({ name: text(80), tier: anyTier.default("both"), source: text(300), license: text(200), author: text(120) });
const patchBody = z
  .object({ name: z.string().trim().min(1).max(80), tier: anyTier, source: text(300).nullable(), license: text(200).nullable(), author: text(120).nullable(), enabled: z.boolean() })
  .partial();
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

  admin.get("/", async (_req, res) => {
    await ensureBuiltins(db);
    const rows = await db.template.findMany({ orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
    const items = await Promise.all(rows.map(async (r) => toAdminDto(r, r.builtin ? 0 : await templateUsage(db, r.slug))));
    res.json({ items, limits: { maxMb: LIMITS.maxBytes / 1024 / 1024 } });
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
    res.json(toAdminDto(await find(req.params.id)));
  });

  admin.patch("/:id", async (req, res) => {
    const row = await find(req.params.id);
    const body = parse(patchBody, req.body);
    if (body.enabled && (row.status !== "ready" || !themeOf(row))) throw new HttpError(409, "template_not_ready");
    if (row.builtin && body.name !== undefined) throw new HttpError(400, "invalid_input");
    const updated = await db.template.update({ where: { id: row.id }, data: body });
    await audit(db, req.user!.id, body.enabled === undefined ? "template.update" : body.enabled ? "template.enable" : "template.disable", row.id, { slug: row.slug, ...body } as never);
    res.json(toAdminDto(updated));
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

  admin.post("/:id/retry", async (req, res) => {
    const row = await find(req.params.id);
    if (row.status !== "failed") throw new HttpError(409, "template_busy");
    const updated = await templates.retry(row.id);
    await audit(db, req.user!.id, "template.retry", row.id, { slug: row.slug });
    res.json(toAdminDto(updated));
  });

  admin.delete("/:id", async (req, res) => {
    const row = await find(req.params.id);
    if (row.builtin) throw new HttpError(400, "template_builtin");
    if (row.status === "processing") throw new HttpError(409, "template_busy");
    // Ishlar bor boʻlsa: shablon roʻyxatdan va wizarddan yoʻqoladi, bezak rasmlari qoladi (eski taqdimotlar buzilmasin).
    const usedBy = await templateUsage(db, row.slug);
    await db.template.delete({ where: { id: row.id } });
    await templates.remove(row.id, usedBy > 0);
    await audit(db, req.user!.id, "template.delete", row.id, { slug: row.slug, name: row.name, usedBy });
    res.json({ ok: true, usedBy, filesKept: usedBy > 0 });
  });

  router.use("/admin/templates", admin);
  return router;
}
