import { setTimeout as sleep } from "node:timers/promises";
import { extractJson, toJsonSchema } from "./schema.js";
import { AiError, addUsage, noUsage, type AiProvider, type Usage } from "./types.js";

const URL = "https://api.groq.com/openai/v1/chat/completions";
const MAX_RATE_RETRIES = 5;

interface GroqUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
}
const toUsage = (u?: GroqUsage): Usage => ({
  ...noUsage(),
  inputTokens: u?.prompt_tokens ?? 0,
  outputTokens: u?.completion_tokens ?? 0,
});

type Message = { role: "system" | "user" | "assistant"; content: string };

export function groqProvider(apiKey: string, model: string, fetcher: typeof fetch = fetch): AiProvider {
  /** Bepul tarifda daqiqalik limit tez toʻladi, shuning uchun 429 da kutib qayta urinamiz. */
  async function call(body: Record<string, unknown>): Promise<Response> {
    for (let attempt = 0; ; attempt++) {
      const res = await fetcher(URL, {
        method: "POST",
        headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
        body: JSON.stringify({
          model,
          ...(model.includes("gpt-oss") ? { reasoning_effort: "low" } : {}),
          ...body,
        }),
        signal: AbortSignal.timeout(180_000),
      });
      if (res.ok) return res;
      if ((res.status === 429 || res.status >= 500) && attempt < MAX_RATE_RETRIES) {
        const after = Number(res.headers.get("retry-after")) || 5 * (attempt + 1);
        await sleep(Math.min(after, 60) * 1000);
        continue;
      }
      throw new AiError(`Groq ${res.status}: ${(await res.text()).slice(0, 300)}`);
    }
  }

  return {
    id: "groq",
    model,

    async text({ system, prompt, maxTokens, onDelta }) {
      const res = await call({
        messages: [
          { role: "system", content: system },
          { role: "user", content: prompt },
        ],
        // Fikrlash tokenlari ham limitga kiradi.
        max_completion_tokens: maxTokens + 1000,
        stream: true,
        stream_options: { include_usage: true },
      });
      let value = "";
      let usage = noUsage();
      let finish = "";
      let buffer = "";
      const decoder = new TextDecoder();
      for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
        buffer += decoder.decode(chunk, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop()!;
        for (const line of lines) {
          if (!line.startsWith("data: ") || line.includes("[DONE]")) continue;
          const event = JSON.parse(line.slice(6));
          const delta: string | undefined = event.choices?.[0]?.delta?.content;
          if (delta) {
            value += delta;
            onDelta?.(delta);
          }
          finish = event.choices?.[0]?.finish_reason ?? finish;
          const u = event.usage ?? event.x_groq?.usage;
          if (u) usage = toUsage(u);
        }
      }
      if (!value.trim()) throw new AiError("Groq boʻsh javob qaytardi", usage);
      if (finish === "length") throw new AiError("Groq javobi limitda uzildi", usage, "max_tokens");
      return { value, usage };
    },

    async json({ system, prompt, maxTokens, schema, name }) {
      const messages: Message[] = [
        {
          role: "system",
          content: `${system}\n\nReply with one JSON object only, matching this JSON Schema named "${name}":\n${JSON.stringify(toJsonSchema(schema))}`,
        },
        { role: "user", content: prompt },
      ];
      let usage = noUsage();
      let problem = "";
      // Birinchi javob sxemadan oʻtmasa, xatoni koʻrsatib bir marta qayta soʻraymiz.
      for (let attempt = 0; attempt < 3; attempt++) {
        let res: Response;
        try {
          res = await call({ messages, max_completion_tokens: maxTokens + 1000, response_format: { type: "json_object" } });
        } catch (error) {
          // Groq oʻzi yaratgan JSON ni yaroqsiz deb rad etishi mumkin: bir marta qayta urinamiz.
          if (attempt < 2 && error instanceof AiError && error.message.includes("json_validate_failed")) {
            problem = "Groq rejected its own JSON output";
            continue;
          }
          throw error;
        }
        const data = (await res.json()) as { choices?: { message?: { content?: string } }[]; usage?: GroqUsage };
        usage = addUsage(usage, toUsage(data.usage));
        const content = data.choices?.[0]?.message?.content ?? "";
        try {
          return { value: schema.parse(extractJson(content)), usage };
        } catch (error) {
          problem = (error as Error).message.slice(0, 800);
          messages.push(
            { role: "assistant", content },
            { role: "user", content: `That JSON is invalid: ${problem}\nSend the corrected JSON object only.` },
          );
        }
      }
      throw new AiError(`Groq JSON sxemadan oʻtmadi: ${problem}`, usage);
    },
  };
}
