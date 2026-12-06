import type { Generator } from "../types.js";
import { essayGenerator } from "./essay.js";
import { presentationGenerator } from "./presentation.js";
import { referatGenerator } from "./referat.js";
import { summaryGenerator } from "./summary.js";

export const GENERATORS: Partial<Record<string, Generator>> = {
  essay: essayGenerator,
  presentation: presentationGenerator,
  referat: referatGenerator,
  independent: referatGenerator,
  summary: summaryGenerator,
};
