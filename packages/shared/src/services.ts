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
  "coursework",
  "thesis",
  "lessonPlan",
  "crossword",
  "summary",
  "translation",
  "resume",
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
  { id: "coursework", category: "documents", available: false },
  { id: "thesis", category: "documents", available: false },
  { id: "lessonPlan", category: "documents", available: false },
  { id: "summary", category: "documents", available: false },
  { id: "translation", category: "documents", available: false },
  { id: "resume", category: "documents", available: false },
  { id: "test", category: "tests", available: false },
  { id: "crossword", category: "tests", available: false },
];

export const PRESENTATION_TIERS = [
  { id: "standard", available: true },
  { id: "premium", available: false },
  { id: "pro", available: false },
] as const;

/** Serverda yoziladigan matnlar (chat) uchun nomlar. */
export const SERVICE_NAMES = {
  presentation: l("Taqdimot", "Презентация", "Presentation"),
  essay: l("Insho", "Эссе", "Essay"),
  referat: l("Referat", "Реферат", "Report"),
  independent: l("Mustaqil ish", "Самостоятельная работа", "Independent study"),
} as const;

export function findService(id: string): ServiceInfo | undefined {
  return SERVICES.find((s) => s.id === id);
}
