import {
  capitalizeName,
  CONTENT_LANGUAGES,
  defaultAnswers,
  describeAnswer,
  findWizard,
  isEmpty,
  SERVICE_NAMES,
  validateStep,
  visibleSteps,
  type AnswerValue,
  type ChatState,
  type Locale,
  type ServiceId,
  type WizardStep,
} from "@akadembot/shared";
import { toScript } from "../ai/script.js";
import type { Intent } from "./intent.js";

/** Chatda alohida soʻralmaydigan qadamlar. */
const SILENT = new Set(["summary", "refine"]);

const TEXTS = {
  uz: {
    hello: "Nima tayyorlab beray? Taqdimot, insho, referat yoki mustaqil ish tanlang yoki oʻz soʻzingiz bilan yozing.",
    start: "Yaxshi, {service} tayyorlaymiz. Bir nechta savolim bor.",
    confirm: "Hammasi tayyor. Maʼlumotlarni tekshirib, «Tasdiqlash» tugmasini bosing.",
    useButtons: "Iltimos, quyidagi tugmalar orqali javob bering.",
    invalid: "Bu javob mos kelmadi. Qaytadan urinib koʻring.",
    created: "Qabul qilindi! Ishingiz tayyorlanmoqda.",
    cancelled: "Buyurtma bekor qilindi. Yana nima tayyorlab beray?",
    skipped: "Oʻtkazib yuborildi",
  },
  ru: {
    hello: "Что подготовить? Выберите презентацию, эссе, реферат или самостоятельную работу — или напишите своими словами.",
    start: "Хорошо, делаем: {service}. Задам несколько вопросов.",
    confirm: "Всё готово. Проверьте данные и нажмите «Подтвердить».",
    useButtons: "Пожалуйста, ответьте кнопками ниже.",
    invalid: "Такой ответ не подходит. Попробуйте ещё раз.",
    created: "Принято! Ваша работа готовится.",
    cancelled: "Заказ отменён. Что подготовить?",
    skipped: "Пропущено",
  },
  en: {
    hello: "What shall I make? Pick a presentation, essay, report or independent study — or just tell me.",
    start: "Great, let's make: {service}. I have a few questions.",
    confirm: "All set. Check the details and press “Confirm”.",
    useButtons: "Please answer with the buttons below.",
    invalid: "That answer does not fit. Please try again.",
    created: "Got it! Your work is being prepared.",
    cancelled: "Order cancelled. What shall I make?",
    skipped: "Skipped",
  },
} satisfies Record<Locale, Record<string, string>>;

export type ReplyKey = keyof (typeof TEXTS)["uz"];

export const reply = (locale: Locale, key: ReplyKey, vars: Record<string, string> = {}) =>
  TEXTS[locale][key].replace(/\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");

export const emptyState = (round = 0): ChatState => ({ service: null, phase: "idle", stepId: null, answers: {}, answered: [], jobId: null, round });

export function findStep(state: ChatState, stepId: string | null): WizardStep | undefined {
  return state.service ? findWizard(state.service)?.steps.find((s) => s.id === stepId) : undefined;
}

const stepsToAsk = (state: ChatState) =>
  visibleSteps(findWizard(state.service!)!, state.answers).filter(
    // Taqdimotda reja chatda soʻralmaydi: standart "Rejasiz".
    (s) => !SILENT.has(s.id) && !(s.id === "planMode" && state.service === "presentation") && s.type !== "summary",
  );

/** Keyingi javobsiz savolga oʻtadi; savol qolmasa tasdiqlashga. */
export function advance(state: ChatState): ChatState {
  const next = stepsToAsk(state).find((s) => !state.answered.includes(s.id));
  return next ? { ...state, phase: "asking", stepId: next.id } : { ...state, phase: "confirm", stepId: null };
}

export const question = (state: ChatState, locale: Locale) => {
  const step = findStep(state, state.stepId);
  if (!step) return reply(locale, "confirm");
  if (step.ask) return step.ask[locale];
  return step.hint ? `${step.title[locale]}\n${step.hint[locale]}` : step.title[locale];
};

/** Tanlangan xizmat va xabardan olingan maʼlumotlar bilan yangi buyurtma. */
export function begin(service: ServiceId, intent: Partial<Intent>, round: number): ChatState {
  const wizard = findWizard(service)!;
  const state: ChatState = { ...emptyState(round), service, answers: defaultAnswers(wizard), answered: [] };
  if (service === "presentation") state.answers.refine = "no";

  const quantityStep = service === "presentation" ? "slides" : service === "essay" ? "words" : "pages";
  const found: Record<string, AnswerValue | undefined> = {
    language: intent.language || undefined,
    topic: intent.topic || undefined,
    subject: intent.subject || undefined,
    [quantityStep]: intent.quantity || undefined,
  };
  for (const step of wizard.steps) {
    const value = found[step.id];
    // Chegaradan tashqari yoki notoʻgʻri qiymat olinmaydi — savol beriladi.
    if (value !== undefined && !validateStep(step, value)) {
      state.answers[step.id] = value;
      state.answered.push(step.id);
    }
  }
  return advance(state);
}

export const startMessage = (state: ChatState, locale: Locale) =>
  reply(locale, "start", { service: SERVICE_NAMES[state.service as keyof typeof SERVICE_NAMES][locale].toLocaleLowerCase(locale) });

/** Javobni tekshirib yozadi; null — oʻtkazib yuborish (yoki standart qiymat). */
export function applyAnswer(state: ChatState, step: WizardStep, value: AnswerValue | null, locale: Locale, templateNames: Record<string, string> = {}) {
  const fallback = defaultAnswers(findWizard(state.service!)!)[step.id];
  const chosen = value === null ? fallback : typeof value !== "string" ? value : step.personName ? capitalizeName(value) : value.trim();
  if (validateStep(step, chosen)) return null;

  const answers = { ...state.answers };
  if (isEmpty(chosen)) delete answers[step.id];
  else answers[step.id] = chosen!;
  const next = advance({ ...state, answers, answered: [...state.answered.filter((id) => id !== step.id), step.id] });
  const label = isEmpty(chosen) ? reply(locale, "skipped") : describeAnswer(step, chosen, locale, templateNames);
  return { state: next, label };
}

const fold = (s: string) => s.toLowerCase().replace(/[ʻʼ'’`]/g, "").trim();

/** Erkin yozilgan javobni qadam turiga moslaydi. undefined — tushunilmadi. */
export function parseTyped(step: WizardStep, text: string): AnswerValue | null | undefined {
  const value = fold(text);
  if (step.optional && ["otkazib yuborish", "yoq", "пропустить", "нет", "skip", "no", "-"].includes(value)) return null;
  switch (step.type) {
    case "text":
    case "textarea":
      return text;
    case "slider": {
      const number = value.match(/\d+/)?.[0];
      return number ? Number(number) : undefined;
    }
    case "choice":
      return step.options!.find((o) => !o.soon && [o.value, ...Object.values(o.label)].some((l) => fold(l) === value))?.value;
    case "languages":
      return CONTENT_LANGUAGES.find((l) => [l.code, l.native, l.english, toScript(l.native, "uz")].some((n) => fold(n) === value))?.code;
    default:
      return undefined;
  }
}
