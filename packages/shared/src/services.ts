/**
 * Xizmatlar katalogi. Yangi xizmat shu yerga qoʻshiladi, keyin unga
 * wizard config, narx qoidasi va generator yoziladi.
 */
import { l } from "./locale.js";

export const SERVICE_IDS = [
  "presentation",
  "essay",
  "referat",
  "independent",
  "test",
  "crossword",
  "summary",
] as const;
export type ServiceId = (typeof SERVICE_IDS)[number];

export type ServiceCategory = "presentations" | "documents" | "tests";

export interface ServiceInfo {
  id: ServiceId;
  category: ServiceCategory;
  available: boolean;
}

export const SERVICES: readonly ServiceInfo[] = [
  { id: "presentation", category: "presentations", available: true },
  { id: "essay", category: "documents", available: true },
  { id: "referat", category: "documents", available: true },
  { id: "independent", category: "documents", available: true },
  { id: "summary", category: "documents", available: true },
  { id: "test", category: "tests", available: false },
  { id: "crossword", category: "tests", available: false },
];

export const PRESENTATION_TIERS = [
  { id: "standard", available: true },
  { id: "premium", available: true },
] as const;

/** Faqat asosiy balansdan toʻlanadigan daraja (bonus ishlamaydi). */
export const isRealOnly = (service: string, answers: Record<string, unknown>) => service === "presentation" && answers.tier === "premium";

/** Serverda yoziladigan matnlar (chat) uchun nomlar. */
export const SERVICE_NAMES = {
  presentation: l("Taqdimot", "Презентация", "Presentation"),
  essay: l("Insho", "Эссе", "Essay"),
  referat: l("Referat", "Реферат", "Report"),
  independent: l("Mustaqil ish", "Самостоятельная работа", "Independent study"),
  summary: l("Konspekt", "Конспект", "Summary notes"),
} as const;

export function findService(id: string): ServiceInfo | undefined {
  return SERVICES.find((s) => s.id === id);
}
