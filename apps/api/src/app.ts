import { publicRoutes } from "./routes/public.js";
import { templateRoutes } from "./routes/templates.js";
import { createTemplates } from "./templates/service.js";
import { setUploadedTemplatesRoot } from "./documents/pptx.js";
import cors from "cors";
import express, { type ErrorRequestHandler, type RequestHandler } from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import type { Env } from "./env.js";
import type { Db } from "./db.js";
import { loadSession } from "./auth/session.js";
import { authRoutes } from "./auth/routes.js";
import { telegramLoginRoutes } from "./auth/telegram-login.js";
import { devAuthRoutes } from "./auth/dev.js";
import { meRoutes } from "./routes/me.js";
import { draftRoutes } from "./routes/drafts.js";
import { jobRoutes } from "./routes/jobs.js";
import { aiRoutes } from "./routes/ai.js";
import { uploadRoutes } from "./routes/uploads.js";
import { billingRoutes } from "./routes/billing.js";
import { chatRoutes } from "./routes/chat.js";
import { socialRoutes } from "./routes/social.js";
import { subscriptionRoutes } from "./routes/subscription.js";
import { subscriptionGuard } from "./subscription/middleware.js";
import { adminRoutes } from "./routes/admin.js";
import { adminGuard, loadAdmin } from "./auth/admin.js";
import { createRoles } from "./auth/roles.js";
import { adminPanelRoutes } from "./routes/admin-panel.js";
import { createBot, type Bot } from "./telegram/bot.js";
import { createStorage } from "./files/storage.js";
import { createAnnouncements, type Announcements } from "./announcements/service.js";
import { telegramTransport } from "./announcements/transport.js";
import { smsRoutes, cardLast4 } from "./routes/sms.js";
import { tgAccountRoutes } from "./routes/tg-account.js";
import { createCardReader, type CardReader } from "./telegram/card-reader.js";
import { gramFactory } from "./telegram/gram.js";
import { processSms } from "./billing/sms-payments.js";
import { createProvider, type AiProvider } from "./ai/index.js";
import { generationAvailable } from "./ai/availability.js";
import { HttpError } from "./lib/errors.js";

/** CSRF himoyasi: oʻzgartiruvchi soʻrovlar faqat oʻz saytimizdan qabul qilinadi. */
function sameOrigin(env: Env): RequestHandler {
  return (req, _res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD" && req.get("origin") !== env.WEB_URL) {
      throw new HttpError(403, "bad_origin");
    }
    next();
  };
}

export interface AppOptions {
  ai?: AiProvider;
  /** Yangi ish navbatga qoʻshilganda ishchini uygʻotadi */
  onJobCreated?: () => void;
  bot?: Bot | null;
  /** Karta xabarlarini oʻqiydigan Telegram akkaunt (testlarda soxta) */
  reader?: CardReader;
  /** Eʼlonlarni botga yuboruvchi/oʻchiruvchi xizmat (testlarda soxta Telegram bilan) */
  announcements?: Announcements;
}

/** Telegram oʻquvchi: kelgan xabar SMS bilan bir xil moslashtirish yoʻlidan oʻtadi, natija adminlarga xabar qilinadi. */
export function makeReader(db: Db, env: Env, bot: Bot | null): CardReader {
  return createCardReader({
    db,
    env,
    factory: env.TG_API_ID && env.TG_API_HASH ? gramFactory(env.TG_API_ID, env.TG_API_HASH) : null,
    handle: async (sms) => {
      const result = await processSms(db, sms, new Date(), { cardLast4: cardLast4(env) });
      void bot?.notifySms(result).catch((e: Error) => console.error("tg xabari:", e.name));
      return result;
    },
    notifyAdmins: (text) => (bot ? bot.notifyAdmins(text) : Promise.resolve()),
  });
}

export function createApp(db: Db, env: Env, options: AppOptions = {}) {
  const ai = options.ai ?? createProvider(env);
  const available = generationAvailable(env, ai);
  const onJobCreated = options.onJobCreated ?? (() => {});
  const templates = createTemplates(db, env);
  setUploadedTemplatesRoot(templates.root);
  const bot = options.bot === undefined ? createBot(db, env) : options.bot;
  const reader = options.reader ?? makeReader(db, env, bot);
  const roles = createRoles(db, env);
  const announcements = options.announcements ?? createAnnouncements(db, bot ? telegramTransport(bot.telegramCall) : null, { storage: createStorage(env.FILES_DIR) });
  const app = express();
  app.set("trust proxy", env.TRUST_PROXY);
  app.use(helmet());
  // Brauzer /api ga web proksisi orqali keladi; toʻgʻridan-toʻgʻri chaqiruv faqat oʻz saytimizdan.
  app.use(cors({ origin: env.WEB_URL, credentials: true }));
  // AI koʻrsatmalari (8 ta matn, har biri 50 000 belgigacha) uchun kattaroq chegara, faqat shu yoʻlda.
  const jsonDefault = express.json({ limit: "200kb" });
  const jsonLarge = express.json({ limit: "2mb" });
  app.use((req, res, next) => (req.path === "/api/admin/ai-instructions" ? jsonLarge : jsonDefault)(req, res, next));
  app.use(cookieParser());

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  const limiter = (limit: number) =>
    rateLimit({
      windowMs: 60_000,
      limit,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      message: { error: "rate_limited" },
    });

  // SMS webhook: sessiya va Origin tekshiruvi yoʻq (telefon chaqiradi), oʻz kaliti va limiti bor.
  app.use("/api", smsRoutes(db, env, bot));
  // Productionda 240/daqiqa (IP boʻyicha). development da koʻproq: e2e da hamma soʻrov bitta IP dan (Next proksi) keladi.
  app.use("/api", limiter(env.NODE_ENV === "development" ? 2400 : 240), sameOrigin(env), loadSession(db), loadAdmin(roles));
  // Telegram orqali kirish oʻz limitiga ega: sayt har 2 soniyada tekshiradi.
  app.use("/api/auth/telegram", telegramLoginRoutes(db, env, bot));
  app.use("/api/auth", limiter(env.NODE_ENV === "development" ? 400 : 40), authRoutes(db, env)); // development: e2e bir daqiqada koʻp test kirish qiladi
  if (env.NODE_ENV === "development") {
    app.use("/api/auth", devAuthRoutes(db, env));
  }
  // Ochiq sayt (SEO) maʼlumoti: sessiyasiz, obuna tekshiruvidan oldin (faqat GET, maxfiy narsa yoʻq).
  app.use("/api", publicRoutes(db));
  // Majburiy obuna: pastdagi hamma yoʻllar uchun. Yangi router shu qatordan KEYIN ulansin.
  const subs = bot?.subscriptions ?? null;
  app.use("/api", subscriptionGuard(subs));
  app.use("/api", subscriptionRoutes(subs));
  app.use("/api", meRoutes(db, env, available));
  app.use("/api", draftRoutes(db));
  app.use("/api", jobRoutes(db, env, onJobCreated, bot, available));
  app.use("/api", aiRoutes(db, ai));
  app.use("/api", uploadRoutes(db, env));
  app.use("/api", billingRoutes(db, env, bot, reader));
  app.use("/api", chatRoutes(db, ai, onJobCreated, available));
  app.use("/api", socialRoutes(db, env));
  // Admin endpointlari (shablonlar ham): ruxsat tekshiruvi bitta joyda, hamma admin routerlaridan oldin.
  app.use("/api/admin", adminGuard());
  app.use("/api", templateRoutes(db, env, templates));
  app.use("/api/admin/telegram-account", tgAccountRoutes(db, env, reader));
  app.use("/api/admin", adminPanelRoutes(db, env, roles, bot));
  app.use("/api/admin", adminRoutes(db, env, onJobCreated, available, bot, roles, announcements));

  app.use("/api", () => {
    throw new HttpError(404, "not_found");
  });

  const onError: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error instanceof HttpError) {
      res.status(error.status).json({ error: error.code });
      return;
    }
    // express.json() xatolarida status bor
    const status = typeof error?.status === "number" && error.status < 500 ? error.status : 500;
    if (status === 500) console.error(error);
    res.status(status).json({ error: status === 500 ? "server_error" : "invalid_input" });
  };
  app.use(onError);

  return app;
}
