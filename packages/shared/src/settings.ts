/**
 * Admin paneldan oʻzgartiriladigan sozlamalar. Bu yerdagi qiymatlar faqat
 * boshlangʻich holat: bazadagi qiymat ustun turadi. Summalar butun soʻmda.
 */
export const DEFAULT_SETTINGS = {
  "signup.bonus": 3000,
  "price.presentation.standard": 3000,
  "price.presentation.premium": 6000,
  "price.essay.base": 2000,
  "price.essay.baseWords": 600,
  "price.essay.stepWords": 100,
  "price.essay.stepPrice": 300,
  "price.referat.base": 4000,
  "price.referat.basePages": 15,
  "price.referat.pagePrice": 200,
  "price.summary.short": 1500,
  "price.summary.medium": 2500,
  "price.summary.detailed": 4000,
  "referral.inviterBonus": 1500,
  "referral.percent": 20,
  "referral.months": 12,
  /** AI xarajatini soʻmga aylantirish kursi (1 USD) */
  "fx.usdUzs": 12800,
  /** Xizmat uchun AI modeli: AI_MODELS ichidagi tartib raqami (0 = Haiku, 1 = Sonnet, 2 = Opus) */
  "ai.model.essay": 0,
  "ai.model.referat": 0,
  "ai.model.independent_work": 0,
  "ai.model.presentation_standard": 0,
  "ai.model.presentation_premium": 0,
  "ai.model.summary": 0,
  "ai.model.topic_suggest": 0,
  "ai.model.chat": 0,
} as const;

/** Admin tanlaydigan Claude modellari (tartib raqami sozlamada saqlanadi). */
export const AI_MODELS = ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5"] as const;
export type AiModelId = (typeof AI_MODELS)[number];

export const AI_MODEL_SLOTS = [
  ["essay", "Insho"],
  ["referat", "Referat"],
  ["independent_work", "Mustaqil ish"],
  ["presentation_standard", "Taqdimot: Standart"],
  ["presentation_premium", "Taqdimot: Premium"],
  ["summary", "Konspekt"],
  ["topic_suggest", "Mavzu taklifi"],
  ["chat", "Chat"],
] as const;
export type AiModelSlot = (typeof AI_MODEL_SLOTS)[number][0];

/** Admin "AI ko'rsatmalari" sahifasidagi xizmatlar (model slotlari bilan bir xil) va matn chegarasi. */
export const AI_INSTRUCTION_MAX = 50_000;

/** Qaysi AI chaqiruvi qaysi xizmat (slot) ga tegishli. */
export function aiSlot(service: string | undefined, purpose: string, tier?: unknown): AiModelSlot {
  return (
    purpose.startsWith("topic.") ? "topic_suggest"
    : service === "presentation" ? (tier === "premium" ? "presentation_premium" : "presentation_standard")
    : service === "independent" ? "independent_work"
    : service === "essay" || service === "referat" || service === "summary" ? service
    : "chat"
  );
}

/** Qaysi AI chaqiruvi qaysi model sozlamasidan foydalanadi. */
export const aiModelKey = (service: string | undefined, purpose: string, tier?: unknown): SettingKey => `ai.model.${aiSlot(service, purpose, tier)}`;

export type SettingKey = keyof typeof DEFAULT_SETTINGS;
export type Settings = Record<SettingKey, number>;
export const SETTING_KEYS = Object.keys(DEFAULT_SETTINGS) as SettingKey[];
