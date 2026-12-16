import path from "node:path";
import { z } from "zod";

const optional = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v : undefined));

/** .env dagi boʻsh "KALIT=" berilmagan hisoblanadi (aks holda Number("") = 0). */
const blankAsUnset = <T extends z.ZodType>(inner: T) => z.preprocess((v) => (v === "" ? undefined : v), inner);

const withDefault = (fallback: string) => optional.transform((v) => v ?? fallback);

const schema = z.object({
  // Xavfsiz standart: NODE_ENV berilmasa test kirish ochilmaydi.
  NODE_ENV: blankAsUnset(z.enum(["development", "test", "production"]).default("production")),
  PORT: blankAsUnset(z.coerce.number().int().positive().default(4000)),
  WEB_URL: z.url().transform((u) => new URL(u).origin),
  DATABASE_URL: z.string().min(1),
  TRUST_PROXY: blankAsUnset(z.coerce.number().int().min(0).default(1)),

  TELEGRAM_BOT_TOKEN: optional,
  TELEGRAM_BOT_USERNAME: optional,
  /** Faqat development: e2e dagi soxta Telegram serveri. Boshqa muhitda eʼtiborga olinmaydi. */
  TELEGRAM_API_URL: optional,
  /** Faqat bitta instansda true boʻlsin (long polling) */
  TELEGRAM_BOT_POLLING: withDefault("true").transform((v) => v === "true"),
  ADMIN_TELEGRAM_IDS: optional,
  /** Asosiy admin (ega). Berilmasa ADMIN_TELEGRAM_IDS dagi birinchi ID. */
  OWNER_TELEGRAM_ID: optional,
  ADMIN_TELEGRAM_ID: optional,
  GOOGLE_CLIENT_ID: optional,
  GOOGLE_CLIENT_SECRET: optional,

  AI_PROVIDER: withDefault("mock").pipe(z.enum(["mock", "groq", "anthropic"])),
  ANTHROPIC_API_KEY: optional,
  ANTHROPIC_MODEL: withDefault("claude-haiku-5-5"),
  GROQ_API_KEY: optional,
  GROQ_MODEL: withDefault("openai/gpt-oss-120b"),
  AI_MOCK_DELAY_MS: blankAsUnset(z.coerce.number().int().min(0).default(25)),

  CARD_NUMBER: optional,
  CARD_HOLDER: optional,
  /** Karta oxirgi 4 raqami (CardXabar xabarlarini filtrlash); boʻsh boʻlsa CARD_NUMBER dan olinadi */
  CARD_LAST4: optional,
  /** SMS forwarder (telefon) webhook uchun uzun tasodifiy kalit; boʻsh boʻlsa avto-tasdiqlash oʻchiq */
  SMS_WEBHOOK_SECRET: optional.refine((v) => v === undefined || v.length >= 24, "SMS_WEBHOOK_SECRET kamida 24 belgi boʻlsin"),
  /** Karta xabarlarini oʻqiydigan Telegram akkaunt (my.telegram.org) */
  TG_API_ID: blankAsUnset(z.coerce.number().int().positive().optional()),
  TG_API_HASH: optional,
  /** Sessiyani bazada shifrlash kaliti: 32 bayt, base64. Yaratish: openssl rand -base64 32 */
  TG_SESSION_ENC_KEY: optional.refine((v) => v === undefined || Buffer.from(v, "base64").length === 32, "TG_SESSION_ENC_KEY 32 bayt (base64) boʻlsin"),
  SUPPORT_TELEGRAM_URL: optional,

  FILES_DIR: withDefault("storage").transform((v) => path.resolve(v)),
  SOFFICE_PATH: optional,
  WORKER_ENABLED: withDefault("true").transform((v) => v === "true"),
});

export type Env = z.infer<typeof schema>;

export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    throw new Error(`.env sozlamalarida xato:\n${fields.join("\n")}`);
  }
  return parsed.data;
}
