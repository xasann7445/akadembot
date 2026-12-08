import { RANDOM_TEMPLATE, type Answers, type FileRef, type WizardConfig } from "@akadembot/shared";
import type { Db } from "../db.js";
import { HttpError } from "../lib/errors.js";
import { pickTemplate } from "../templates/themes.js";

/** Ish yaratishdan oldin serverda aniqlanadigan qiymatlar. */
export async function resolveAnswers(db: Db, userId: string, wizard: WizardConfig, answers: Answers): Promise<Answers> {
  const resolved = { ...answers };
  if (wizard.service === "presentation") {
    // Faqat tayyor va admin panelda yoqilgan shablonlar.
    const picked = resolved.template;
    const random = !picked || picked === RANDOM_TEMPLATE;
    const template = await pickTemplate(db, random ? undefined : String(picked));
    // Yoqilgan shablon umuman yoʻq: ish yaratilmaydi (wizardda tushunarli xabar). Tanlangani yoʻqolgan boʻlsa — xato.
    if (!template) throw new HttpError(400, random ? "no_templates" : "invalid_input");
    resolved.template = template.slug;
    resolved.templateName = template.name;
  }
  // Fayl javoblari faqat shu foydalanuvchining yuklamalariga ishora qila oladi.
  for (const step of wizard.steps.filter((s) => s.type === "file")) {
    const refs = (resolved[step.id] as FileRef[] | undefined) ?? [];
    if (!refs.length) continue;
    const ids = [...new Set(refs.map((r) => r.id))];
    const uploads = await db.upload.findMany({ where: { id: { in: ids }, userId, kind: "SOURCE" } });
    if (uploads.length !== ids.length) throw new HttpError(400, "invalid_input");
    // Matni oʻqib boʻlmaydigan (skaner) yoki hajmi katta fayl bu xizmatga yaramaydi.
    if (step.rejectWarnings && uploads.some((u) => u.warning)) throw new HttpError(400, "source_unreadable");
    if (step.maxSizeMb && uploads.some((u) => u.size > step.maxSizeMb! * 1024 * 1024)) throw new HttpError(400, "file_too_large");
    resolved[step.id] = uploads.map((u) => ({ id: u.id, name: u.name, size: u.size, warning: u.warning }));
  }
  return resolved;
}

/** Ish nomi: mavzu; konspektda mavzu boʻlmasa fayl nomi yoki matn boshi. */
export function jobTitle(answers: Answers): string {
  if (answers.topic) return String(answers.topic);
  const file = (answers.file as FileRef[] | undefined)?.[0];
  if (file) return file.name.replace(/\.[^.]+$/, "");
  return String(answers.text ?? "").trim().replace(/\s+/g, " ").slice(0, 60) || "Konspekt";
}
