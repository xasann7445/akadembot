import { z } from "zod";
import { systemPrompt } from "./prompts.js";
import { toScript } from "./script.js";
import type { TrackedAi } from "./index.js";

const schema = z.object({ suggestion: z.string().min(3).max(200) });

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function mockSuggestion(topic: string, language: string): string {
  const clean = capitalize(topic.trim().replace(/[.!?\s]+$/, ""));
  if (language === "ru") return `${clean}: причины, последствия и пути решения`;
  if (language === "en") return `${clean}: causes, consequences and solutions`;
  return toScript(`${clean}: sabablari, oqibatlari va yechim yoʻllari`, language);
}

export function suggestTopic(ai: TrackedAi, input: { topic: string; language: string; subject?: string; service: string }) {
  return ai.json("topic.suggest", {
    system: systemPrompt("You help students phrase precise topics for their academic work.", input.language),
    prompt: [
      `Work type: ${input.service}.`,
      input.subject ? `School subject: ${input.subject}.` : "",
      `Student's rough topic: "${input.topic}"`,
      "Suggest one clearer, more specific topic title with the same meaning. At most 12 words, no quotes, no final period.",
    ]
      .filter(Boolean)
      .join("\n"),
    maxTokens: 300,
    name: "suggest_topic",
    schema,
    mock: () => ({ suggestion: mockSuggestion(input.topic, input.language).slice(0, 200) }),
  });
}
