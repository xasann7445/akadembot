import type { ChatThread, Prisma } from "@prisma/client";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { findWizard, SERVICE_NAMES, type ChatState, type ChatThreadDto, type Locale, type ServiceId } from "@akadembot/shared";
import { trackedAi, type AiProvider } from "../ai/index.js";
import { requireAuth } from "../auth/session.js";
import { advance, applyAnswer, begin, emptyState, findStep, parseTyped, question, reply, startMessage } from "../chat/flow.js";
import { CHAT_SERVICES, detectIntent, mockIntent } from "../chat/intent.js";
import type { Db } from "../db.js";
import { createJob } from "../jobs/create.js";
import { resolveAnswers } from "../jobs/resolve.js";
import { HttpError } from "../lib/errors.js";
import { visibleTemplates } from "../templates/themes.js";
import { parse } from "../lib/validate.js";

const textBody = z.object({ text: z.string().trim().min(1).max(3000) });
const newBody = z.object({ message: z.string().trim().max(500).optional() });
const answerBody = z.object({
  stepId: z.string().max(40),
  value: z.union([z.string().max(3000), z.number(), z.array(z.object({ id: z.string(), name: z.string(), size: z.number() }).passthrough()).max(10), z.null()]),
});
const serviceBody = z.object({ service: z.enum(CHAT_SERVICES) });
const editBody = z.object({ stepId: z.string().max(40) });
const confirmBody = z.object({ expectedPrice: z.number().int().optional() });

interface Turn {
  state: ChatState;
  /** Tartib bilan yoziladigan xabarlar */
  messages: { role: "USER" | "ASSISTANT"; content: string }[];
}

const said = (content: string) => ({ role: "USER" as const, content });
const answered = (content: string) => ({ role: "ASSISTANT" as const, content });

const readState = (thread: ChatThread): ChatState => ({ ...emptyState(), ...(thread.state as unknown as Partial<ChatState>) });

export function chatRoutes(db: Db, ai: AiProvider, onJobCreated: () => void, available: boolean) {
  const router = Router();
  const limit = rateLimit({
    windowMs: 10 * 60_000,
    limit: 120,
    keyGenerator: (req) => req.user!.id,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "rate_limited" },
  });

  async function own(id: string, userId: string) {
    const thread = await db.chatThread.findFirst({ where: { id, userId } });
    if (!thread) throw new HttpError(404, "not_found");
    return thread;
  }

  async function view(id: string): Promise<ChatThreadDto> {
    const thread = await db.chatThread.findUniqueOrThrow({
      where: { id },
      include: { messages: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] } },
    });
    return {
      id: thread.id,
      state: readState(thread),
      messages: thread.messages.map((m) => ({ id: m.id, role: m.role === "USER" ? "user" : "assistant", content: m.content })),
    };
  }

  async function save(id: string, turn: Turn) {
    const start = Date.now();
    await db.$transaction([
      db.chatThread.update({ where: { id }, data: { state: turn.state as unknown as Prisma.InputJsonValue, updatedAt: new Date() } }),
      // Bir soniyada yozilgan xabarlar tartibi saqlanishi uchun vaqtni oʻzimiz beramiz.
      ...turn.messages.map((m, i) => db.chatMessage.create({ data: { ...m, threadId: id, createdAt: new Date(start + i) } })),
    ]);
    return view(id);
  }

  /** Buyurtma boshlanmagan holatda erkin matn: niyatni aniqlaymiz. */
  async function route(userId: string, locale: Locale, state: ChatState, text: string): Promise<Turn> {
    const tracked = trackedAi(db, ai, { userId, service: "chat" });
    const intent = await detectIntent(tracked, text).catch((error: Error) => {
      console.error("chat.intent:", error.message);
      return mockIntent(text);
    });
    if (intent.service === "none") return { state: emptyState(state.round), messages: [said(text), answered(reply(locale, "hello"))] };
    const next = begin(intent.service, intent, state.round + 1);
    return { state: next, messages: [said(text), answered(startMessage(next, locale)), answered(question(next, locale))] };
  }

  async function answerStep(userId: string, locale: Locale, state: ChatState, stepId: string, value: unknown, spoken?: string): Promise<Turn> {
    const step = findStep(state, stepId);
    if (state.phase !== "asking" || state.stepId !== stepId || !step) throw new HttpError(409, "stale_step");
    // Fayllar faqat foydalanuvchining oʻz yuklamalari boʻlishi mumkin.
    let checked = value as Parameters<typeof applyAnswer>[2];
    if (step.type === "file" && Array.isArray(value) && value.length) {
      const resolved = await resolveAnswers(db, userId, findWizard(state.service!)!, { [step.id]: value as never });
      checked = resolved[step.id]!;
    }
    // Taqdimot shablonlari bazada: javob matnida slug emas, nomi yoziladi.
    const names = step.templates === "presentation" ? Object.fromEntries((await visibleTemplates(db)).map(({ row, theme }) => [row.slug, theme.name[locale]])) : {};
    const result = applyAnswer(state, step, checked, locale, names);
    if (!result) throw new HttpError(400, "invalid_input");
    return { state: result.state, messages: [said(spoken ?? result.label), answered(question(result.state, locale))] };
  }

  router.get("/chat/threads", requireAuth, async (req, res) => {
    const threads = await db.chatThread.findMany({
      where: { userId: req.user!.id },
      orderBy: { updatedAt: "desc" },
      take: 30,
      include: { messages: { where: { role: "USER" }, orderBy: { createdAt: "asc" }, take: 1 } },
    });
    res.json(
      threads.map((t) => ({
        id: t.id,
        title: t.messages[0]?.content.slice(0, 60) || SERVICE_NAMES[readState(t).service as keyof typeof SERVICE_NAMES]?.[req.user!.locale] || "…",
        updatedAt: t.updatedAt.toISOString(),
      })),
    );
  });

  router.post("/chat/threads", requireAuth, limit, async (req, res) => {
    const { message } = parse(newBody, req.body);
    const { id: userId, locale } = req.user!;
    const thread = await db.chatThread.create({ data: { userId, state: emptyState() as unknown as Prisma.InputJsonValue } });
    const turn: Turn = message
      ? await route(userId, locale, emptyState(), message)
      : { state: emptyState(), messages: [answered(reply(locale, "hello"))] };
    res.status(201).json(await save(thread.id, turn));
  });

  router.get("/chat/threads/:id", requireAuth, async (req, res) => {
    await own(String(req.params.id), req.user!.id);
    res.json(await view(String(req.params.id)));
  });

  router.delete("/chat/threads/:id", requireAuth, async (req, res) => {
    const thread = await own(String(req.params.id), req.user!.id);
    await db.chatThread.delete({ where: { id: thread.id } });
    res.json({ ok: true });
  });

  router.post("/chat/threads/:id/messages", requireAuth, limit, async (req, res) => {
    const { text } = parse(textBody, req.body);
    const { id: userId, locale } = req.user!;
    const thread = await own(String(req.params.id), userId);
    const state = readState(thread);

    let turn: Turn;
    if (/^(bekor( qil(ish)?)?|отмена|cancel)$/i.test(text) && state.service && state.phase !== "created") {
      turn = { state: emptyState(state.round), messages: [said(text), answered(reply(locale, "cancelled"))] };
    } else if (state.phase === "asking") {
      const step = findStep(state, state.stepId)!;
      const value = parseTyped(step, text);
      const valid = value !== undefined && applyAnswer(state, step, value, locale);
      turn = valid
        ? await answerStep(userId, locale, state, step.id, value, text)
        : { state, messages: [said(text), answered(reply(locale, value === undefined ? "useButtons" : "invalid"))] };
    } else if (state.phase === "confirm") {
      turn = { state, messages: [said(text), answered(reply(locale, "confirm"))] };
    } else {
      turn = await route(userId, locale, state, text.slice(0, 500));
    }
    res.json(await save(thread.id, turn));
  });

  router.post("/chat/threads/:id/service", requireAuth, limit, async (req, res) => {
    const { service } = parse(serviceBody, req.body);
    const { id: userId, locale } = req.user!;
    const thread = await own(String(req.params.id), userId);
    const next = begin(service as ServiceId, {}, readState(thread).round + 1);
    res.json(
      await save(thread.id, {
        state: next,
        messages: [said(SERVICE_NAMES[service][locale]), answered(startMessage(next, locale)), answered(question(next, locale))],
      }),
    );
  });

  router.post("/chat/threads/:id/answer", requireAuth, limit, async (req, res) => {
    const { stepId, value } = parse(answerBody, req.body);
    const { id: userId, locale } = req.user!;
    const thread = await own(String(req.params.id), userId);
    res.json(await save(thread.id, await answerStep(userId, locale, readState(thread), stepId, value)));
  });

  /** Xulosadagi javobni qayta soʻrash. */
  router.post("/chat/threads/:id/edit", requireAuth, limit, async (req, res) => {
    const { stepId } = parse(editBody, req.body);
    const { id: userId, locale } = req.user!;
    const thread = await own(String(req.params.id), userId);
    const state = readState(thread);
    if (state.phase !== "confirm" || !findStep(state, stepId)) throw new HttpError(409, "stale_step");
    const next = advance({ ...state, answered: state.answered.filter((id) => id !== stepId) });
    res.json(await save(thread.id, { state: next, messages: [answered(question(next, locale))] }));
  });

  router.post("/chat/threads/:id/cancel", requireAuth, limit, async (req, res) => {
    const { id: userId, locale } = req.user!;
    const thread = await own(String(req.params.id), userId);
    res.json(await save(thread.id, { state: emptyState(readState(thread).round), messages: [answered(reply(locale, "cancelled"))] }));
  });

  router.post("/chat/threads/:id/confirm", requireAuth, limit, async (req, res) => {
    const { expectedPrice } = parse(confirmBody, req.body);
    const { id: userId, locale } = req.user!;
    const thread = await own(String(req.params.id), userId);
    const state = readState(thread);
    if (state.phase === "created") return void res.json(await view(thread.id));
    if (state.phase !== "confirm" || !state.service) throw new HttpError(409, "stale_step");

    // Kalit suhbat va buyurtma raqamiga bogʻliq: ikki marta bosilsa bitta ish.
    const job = await createJob(db, userId, {
      service: state.service,
      answers: state.answers,
      requestKey: `chat:${thread.id}:${state.round}`,
      expectedPrice,
    }, available);
    onJobCreated();
    res.json(
      await save(thread.id, {
        state: { ...state, phase: "created", stepId: null, jobId: job.id },
        messages: [answered(reply(locale, "created"))],
      }),
    );
  });

  return router;
}
