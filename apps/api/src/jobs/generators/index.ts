import type { Generator } from "../types.js";
import { essayGenerator } from "./essay.js";

export const GENERATORS: Partial<Record<string, Generator>> = {
  essay: essayGenerator,
};
