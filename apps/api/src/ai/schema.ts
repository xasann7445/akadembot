import { z } from "zod";

/** Strict rejim qoʻllamaydigan kalit soʻzlar: tekshiruvni zod oʻzi bajaradi. */
const UNSUPPORTED = new Set([
  "$schema",
  "minLength",
  "maxLength",
  "minItems",
  "maxItems",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "default",
  "pattern",
  "format",
  "propertyNames",
]);

function strip(node: unknown, insideProperties = false): unknown {
  if (Array.isArray(node)) return node.map((n) => strip(n));
  if (node === null || typeof node !== "object") return node;
  return Object.fromEntries(
    Object.entries(node)
      // "properties" ichidagi kalitlar maydon nomlari, ularga tegilmaydi.
      .filter(([key]) => insideProperties || !UNSUPPORTED.has(key))
      .map(([key, value]) => [key, strip(value, !insideProperties && key === "properties")]),
  );
}

export const toJsonSchema = (schema: z.ZodType) =>
  strip(z.toJSONSchema(schema, { io: "output" })) as Record<string, unknown>;

/** Model javobidan JSON obyektni ajratib oladi (``` bilan oʻralgan boʻlsa ham). */
export function extractJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("Javobda JSON yoʻq");
  return JSON.parse(text.slice(start, end + 1));
}
