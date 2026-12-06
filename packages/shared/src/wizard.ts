import { findLanguage } from "./languages.js";
import type { L, Locale } from "./locale.js";
import type { ServiceId } from "./services.js";
import { DECK_THEMES, DOC_THEMES, PREMIUM_THEMES, RANDOM_TEMPLATE } from "./templates.js";

export type StepType =
  | "choice"
  | "multi-choice"
  | "text"
  | "textarea"
  | "slider"
  | "languages"
  | "templates"
  | "file"
  | "summary";

export interface StepOption {
  value: string;
  label: L;
  hint?: L;
  /** "Tez orada": koʻrinadi, tanlab boʻlmaydi */
  soon?: boolean;
  /** Variantlar farqi: tanlash kartasida belgi bilan roʻyxat qilib koʻrsatiladi */
  features?: L[];
  /** Narx kaliti (admin sozlamalari): kartada narx koʻrsatiladi */
  priceKey?: string;
}

export interface FileRef {
  id: string;
  name: string;
  size: number;
  /** Masalan "scanned_pdf" */
  warning?: string | null;
}

export type AnswerValue = string | number | string[] | FileRef[];
export type Answers = Record<string, AnswerValue>;

export interface WizardStep {
  id: string;
  type: StepType;
  title: L;
  /** Xulosa jadvalidagi qisqa nom */
  label: L;
  hint?: L;
  placeholder?: L;
  optional?: boolean;
  options?: StepOption[];
  /** Odam ismi: soʻzlarning bosh harfi kattalashtiriladi */
  personName?: boolean;
  /** Boshlangʻich qiymat profildagi ismdan olinadi */
  fromProfile?: boolean;
  /** Chatdagi savol (boʻlmasa sarlavha soʻraladi) */
  ask?: L;
  min?: number;
  max?: number;
  step?: number;
  unit?: L;
  default?: AnswerValue;
  minLength?: number;
  maxLength?: number;
  templates?: "presentation" | "document" | "premium";
  showIf?: { field: string; equals: string };
  /** Davom etishda AI aniqroq mavzu taklif qiladi */
  suggest?: boolean;
  /** "yes" tanlansa, koʻrsatilgan maydon uchun taklif soʻraladi */
  refines?: string;
  maxFiles?: number;
  maxSizeMb?: number;
  accept?: string[];
  /** Matni oʻqib boʻlmaydigan fayl (skaner) yuklanmaydi */
  rejectWarnings?: boolean;
}

export interface WizardConfig {
  service: ServiceId;
  steps: WizardStep[];
}

export type StepError = "required" | "too_short" | "too_long" | "invalid" | "out_of_range" | "too_many";

export const visibleSteps = (config: WizardConfig, answers: Answers): WizardStep[] =>
  config.steps.filter((s) => !s.showIf || answers[s.showIf.field] === s.showIf.equals);

export function defaultAnswers(config: WizardConfig): Answers {
  const answers: Answers = {};
  for (const step of config.steps) {
    if (step.default !== undefined) answers[step.id] = step.default;
    else if (step.type === "slider") answers[step.id] = step.min ?? 0;
  }
  return answers;
}

/** Otasining ismidan keyingi soʻzlar kichik harfda qoladi. */
const NAME_PARTICLES = new Set(["ogli", "ugli", "qizi", "kizi", "ўғли", "қизи", "угли", "кизи"]);

/** "xasan yarashov" → "Xasan Yarashov". Qolgan harflar oʻzgartirilmaydi. */
export const capitalizeName = (value: string): string =>
  value
    .trim()
    .replace(/\s+/g, " ")
    .replace(/(?<=^|[\s.\-("«])\p{Ll}[^\s.\-("«]*/gu, (word) =>
      NAME_PARTICLES.has(word.replace(/[ʻʼ‘’'`]/g, "")) ? word : word.charAt(0).toUpperCase() + word.slice(1),
    );

/** Profildan toʻldiriladigan maydonlarning boshlangʻich qiymati. */
export const profileAnswers = (config: WizardConfig, name: string): Answers =>
  Object.fromEntries(config.steps.filter((s) => s.fromProfile).map((s) => [s.id, capitalizeName(name).slice(0, s.maxLength)]));

export const isEmpty = (value: AnswerValue | undefined): boolean =>
  value === undefined || (typeof value === "string" ? value.trim() === "" : Array.isArray(value) && value.length === 0);

export function validateStep(step: WizardStep, value: AnswerValue | undefined): StepError | null {
  if (step.type === "summary") return null;
  if (isEmpty(value)) return step.optional ? null : "required";
  const allowed = (v: string) => step.options?.some((o) => o.value === v && !o.soon) ?? false;

  switch (step.type) {
    case "text":
    case "textarea": {
      if (typeof value !== "string") return "invalid";
      if (value.trim().length < (step.minLength ?? 1)) return "too_short";
      if (value.length > (step.maxLength ?? (step.type === "text" ? 200 : 3000))) return "too_long";
      return null;
    }
    case "slider": {
      if (typeof value !== "number" || !Number.isInteger(value)) return "invalid";
      return value < (step.min ?? 0) || value > (step.max ?? Infinity) ? "out_of_range" : null;
    }
    case "choice":
      return typeof value === "string" && allowed(value) ? null : "invalid";
    case "multi-choice":
      return Array.isArray(value) && value.every((v) => typeof v === "string" && allowed(v)) ? null : "invalid";
    case "languages":
      return typeof value === "string" && findLanguage(value) ? null : "invalid";
    case "templates": {
      // Taqdimot shablonlari bazada ham boʻlishi mumkin: serverda `resolveAnswers` roʻyxat bilan solishtiradi.
      if (step.templates !== "document") return typeof value === "string" && (value === RANDOM_TEMPLATE || /^[a-z0-9][a-z0-9-]{0,59}$/.test(value)) ? null : "invalid";
      const ids =
        step.templates === "document"
          ? DOC_THEMES.map((t) => t.id)
          : step.templates === "premium"
            ? [...PREMIUM_THEMES.map((t) => t.id), RANDOM_TEMPLATE]
            : [...DECK_THEMES.map((t) => t.id), RANDOM_TEMPLATE];
      return typeof value === "string" && ids.includes(value) ? null : "invalid";
    }
    case "file": {
      if (!Array.isArray(value)) return "invalid";
      if (value.length > (step.maxFiles ?? 1)) return "too_many";
      return value.every((f) => typeof f === "object" && typeof f.id === "string") ? null : "invalid";
    }
  }
}

/** Faqat maʼlum va koʻrinadigan maydonlarni qoldiradi hamda ularni tekshiradi. */
export function validateAnswers(config: WizardConfig, input: Record<string, unknown>) {
  const merged: Answers = { ...defaultAnswers(config), ...(input as Answers) };
  const answers: Answers = {};
  const errors: Record<string, StepError> = {};
  for (const step of visibleSteps(config, merged)) {
    if (step.type === "summary") continue;
    const value = merged[step.id];
    const error = validateStep(step, value);
    if (error) errors[step.id] = error;
    else if (!isEmpty(value)) answers[step.id] = typeof value !== "string" ? value! : step.personName ? capitalizeName(value) : value.trim();
  }
  return { ok: Object.keys(errors).length === 0, answers, errors };
}

/** Tanlovni odam oʻqiydigan matnga aylantiradi (xulosa jadvali, chat). */
export function describeAnswer(step: WizardStep, value: AnswerValue | undefined, locale: Locale): string {
  if (isEmpty(value)) return "—";
  const option = (v: string) => step.options?.find((o) => o.value === v)?.label[locale] ?? v;
  switch (step.type) {
    case "choice":
      return option(String(value));
    case "multi-choice":
      return (value as string[]).map(option).join(", ");
    case "languages":
      return findLanguage(String(value))?.native ?? String(value);
    case "slider":
      return step.unit ? `${value} ${step.unit[locale]}` : String(value);
    case "templates": {
      if (value === RANDOM_TEMPLATE) return { uz: "Tasodifiy", ru: "Случайный", en: "Random" }[locale];
      const themes: readonly { id: string; name: L }[] =
        step.templates === "document" ? DOC_THEMES : step.templates === "premium" ? PREMIUM_THEMES : DECK_THEMES;
      return themes.find((t) => t.id === value)?.name[locale] ?? String(value);
    }
    case "file":
      return (value as FileRef[]).map((f) => f.name).join(", ");
    default:
      return step.personName ? capitalizeName(String(value)) : String(value);
  }
}
