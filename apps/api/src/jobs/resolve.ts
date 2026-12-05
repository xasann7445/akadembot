import { DECK_THEMES, RANDOM_TEMPLATE, type Answers, type FileRef, type WizardConfig } from "@akadembot/shared";
import type { Db } from "../db.js";
import { HttpError } from "../lib/errors.js";

/** Ish yaratishdan oldin serverda aniqlanadigan qiymatlar. */
export async function resolveAnswers(db: Db, userId: string, wizard: WizardConfig, answers: Answers): Promise<Answers> {
  const resolved = { ...answers };
  if (wizard.service === "presentation" && resolved.template === RANDOM_TEMPLATE) {
    resolved.template = DECK_THEMES[Math.floor(Math.random() * DECK_THEMES.length)]!.id;
  }
  // Fayl javoblari faqat shu foydalanuvchining yuklamalariga ishora qila oladi.
  for (const step of wizard.steps.filter((s) => s.type === "file")) {
    const refs = (resolved[step.id] as FileRef[] | undefined) ?? [];
    if (!refs.length) continue;
    const ids = [...new Set(refs.map((r) => r.id))];
    const uploads = await db.upload.findMany({ where: { id: { in: ids }, userId, kind: "SOURCE" } });
    if (uploads.length !== ids.length) throw new HttpError(400, "invalid_input");
    resolved[step.id] = uploads.map((u) => ({ id: u.id, name: u.name, size: u.size, warning: u.warning }));
  }
  return resolved;
}
