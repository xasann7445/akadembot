import type { Generator } from "../types.js";
import { essayGenerator } from "./essay.js";
import { presentationGenerator } from "./presentation.js";

export const GENERATORS: Partial<Record<string, Generator>> = {
  essay: essayGenerator,
  presentation: presentationGenerator,
};
