import Anthropic from "@anthropic-ai/sdk";
import { toJsonSchema } from "./schema.js";
import { AiError, addUsage, noUsage, type AiProvider, type Usage } from "./types.js";

/** Fikrlash oʻchirilgan (arzon va tez); kichik zaxira — oʻzbekcha matn koʻp token oladi. */
const THINKING_HEADROOM = 500;

/** System prompt (asosiy + admin koʻrsatmasi) keshlanadi: uzun koʻrsatmalar takror chaqiruvlarda 10 baravar arzon. */
const cachedSystem = (system: string): Anthropic.TextBlockParam[] => [{ type: "text", text: system, cache_control: { type: "ephemeral" } }];

const toUsage = (u: Anthropic.Usage): Usage => ({
  inputTokens: u.input_tokens,
  outputTokens: u.output_tokens,
  cacheReadTokens: u.cache_read_input_tokens ?? 0,
  cacheWriteTokens: u.cache_creation_input_tokens ?? 0,
});

function checkStop(message: Anthropic.Message, usage: Usage) {
  if (message.stop_reason === "refusal") throw new AiError("Model bu soʻrovni bajarishdan bosh tortdi", usage, "refusal");
  if (message.stop_reason === "max_tokens") throw new AiError("Javob token limitida uzildi", usage, "max_tokens");
}

export function anthropicProvider(apiKey: string, model: string, client = new Anthropic({ apiKey })): AiProvider {
  return {
    id: "anthropic",
    model,
    withModel: (next) => anthropicProvider(apiKey, next, client),

    async text({ system, prompt, maxTokens, onDelta }) {
      const stream = client.messages.stream({
        model,
        max_tokens: maxTokens + THINKING_HEADROOM,
        thinking: { type: "disabled" },
        output_config: { effort: "low" },
        system: cachedSystem(system),
        messages: [{ role: "user", content: prompt }],
      });
      if (onDelta) stream.on("text", (delta) => onDelta(delta));
      const message = await stream.finalMessage();
      const usage = toUsage(message.usage);
      checkStop(message, usage);
      const value = message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
      if (!value.trim()) throw new AiError("Boʻsh javob", usage);
      return { value, usage };
    },

    async json({ system, prompt, maxTokens, name, schema, strict = true }) {
      let usage = noUsage();
      let problem = "";
      for (let attempt = 0; attempt < 2; attempt++) {
        // Majburiy tool chaqiruvi: javob doim sxemaga mos argumentlar boʻladi.
        const message = await client.messages
          .stream({
            model,
            max_tokens: maxTokens + THINKING_HEADROOM,
            thinking: { type: "disabled" },
            system: cachedSystem(system),
            messages: [{ role: "user", content: problem ? `${prompt}\n\nPrevious attempt was invalid: ${problem}` : prompt }],
            tools: [
              {
                name,
                description: "Return the result in this exact structure",
                strict,
                input_schema: toJsonSchema(schema) as Anthropic.Tool.InputSchema,
              },
            ],
            tool_choice: { type: "tool", name },
          })
          .finalMessage();
        usage = addUsage(usage, toUsage(message.usage));
        checkStop(message, usage);
        const block = message.content.find((b) => b.type === "tool_use");
        const parsed = schema.safeParse(block?.type === "tool_use" ? block.input : undefined);
        if (parsed.success) return { value: parsed.data, usage };
        problem = parsed.error.message.slice(0, 800);
      }
      throw new AiError(`Anthropic JSON sxemadan oʻtmadi: ${problem}`, usage);
    },
  };
}
