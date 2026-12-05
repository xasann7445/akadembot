import type { Locale } from "@akadembot/shared";
import { en } from "./en";
import { ru } from "./ru";
import { uz, type Dictionary } from "./uz";

export const dictionaries: Record<Locale, Dictionary> = { uz, ru, en };
export type { Dictionary };

export function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");
}
