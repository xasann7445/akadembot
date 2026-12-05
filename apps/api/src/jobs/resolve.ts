import { DECK_THEMES, RANDOM_TEMPLATE, type Answers, type WizardConfig } from "@akadembot/shared";
import type { Db } from "../db.js";

/** Ish yaratishdan oldin serverda aniqlanadigan qiymatlar. */
export async function resolveAnswers(_db: Db, _userId: string, wizard: WizardConfig, answers: Answers): Promise<Answers> {
  const resolved = { ...answers };
  if (wizard.service === "presentation" && resolved.template === RANDOM_TEMPLATE) {
    resolved.template = DECK_THEMES[Math.floor(Math.random() * DECK_THEMES.length)]!.id;
  }
  return resolved;
}
