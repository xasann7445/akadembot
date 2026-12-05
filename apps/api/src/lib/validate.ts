import type { z } from "zod";
import { HttpError } from "./errors.js";

export function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new HttpError(400, "invalid_input");
  return result.data;
}
