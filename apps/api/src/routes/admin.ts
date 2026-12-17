import path from "node:path";
import { Prisma, type Announcement } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import {
  SETTING_KEYS,
  type AdminAnnouncementDto,
  type AdminAuditDto,
  type AdminJobDto,
  ADMIN_BALANCE_LIMIT,
  BALANCE_CONFIRM_ABOVE,
  BALANCE_MAX,
  OWNER_BALANCE_LIMIT,
  AI_INSTRUCTION_MAX,
  AI_MODELS,
  AI_MODEL_SLOTS,
  type AdminPromoDto,
  type AdminSupportThreadDto,
  type AdminTopUpDto,
  type AdminUsageRowDto,
  type AdminUserDto,
  type JobStatusDto,
  type Paged,
  type SettingKey,
  AI_BODY_KINDS,
  LOCKED_KINDS,
  MIN_ENABLED_KINDS,
  SLIDE_DEFS,
  SLIDE_KINDS,
  cleanDisabledKinds,
  enoughKinds,
} from "@akadembot/shared";
import { getDisabledKinds, setDisabledKinds } from "../templates/slide-types.js";
import { audit } from "../admin/audit.js";
import { singleFile, sniffType } from "../files/upload.js";
import type { Announcements } from "../announcements/service.js";
import { CAPTION_LIMIT, TEXT_LIMIT, compose, isHttps } from "../announcements/markup.js";
import { inputPriceUsd } from "../ai/cost.js";
import { baseSystemPrompt } from "../ai/prompts.js";
import { adminStats } from "../admin/stats.js";
import type { Roles } from "../auth/roles.js";
import { lockUser, refundCharge } from "../billing/ledger.js";
import { normalizeCode } from "../billing/promo.js";
import { approveTopUp, rejectTopUp } from "../billing/topup.js";
import type { Db } from "../db.js";
import type { Env } from "../env.js";
import { createStorage } from "../files/storage.js";
import { HttpError } from "../lib/errors.js";
import { getSetting, getSettings } from "../lib/settings.js";
import { parse } from "../lib/validate.js";
import { notify, renderNotification } from "../notify/index.js";
import type { Bot } from "../telegram/bot.js";
import { toTopUpDto } from "./billing.js";

const PAGE = 20;
const page = z.coerce.number().int().min(0).max(10_000).default(0);
const id = z.string().min(1).max(60);
const reason = z.string().trim().min(3).max(300);

const balanceBody = z.object({
  balance: z.enum(["real", "bonus"]),
  delta: z.number().int().min(-OWNER_BALANCE_LIMIT).max(OWNER_BALANCE_LIMIT).refine((n) => n !== 0),
  reason,
  requestKey: z.string().min(8).max(100),
  /** Katta summa uchun forma tasdiqlaganini bildiradi. */
  confirmLarge: z.boolean().optional(),
});
const instructionsBody = z.object({ values: z.record(z.string(), z.string().max(AI_INSTRUCTION_MAX)) });
const blockBody = z.object({ blocked: z.boolean(), reason });
const settingsBody = z.object({ values: z.record(z.string(), z.number().int().min(0).max(100_000_000)) });
const promoBody = z
  .object({
    code: z.string().trim().min(3).max(40).regex(/^[\p{L}\p{N}_-]+$/u),
    kind: z.enum(["AMOUNT", "PERCENT"]),
    amount: z.number().int().min(1).max(1_000_000),
    maxUses: z.number().int().min(1).max(1_000_000).nullable(),
    expiresAt: z.coerce.date().nullable(),
  })
  .refine((p) => p.kind === "AMOUNT" || p.amount <= 100);
const textBody = z.object({ text: z.string().trim().min(2).max(2000) });
/** Yuklangan eʼlon rasmi: faqat shu papka va shu nom shakli (yoʻl bilan oʻynab boʻlmaydi). */
const IMAGE_FILE = /^announcements\/[a-f0-9]{24}\.(png|jpg|webp)$/;
const IMAGE_MAX = 5 * 1024 * 1024;
const IMAGE_MIME = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" } as const;
const announcementBody = z
  .object({
    title: z.string().trim().min(3).max(120),
    body: z.string().trim().min(3).max(3900),
    imageUrl: z.string().trim().max(500).url().refine(isHttps).nullish().transform((v) => v || null),
    imageFile: z.string().regex(IMAGE_FILE).nullish().transform((v) => v || null),
    buttonText: z.string().trim().min(1).max(64).nullish().transform((v) => v || null),
    buttonUrl: z.string().trim().max(500).url().refine(isHttps).nullish().transform((v) => v || null),
    buttonKind: z.enum(["url", "webapp"]).nullish().transform((v) => v ?? null),
  })
  .refine((v) => Boolean(v.buttonText) === Boolean(v.buttonUrl), { message: "button_incomplete" })
  .refine((v) => compose(v.title, v.body).plain.length <= (v.imageUrl || v.imageFile ? CAPTION_LIMIT : TEXT_LIMIT), { message: "text_too_long" })
  .transform((v) => (v.buttonText ? { ...v, buttonKind: v.buttonKind ?? "url" } : { ...v, buttonKind: null }));

/** Notoʻgʻri qiymat narx formulasini buzmasligi uchun chegaralar. */
const LIMITS: Partial<Record<SettingKey, [number, number]>> = {
  "price.essay.stepWords": [1, 10_000],
  "referral.percent": [0, 100],
  "referral.months": [0, 120],
  "fx.usdUzs": [1, 1_000_000],
  ...Object.fromEntries(SETTING_KEYS.filter((k) => k.startsWith("ai.model.")).map((k) => [k, [0, AI_MODELS.length - 1]])),
};

const STATUS: Record<string, JobStatusDto> = { QUEUED: "queued", PROCESSING: "processing", DONE: "done", FAILED: "failed" };

const userInclude = { accounts: true, _count: { select: { jobs: true, invitees: true } } } satisfies Prisma.UserInclude;

const toUser = (u: Prisma.UserGetPayload<{ include: typeof userInclude }>): AdminUserDto => ({
  id: u.id,
  name: u.name,
  username: u.accounts.find((a) => a.provider === "TELEGRAM")?.username ?? null,
  telegramId: u.accounts.find((a) => a.provider === "TELEGRAM")?.providerUserId ?? null,
  accounts: u.accounts.map((a) => `${a.provider === "TELEGRAM" ? "Telegram" : "Google"}: ${a.username ? `@${a.username}` : (a.email ?? a.providerUserId)}`),
  realBalance: u.realBalance,
  bonusBalance: u.bonusBalance,
  freeUsed: u.freeUsed,
  jobs: u._count.jobs,
  invited: u._count.invitees,
  blocked: u.blockedAt !== null,
  createdAt: u.createdAt.toISOString(),
});

const paged = <T, R>(rows: T[], map: (row: T) => R): Paged<R> => ({ items: rows.slice(0, PAGE).map(map), more: rows.length > PAGE });

/** adminGuard app.ts da ulanadi: bu yerga faqat shu boʻlimga ruxsati bor admin yetib keladi. */
export function adminRoutes(db: Db, env: Env, onJobCreated: () => void, available: boolean, bot: Bot | null, roles: Roles, announcements: Announcements | null = null) {
  const router = Router();
  const storage = createStorage(env.FILES_DIR);

  router.get("/stats", async (_req, res) => {
    res.json({ ...(await adminStats(db)), generationAvailable: available });
  });

  // ---------- Foydalanuvchilar ----------
  router.get("/users", async (req, res) => {
    const q = String(req.query.q ?? "").trim().slice(0, 100);
    const n = parse(page, req.query.page);
    const contains = { contains: q, mode: "insensitive" as const };
    const handle = q.replace(/^@+/, "");
    // Avval hisoblar (trigram indekslar bilan), keyin foydalanuvchilar: OR ichida JOIN indeksni ishlatmaydi.
    const matched = handle
      ? await db.authAccount.findMany({
          where: {
            OR: [
              { username: { contains: handle, mode: "insensitive" } },
              { email: contains },
              { providerUserId: handle },
              ...(/^\d+$/.test(handle) ? [{ provider: "TELEGRAM" as const, providerUserId: { contains: handle } }] : []),
            ],
          },
          select: { userId: true },
          take: 1000,
        })
      : [];
    const rows = await db.user.findMany({
      where: q ? { OR: [...(q.startsWith("@") ? [] : [{ name: contains }, { id: q }]), { id: { in: matched.map((a) => a.userId) } }] } : {},
      include: userInclude,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: n * PAGE,
      take: PAGE + 1,
    });
    res.json(paged(rows, toUser));
  });

  router.get("/users/:id", async (req, res) => {
    const user = await db.user.findUnique({ where: { id: String(req.params.id) }, include: userInclude });
    if (!user) throw new HttpError(404, "not_found");
    const ledger = await db.ledgerEntry.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 30, include: { job: { select: { title: true } } } });
    const adminIds = [...new Set(ledger.flatMap((e) => (e.adminId ? [e.adminId] : [])))];
    const admins = new Map((await db.user.findMany({ where: { id: { in: adminIds } }, select: { id: true, name: true } })).map((a) => [a.id, a.name]));
    const [recentJobs, topUps] = await Promise.all([
      db.job.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 10 }),
      db.topUpRequest.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 20 }),
    ]);
    res.json({
      ...toUser(user),
      recentJobs: recentJobs.map((j) => ({ id: j.id, service: j.service, title: j.title, status: STATUS[j.status]!, price: j.price, createdAt: j.createdAt.toISOString() })),
      topUps: topUps.map(toTopUpDto),
      ledger: ledger.map((e) => ({
        id: e.id,
        type: e.type,
        amount: e.realDelta + e.bonusDelta,
        title: e.note ?? e.job?.title ?? null,
        createdAt: e.createdAt.toISOString(),
        realDelta: e.realDelta,
        bonusDelta: e.bonusDelta,
        adminName: e.adminId ? (admins.get(e.adminId) ?? null) : null,
        after: e.realAfter !== null && e.bonusAfter !== null ? { real: e.realAfter, bonus: e.bonusAfter } : null,
      })),
    });
  });

  router.post("/users/:id/balance", async (req, res) => {
    const input = parse(balanceBody, req.body);
    const userId = String(req.params.id);
    const key = `admin:${input.requestKey}`;
    const size = Math.abs(input.delta);
    // Katta summa faqat asosiy adminga; kichik admin eski chegarada qoladi.
    const access = await roles.ofUser(req.user!);
    if (size > ADMIN_BALANCE_LIMIT && access?.role !== "owner") throw new HttpError(403, "amount_too_large");
    const large = size > BALANCE_CONFIRM_ABOVE;
    if (large && input.confirmLarge !== true) throw new HttpError(400, "large_confirm_required");
    // Qator qulflanadi (FOR UPDATE): bir vaqtdagi ikki amal bir-birini kutadi, balans hech qachon manfiy boʻlmaydi.
    const changed = await db.$transaction(async (tx) => {
      const before = await lockUser(tx, userId);
      // Takroriy bosishda pul ikki marta oʻzgarmaydi.
      if (await tx.ledgerEntry.findUnique({ where: { idempotencyKey: key } })) return null;
      const field = input.balance === "real" ? "realBalance" : "bonusBalance";
      if (before[field] + input.delta < 0) throw new HttpError(409, "balance_negative");
      // Ustun 32-bitli Int: oshib ketishni bazaga yetmasdan aniq xato bilan toʻxtatamiz.
      if (before[field] + input.delta > BALANCE_MAX) throw new HttpError(409, "balance_overflow");
      const after = { realBalance: before.realBalance, bonusBalance: before.bonusBalance, [field]: before[field] + input.delta };
      await tx.user.update({ where: { id: userId }, data: { [field]: { increment: input.delta } } });
      await tx.ledgerEntry.create({
        data: {
          userId,
          type: "ADMIN",
          idempotencyKey: key,
          note: input.reason,
          adminId: req.user!.id,
          realAfter: after.realBalance,
          bonusAfter: after.bonusBalance,
          [input.balance === "real" ? "realDelta" : "bonusDelta"]: input.delta,
        },
      });
      const vars = { amount: Math.abs(input.delta), reason: input.reason };
      await notify(tx, userId, input.delta > 0 ? "balanceAdded" : "balanceDeducted", vars, "/balance");
      await audit(tx, req.user!.id, "user.balance", userId, { balance: input.balance, delta: input.delta, large, reason: input.reason, before: { real: before.realBalance, bonus: before.bonusBalance }, after: { real: after.realBalance, bonus: after.bonusBalance } });
      return { vars, kind: input.delta > 0 ? ("balanceAdded" as const) : ("balanceDeducted" as const), before, after };
    });
    // Botdagi xabar tranzaksiyadan keyin (Telegram sekin boʻlsa ham qulf ushlanmaydi).
    if (changed && bot) {
      const owner = await db.user.findUnique({ where: { id: userId }, select: { locale: true } });
      const text = renderNotification(changed.kind, owner?.locale ?? "uz", changed.vars);
      void bot.sendText(userId, `${text.title}
${text.body}`).catch(() => {});
    }
    res.json({ ok: true, ...(changed ? { before: { real: changed.before.realBalance, bonus: changed.before.bonusBalance }, after: { real: changed.after.realBalance, bonus: changed.after.bonusBalance } } : {}) });
  });

  router.post("/users/:id/block", async (req, res) => {
    const input = parse(blockBody, req.body);
    const user = await db.user.findUnique({ where: { id: String(req.params.id) }, include: { accounts: true } });
    if (!user) throw new HttpError(404, "not_found");
    if (await roles.ofUser(user)) {
      throw new HttpError(409, "cannot_block_admin");
    }
    await db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { blockedAt: input.blocked ? new Date() : null } });
      if (input.blocked) await tx.session.deleteMany({ where: { userId: user.id } });
      await audit(tx, req.user!.id, input.blocked ? "user.block" : "user.unblock", user.id, { reason: input.reason });
    });
    res.json({ ok: true });
  });

  // ---------- Toʻlov soʻrovlari ----------
  router.get("/topups", async (req, res) => {
    const status = parse(z.enum(["PENDING", "APPROVED", "REJECTED", "EXPIRED", "CANCELLED", "HISTORY"]).default("PENDING"), req.query.status);
    const q = String(req.query.q ?? "").trim().slice(0, 100);
    const n = parse(page, req.query.page);
    const rows = await db.topUpRequest.findMany({
      where: {
        status: status === "HISTORY" ? { not: "PENDING" } : status,
        ...(q ? { user: { name: { contains: q, mode: "insensitive" } } } : {}),
      },
      include: { user: { select: { name: true } } },
      orderBy: { createdAt: status === "PENDING" ? "asc" : "desc" },
      skip: n * PAGE,
      take: PAGE + 1,
    });
    const hashes = rows.map((r) => r.receiptHash).filter((h): h is string => h !== null);
    const repeated = await db.topUpRequest.groupBy({ by: ["receiptHash"], where: { receiptHash: { in: hashes } }, _count: true });
    const duplicates = new Set(repeated.filter((r) => r._count > 1).map((r) => r.receiptHash));
    res.json(
      paged(rows, (r): AdminTopUpDto => ({
        ...toTopUpDto(r),
        userId: r.userId,
        userName: r.user.name,
        receipt: r.receiptPath ? (r.receiptPath.endsWith(".pdf") ? "pdf" : "image") : null,
        duplicate: r.receiptHash !== null && duplicates.has(r.receiptHash),
      })),
    );
  });

  router.get("/topups/:id/receipt", async (req, res) => {
    const topUp = await db.topUpRequest.findUnique({ where: { id: String(req.params.id) } });
    const data = topUp?.receiptPath ? await storage.read(topUp.receiptPath).catch(() => null) : null;
    if (!data) throw new HttpError(404, "not_found");
    res.set("cache-control", "private, no-store");
    // Yuklangan fayl skript sifatida ishlamasin.
    res.set("content-security-policy", "default-src 'none'; sandbox");
    res.type(path.extname(topUp!.receiptPath!)).send(data);
  });

  router.post("/topups/:id/approve", async (req, res) => {
    const topUpId = parse(id, req.params.id);
    // Kichik admin oʻz toʻlovini oʻzi tasdiqlay olmaydi.
    if (req.admin?.role !== "owner" && (await db.topUpRequest.count({ where: { id: topUpId, userId: req.user!.id } }))) throw new HttpError(403, "own_topup");
    await approveTopUp(db, topUpId, (tx, t) => audit(tx, req.user!.id, "topup.approve", t.id, { amount: t.amount, userId: t.userId }), req.user!.name);
    // Telegramdagi xabarlar ham yangilanadi.
    void bot?.afterReview(topUpId).catch((e: Error) => console.error("telegram topup:", e.name));
    res.json({ ok: true });
  });

  router.post("/topups/:id/reject", async (req, res) => {
    const topUpId = parse(id, req.params.id);
    const input = parse(z.object({ reason }), req.body);
    await rejectTopUp(db, topUpId, input.reason, (tx, t) => audit(tx, req.user!.id, "topup.reject", t.id, { amount: t.amount, userId: t.userId, reason: input.reason }), req.user!.name);
    void bot?.afterReview(topUpId).catch((e: Error) => console.error("telegram topup:", e.name));
    res.json({ ok: true });
  });

  // ---------- Ishlar ----------
  router.get("/jobs", async (req, res) => {
    const status = parse(z.enum(["QUEUED", "PROCESSING", "DONE", "FAILED"]).optional(), req.query.status || undefined);
    const n = parse(page, req.query.page);
    const rows = await db.job.findMany({ where: status ? { status } : {}, include: { user: { select: { name: true } } }, orderBy: { createdAt: "desc" }, skip: n * PAGE, take: PAGE + 1 });
    res.json(
      paged(rows, (j): AdminJobDto => ({
        id: j.id,
        userId: j.userId,
        userName: j.user.name,
        service: j.service,
        title: j.title,
        status: STATUS[j.status]!,
        price: j.price,
        refunded: j.chargeState === "REFUNDED",
        error: j.error,
        createdAt: j.createdAt.toISOString(),
      })),
    );
  });

  /** Xato bergan ishni qayta ishga tushirish. Pul allaqachon qaytgan, shuning uchun bepul. */
  router.post("/jobs/:id/retry", async (req, res) => {
    const jobId = parse(id, req.params.id);
    if (!available) throw new HttpError(503, "generation_unavailable");
    try {
      await db.$transaction(async (tx) => {
        const { count } = await tx.job.updateMany({
          where: { id: jobId, status: "FAILED", chargeState: "REFUNDED", deletedAt: null },
          data: { status: "QUEUED", attempts: 0, progress: 0, error: null, finishedAt: null, lockedAt: null },
        });
        if (count !== 1) throw new HttpError(409, "job_not_retryable");
        await audit(tx, req.user!.id, "job.retry", jobId);
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new HttpError(409, "active_job_exists");
      throw error;
    }
    onJobCreated();
    res.json({ ok: true });
  });

  router.post("/jobs/:id/refund", async (req, res) => {
    const jobId = parse(id, req.params.id);
    const input = parse(z.object({ reason }), req.body);
    await db.$transaction(async (tx) => {
      const job = await tx.job.findUnique({ where: { id: jobId } });
      if (!job) throw new HttpError(404, "not_found");
      if (job.status !== "DONE" && job.status !== "FAILED") throw new HttpError(409, "job_active");
      if (!(await refundCharge(tx, jobId, { includeCaptured: true, note: input.reason }))) throw new HttpError(409, "already_refunded");
      await notify(tx, job.userId, "jobRefunded", { title: job.title, amount: job.price }, "/balance");
      await audit(tx, req.user!.id, "job.refund", jobId, { amount: job.price, reason: input.reason });
    });
    res.json({ ok: true });
  });

  // ---------- Narxlar va referal sozlamalari ----------
  router.get("/settings", async (_req, res) => {
    res.json(await getSettings(db));
  });

  router.put("/settings", async (req, res) => {
    const { values } = parse(settingsBody, req.body);
    const entries = Object.entries(values) as [SettingKey, number][];
    for (const [key, value] of entries) {
      const [min, max] = LIMITS[key] ?? [0, 100_000_000];
      if (!SETTING_KEYS.includes(key) || value < min || value > max) throw new HttpError(400, "invalid_input");
    }
    const before = await getSettings(db);
    const changed = Object.fromEntries(entries.filter(([k, v]) => before[k] !== v).map(([k, v]) => [k, { from: before[k], to: v }]));
    await db.$transaction(async (tx) => {
      for (const [key, value] of entries) await tx.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
      if (Object.keys(changed).length) await audit(tx, req.user!.id, "settings.update", null, changed);
    });
    res.json(await getSettings(db));
  });

  // ---------- Slayd turlarini yoqish/oʻchirish ----------
  router.get("/slide-types", async (_req, res) => {
    const disabled = await getDisabledKinds(db);
    res.json({
      min: MIN_ENABLED_KINDS,
      items: SLIDE_KINDS.filter((k) => k !== "bullets").map((kind) => ({ kind, label: SLIDE_DEFS[kind].label, group: SLIDE_DEFS[kind].group, description: SLIDE_DEFS[kind].ai, locked: LOCKED_KINDS.includes(kind), enabled: !disabled.includes(kind) })),
    });
  });

  router.put("/slide-types", async (req, res) => {
    const { disabled } = parse(z.object({ disabled: z.array(z.string()).max(100) }), req.body);
    const next = cleanDisabledKinds(disabled);
    // Qulflangan yoki nomaʼlum tur oʻchirilmoqchi boʻlsa yoki yoqiq turlar juda kam qolsa rad etiladi
    if (disabled.some((k) => !(AI_BODY_KINDS as string[]).includes(k)) || !enoughKinds(next)) throw new HttpError(400, "min_slide_types");
    const before = await getDisabledKinds(db);
    await setDisabledKinds(db, next);
    await audit(db, req.user!.id, "slide_types.update", null, { from: before, to: next } as never);
    res.json({ disabled: next });
  });

  // ---------- AI qoʻshimcha koʻrsatmalari ----------
  router.get("/ai-instructions", async (_req, res) => {
    const rows = await db.aiInstruction.findMany();
    const saved = new Map(rows.map((r) => [r.slot, r.text]));
    const fx = await getSetting(db, "fx.usdUzs");
    const items = await Promise.all(
      AI_MODEL_SLOTS.map(async ([slot, label]) => {
        const model = AI_MODELS[await getSetting(db, `ai.model.${slot}`)] ?? AI_MODELS[0];
        return { slot, label, text: saved.get(slot) ?? "", model, inputUzsPerMillion: inputPriceUsd(model) * fx };
      }),
    );
    res.json({ max: AI_INSTRUCTION_MAX, items });
  });

  router.get("/ai-instructions/:slot/prompt", (req, res) => {
    const slot = AI_MODEL_SLOTS.find(([s]) => s === req.params.slot)?.[0];
    if (!slot) throw new HttpError(404, "not_found");
    res.json({ prompt: baseSystemPrompt(slot) });
  });

  router.put("/ai-instructions", async (req, res) => {
    const { values } = parse(instructionsBody, req.body);
    const slots = AI_MODEL_SLOTS.map(([s]) => s) as string[];
    if (Object.keys(values).some((k) => !slots.includes(k))) throw new HttpError(400, "invalid_input");
    const before = new Map((await db.aiInstruction.findMany()).map((r) => [r.slot, r.text]));
    const changed: Record<string, { from: string; to: string }> = {};
    await db.$transaction(async (tx) => {
      for (const [slot, raw] of Object.entries(values)) {
        const text = raw.trim();
        if ((before.get(slot) ?? "") === text) continue;
        changed[slot] = { from: (before.get(slot) ?? "").slice(0, 300), to: text.slice(0, 300) };
        if (text) await tx.aiInstruction.upsert({ where: { slot }, create: { slot, text }, update: { text } });
        else await tx.aiInstruction.deleteMany({ where: { slot } });
      }
      if (Object.keys(changed).length) await audit(tx, req.user!.id, "ai.instructions", null, changed);
    });
    res.json({ ok: true });
  });

  // ---------- Promokodlar ----------
  router.get("/promos", async (_req, res) => {
    const rows = await db.promoCode.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
    const body: AdminPromoDto[] = rows.map((p) => ({
      id: p.id,
      code: p.code,
      kind: p.kind,
      amount: p.amount,
      maxUses: p.maxUses,
      usedCount: p.usedCount,
      expiresAt: p.expiresAt?.toISOString() ?? null,
      active: p.active,
    }));
    res.json(body);
  });

  router.post("/promos", async (req, res) => {
    const input = parse(promoBody, req.body);
    const code = normalizeCode(input.code);
    try {
      await db.$transaction(async (tx) => {
        const promo = await tx.promoCode.create({ data: { ...input, code } });
        await audit(tx, req.user!.id, "promo.create", promo.id, { code, kind: input.kind, amount: input.amount });
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new HttpError(409, "promo_exists");
      throw error;
    }
    res.status(201).json({ ok: true });
  });

  router.patch("/promos/:id", async (req, res) => {
    const input = parse(z.object({ active: z.boolean() }), req.body);
    const promoId = parse(id, req.params.id);
    const { count } = await db.promoCode.updateMany({ where: { id: promoId }, data: input });
    if (!count) throw new HttpError(404, "not_found");
    await audit(db, req.user!.id, input.active ? "promo.enable" : "promo.disable", promoId);
    res.json({ ok: true });
  });

  // ---------- Eʼlonlar ----------
  const ann = () => {
    if (!announcements) throw new HttpError(503, "telegram_not_configured");
    return announcements;
  };
  const toAnnouncementDto = async (a: Announcement): Promise<AdminAnnouncementDto> => ({
    id: a.id,
    title: a.title,
    body: a.body,
    createdAt: a.createdAt.toISOString(),
    status: a.status,
    imageUrl: a.imageUrl,
    imageUploaded: Boolean(a.imageFile),
    buttonText: a.buttonText,
    buttonUrl: a.buttonUrl,
    buttonKind: a.buttonKind === "webapp" ? "webapp" : a.buttonKind === "url" ? "url" : null,
    startedAt: a.startedAt?.toISOString() ?? null,
    finishedAt: a.finishedAt?.toISOString() ?? null,
    deletedAt: a.deletedAt?.toISOString() ?? null,
    progress: await announcements!.progress(a.id),
  });
  const announcementId = (raw: unknown) => parse(id, raw);

  router.get("/announcements", async (_req, res) => {
    const rows = await db.announcement.findMany({ orderBy: { createdAt: "desc" }, take: 30 });
    res.json(await Promise.all(rows.map(toAnnouncementDto)));
  });

  /** Eʼlon rasmi (jpg/png/webp, 5 MB gacha): serverda saqlanadi, yaratishda `imageFile` sifatida beriladi. */
  router.post("/announcements/image", singleFile(IMAGE_MAX), async (req, res) => {
    const file = req.file;
    if (!file) throw new HttpError(400, "invalid_input");
    const type = sniffType(file.originalname, file.buffer);
    if (!type || (type !== "png" && type !== "jpg" && type !== "webp")) throw new HttpError(400, "image_type");
    const imageFile = await createStorage(env.FILES_DIR).save("announcements", type, file.buffer);
    await audit(db, req.user!.id, "announcement.image", imageFile, { size: file.size });
    res.status(201).json({ imageFile });
  });

  router.get("/announcements/:id/image", async (req, res) => {
    const row = await db.announcement.findUnique({ where: { id: announcementId(req.params.id) }, select: { imageFile: true } });
    if (!row?.imageFile) throw new HttpError(404, "not_found");
    const data = await createStorage(env.FILES_DIR).read(row.imageFile).catch(() => null);
    if (!data) throw new HttpError(404, "not_found");
    const type = row.imageFile.split(".").pop() as keyof typeof IMAGE_MIME;
    res.set({ "content-type": IMAGE_MIME[type] ?? "application/octet-stream", "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff" }).send(data);
  });

  /** Yangi eʼlon qoralama boʻlib saqlanadi; yuborish alohida (sinovdan keyin) bosiladi. */
  router.post("/announcements", async (req, res) => {
    const input = parse(announcementBody, req.body);
    if (input.imageFile && !(await createStorage(env.FILES_DIR).read(input.imageFile).catch(() => null))) throw new HttpError(400, "invalid_input");
    const created = await db.$transaction(async (tx) => {
      const row = await tx.announcement.create({ data: { ...input, createdById: req.user!.id } });
      await audit(tx, req.user!.id, "announcement.create", row.id, { title: input.title, image: Boolean(input.imageUrl || input.imageFile), button: Boolean(input.buttonText) });
      return row;
    });
    res.status(201).json({ ok: true, id: created.id });
  });

  router.get("/announcements/:id/audience", async (req, res) => {
    const found = await db.announcement.findUnique({ where: { id: announcementId(req.params.id) }, select: { id: true } });
    if (!found) throw new HttpError(404, "not_found");
    res.json({ recipients: await ann().audienceCount(), inApp: await db.user.count({ where: { blockedAt: null } }) });
  });

  /** Sinov: xabar faqat shu adminning oʻz Telegramiga boradi (bazaga yetkazish yozuvi yozilmaydi). */
  router.post("/announcements/:id/test", async (req, res) => {
    const service = ann();
    const row = await db.announcement.findUnique({ where: { id: announcementId(req.params.id) } });
    if (!row || row.status === "DELETED") throw new HttpError(404, "not_found");
    const account = await db.authAccount.findFirst({ where: { userId: req.user!.id, provider: "TELEGRAM" } });
    if (!account) throw new HttpError(409, "telegram_not_linked");
    const out = await service.sendOne(account.providerUserId, row);
    await audit(db, req.user!.id, "announcement.test", row.id, { result: out.kind });
    if (out.kind === "sent") return void res.json({ ok: true });
    if (out.kind === "blocked") throw new HttpError(409, "bot_not_started");
    if (out.kind === "retry") throw new HttpError(429, "try_later");
    throw new HttpError(502, "telegram_failed");
  });

  router.post("/announcements/:id/send", async (req, res) => {
    const service = ann();
    const row = await db.announcement.findUnique({ where: { id: announcementId(req.params.id) }, select: { id: true } });
    if (!row) throw new HttpError(404, "not_found");
    const result = await service.startSend(row.id, req.user!.id);
    if (result.started) await audit(db, req.user!.id, "announcement.send", row.id, { recipients: result.recipients });
    res.json({ ok: true, started: result.started, recipients: result.recipients });
  });

  router.post("/announcements/:id/delete", async (req, res) => {
    const row = await db.announcement.findUnique({ where: { id: announcementId(req.params.id) }, select: { id: true } });
    if (!row) throw new HttpError(404, "not_found");
    const result = await ann().startDelete(row.id);
    if (result.started) await audit(db, req.user!.id, "announcement.delete", row.id);
    res.json({ ok: true, started: result.started });
  });

  // ---------- Yordam xabarlari ----------
  router.get("/support", async (_req, res) => {
    const latest = await db.supportMessage.findMany({ distinct: ["userId"], orderBy: { createdAt: "desc" }, take: 100, include: { user: { select: { name: true } } } });
    const unread = await db.supportMessage.groupBy({ by: ["userId"], where: { fromAdmin: false, readAt: null }, _count: true });
    const counts = new Map(unread.map((u) => [u.userId, u._count]));
    const body: AdminSupportThreadDto[] = latest
      .map((m) => ({ userId: m.userId, userName: m.user.name, last: m.body, unread: counts.get(m.userId) ?? 0, updatedAt: m.createdAt.toISOString() }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    res.json(body);
  });

  router.get("/support/:userId", async (req, res) => {
    const userId = parse(id, req.params.userId);
    const user = await db.user.findUnique({ where: { id: userId }, select: { name: true } });
    if (!user) throw new HttpError(404, "not_found");
    const messages = await db.supportMessage.findMany({ where: { userId }, orderBy: { createdAt: "asc" }, take: 200 });
    await db.supportMessage.updateMany({ where: { userId, fromAdmin: false, readAt: null }, data: { readAt: new Date() } });
    res.json({ userName: user.name, messages: messages.map((m) => ({ id: m.id, fromAdmin: m.fromAdmin, body: m.body, createdAt: m.createdAt.toISOString() })) });
  });

  router.post("/support/:userId", async (req, res) => {
    const userId = parse(id, req.params.userId);
    const { text } = parse(textBody, req.body);
    if (!(await db.user.findUnique({ where: { id: userId } }))) throw new HttpError(404, "not_found");
    await db.$transaction(async (tx) => {
      await tx.supportMessage.create({ data: { userId, body: text, fromAdmin: true } });
      await notify(tx, userId, "supportReply", { body: text.slice(0, 300) }, "/help");
      await audit(tx, req.user!.id, "support.reply", userId);
    });
    res.status(201).json({ ok: true });
  });

  // ---------- API sarfi va audit ----------
  router.get("/usage", async (req, res) => {
    const days = parse(z.coerce.number().int().min(1).max(365).default(30), req.query.days);
    const rows = await db.apiUsage.groupBy({
      by: ["provider", "model", "service"],
      where: { createdAt: { gte: new Date(Date.now() - days * 86_400_000) } },
      _count: true,
      _sum: { inputTokens: true, outputTokens: true, costUsd: true },
    });
    const body: AdminUsageRowDto[] = rows
      .map((r) => ({
        provider: r.provider,
        model: r.model,
        service: r.service ?? "—",
        calls: r._count,
        inputTokens: r._sum.inputTokens ?? 0,
        outputTokens: r._sum.outputTokens ?? 0,
        costUsd: Number(r._sum.costUsd ?? 0),
      }))
      .sort((a, b) => b.costUsd - a.costUsd || b.calls - a.calls);
    res.json(body);
  });

  router.get("/audit", async (req, res) => {
    const n = parse(page, req.query.page);
    const rows = await db.auditLog.findMany({ orderBy: { createdAt: "desc" }, include: { admin: { select: { name: true } } }, skip: n * PAGE, take: PAGE + 1 });
    res.json(
      paged(rows, (r): AdminAuditDto => ({
        id: r.id,
        admin: r.admin.name,
        action: r.action,
        target: r.target,
        details: JSON.stringify(r.details),
        createdAt: r.createdAt.toISOString(),
      })),
    );
  });

  // ---------- Ishlar hisoboti kanali ----------
  const logChannel = () => {
    if (!bot) throw new HttpError(503, "telegram_not_configured");
    return bot.logChannel;
  };
  const logDto = (c: { chatId: string; title: string; enabled: boolean } | null) => (c ? { chatId: c.chatId, title: c.title, enabled: c.enabled } : null);

  router.get("/log-channel", async (_req, res) => {
    res.json({ channel: logDto(bot ? await bot.logChannel.get() : await db.logChannel.findUnique({ where: { id: "main" } })) });
  });

  router.put("/log-channel", async (req, res) => {
    const input = parse(z.object({ ref: z.string().trim().min(3).max(200) }), req.body);
    const channel = await logChannel().connect(input.ref);
    await audit(db, req.user!.id, "logchannel.set", channel.chatId, { title: channel.title });
    res.json({ channel: logDto(channel) });
  });

  router.patch("/log-channel", async (req, res) => {
    const input = parse(z.object({ enabled: z.boolean() }), req.body);
    const { count } = await db.logChannel.updateMany({ where: { id: "main" }, data: { enabled: input.enabled } });
    if (!count) throw new HttpError(404, "not_found");
    await audit(db, req.user!.id, "logchannel.toggle", null, input);
    res.json({ channel: logDto(await db.logChannel.findUnique({ where: { id: "main" } })) });
  });

  router.delete("/log-channel", async (req, res) => {
    await db.logChannel.deleteMany({ where: { id: "main" } });
    await audit(db, req.user!.id, "logchannel.remove", null);
    res.json({ ok: true });
  });

  // ---------- Majburiy obuna ----------
  const subs = () => {
    if (!bot) throw new HttpError(503, "telegram_not_configured");
    return bot.subscriptions;
  };
  const channelDto = async (c: { id: string; chatId: string; title: string; username: string | null; inviteLink: string; position: number; active: boolean; alertedAt: Date | null }) => ({
    id: c.id,
    chatId: c.chatId,
    title: c.title,
    username: c.username,
    inviteLink: c.inviteLink,
    position: c.position,
    active: c.active,
    /** Bot kanalda admin emasligi aniqlangan */
    problem: c.alertedAt !== null,
    joined: await db.channelSeen.count({ where: { channelId: c.id, joinedAt: { not: null } } }),
  });

  router.get("/subscription", async (_req, res) => {
    const settings = await subs().settings();
    const rows = await db.requiredChannel.findMany({ orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
    res.json({ ...settings, channels: await Promise.all(rows.map(channelDto)) });
  });

  router.patch("/subscription", async (req, res) => {
    const input = parse(z.object({ enabled: z.boolean().optional(), requireWeb: z.boolean().optional() }), req.body);
    const service = subs();
    if (input.enabled !== undefined) await service.setSetting(service.KEYS.enabled, input.enabled);
    if (input.requireWeb !== undefined) await service.setSetting(service.KEYS.requireWeb, input.requireWeb);
    await audit(db, req.user!.id, "subscription.settings", null, input);
    res.json(await service.settings());
  });

  router.post("/subscription/channels", async (req, res) => {
    const input = parse(z.object({ ref: z.string().trim().min(3).max(200), inviteLink: z.string().trim().max(200).optional() }), req.body);
    const channel = await subs().addChannel(input.ref, input.inviteLink || undefined);
    await audit(db, req.user!.id, "subscription.add", channel.id, { chatId: channel.chatId, title: channel.title });
    res.status(201).json(await channelDto(channel));
  });

  router.patch("/subscription/channels/:id", async (req, res) => {
    const input = parse(
      z.object({ active: z.boolean().optional(), position: z.number().int().min(0).max(1000).optional(), inviteLink: z.string().trim().regex(/^https:\/\/t\.me\/\S+$/).max(200).optional() }),
      req.body,
    );
    const channelId = parse(id, req.params.id);
    const { count } = await db.requiredChannel.updateMany({ where: { id: channelId }, data: input });
    if (!count) throw new HttpError(404, "not_found");
    await audit(db, req.user!.id, "subscription.update", channelId, input);
    res.json(await channelDto(await db.requiredChannel.findUniqueOrThrow({ where: { id: channelId } })));
  });

  router.delete("/subscription/channels/:id", async (req, res) => {
    const channelId = parse(id, req.params.id);
    const { count } = await db.requiredChannel.deleteMany({ where: { id: channelId } });
    if (!count) throw new HttpError(404, "not_found");
    await audit(db, req.user!.id, "subscription.remove", channelId);
    res.json({ ok: true });
  });

  return router;
}
