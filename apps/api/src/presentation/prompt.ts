import { SLIDE_FIELDS, type FieldSpec, type PlaceholderLimit, type SlideType, type TypePlaceholders } from "@akadembot/shared";

function rule(spec: FieldSpec, limit: PlaceholderLimit): string {
  const optional = spec.required ? "" : " (optional)";
  switch (spec.kind) {
    case "line":
      return `${spec.name} ≤ ${limit.maxChars} characters${optional}`;
    case "list":
      return `${spec.name}: ${limit.minItems}-${limit.maxItems} items, each ≤ ${limit.maxChars} characters`;
    case "row":
      return `${spec.name}: ${limit.minItems}-${limit.maxItems} column names, each ≤ ${limit.maxChars} characters`;
    case "cells":
      return `${spec.name}: ${limit.minItems}-${limit.maxItems} rows; every row has exactly one cell per heading; each cell ≤ ${limit.maxChars} characters`;
  }
}

/** Bitta tur uchun qisqa qoida: "content: title ≤ 60 characters; bullets: 3-5 items, each ≤ 190 characters". */
export function typeRule(type: SlideType, placeholders: TypePlaceholders): string {
  const parts = SLIDE_FIELDS[type].flatMap((spec) => {
    const limit = placeholders[spec.name];
    return limit ? [rule(spec, limit)] : [];
  });
  return `${type}: ${parts.join("; ")}`;
}

/** AI ga: ruxsat etilgan turlar va har bir maydonning qatʼiy limitlari. */
export function limitsPrompt(body: SlideType[], includeConclusion: boolean, placeholders: Record<SlideType, TypePlaceholders>): string {
  const types = [...body, ...(includeConclusion ? (["conclusion"] as const) : [])];
  return [
    `Allowed slide types (use ONLY these values in "type"): ${types.join(", ")}.`,
    "Hard limits per type (characters include spaces). They are strict: text over a limit does not fit the slide, and they override the text amount below:",
    ...types.map((t) => `- ${typeRule(t, placeholders[t])}`),
    'Fill only the fields that belong to the chosen type; leave every other field empty ("" or []). Never write placeholders such as {{title}}.',
  ].join("\n");
}
