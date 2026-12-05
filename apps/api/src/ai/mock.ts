import { setTimeout as sleep } from "node:timers/promises";
import { noUsage, type AiProvider, type Usage } from "./types.js";

const tokens = (s: string) => Math.ceil(s.length / 4);
const usage = (input: string, output: string): Usage => ({ ...noUsage(), inputTokens: tokens(input), outputTokens: tokens(output) });

/** Kalitsiz ishlaydigan provayder: tayyor mazmun, sunʼiy kechikish va stream bilan. */
export function mockProvider(delayMs: number): AiProvider {
  const wait = (ms: number) => (ms > 0 ? sleep(ms) : Promise.resolve());
  return {
    id: "mock",
    model: "mock-1",
    async text(request) {
      const value = request.mock();
      const chunks = value.match(/\S+\s*/g) ?? [value];
      await wait(delayMs * 8);
      for (let i = 0; i < chunks.length; i += 4) {
        request.onDelta?.(chunks.slice(i, i + 4).join(""));
        await wait(delayMs);
      }
      return { value, usage: usage(request.system + request.prompt, value) };
    },
    async json(request) {
      await wait(delayMs * 20);
      // Mock ham sxemadan oʻtadi: generatorlar bir xil shartnomaga tayansin.
      const value = request.schema.parse(request.mock());
      return { value, usage: usage(request.system + request.prompt, JSON.stringify(value)) };
    },
  };
}
