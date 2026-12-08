import { afterAll, describe, expect, it, vi } from "vitest";
import { createBot, describeError } from "../src/telegram/bot.js";
import { db, testEnv } from "./helpers.js";

afterAll(() => db.$disconnect());

const TOKEN = "123456:ABC-def_ghi";
const env = testEnv({ TELEGRAM_BOT_TOKEN: TOKEN });

/** Node fetch tarmoq xatosi: "fetch failed", asl sabab cause da. */
const fetchFailed = (code = "ECONNRESET") => Object.assign(new TypeError("fetch failed"), { cause: Object.assign(new Error("other side closed"), { name: "SocketError", code }) });

/** getUpdates javoblari ketma-ketligi; tugagach polling toʻxtatiladi. */
function polling(script: (Error | object)[]) {
  const ctl: { stop?: () => void } = {};
  const pauses: number[] = [];
  const fetcher = (async (url: string | URL | Request) => {
    if (String(url).endsWith("/setChatMenuButton")) return Response.json({ ok: true });
    const next = script.shift();
    if (!next) {
      ctl.stop?.();
      return Response.json({ ok: true, result: [] });
    }
    if (next instanceof Error) throw next;
    return Response.json(next);
  }) as typeof fetch;
  const bot = createBot(db, env, fetcher)!;
  const handle = bot.startPolling({ pause: async (ms) => void pauses.push(ms) });
  ctl.stop = handle;
  return { done: handle.done, pauses };
}

describe("telegram polling", () => {
  it("bitta uzilish jimgina qayta urinadi; takrorlansa asl sabab bilan logga yoziladi, token koʻrinmaydi", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const logs = vi.spyOn(console, "log").mockImplementation(() => {});
    const once = polling([fetchFailed(), { ok: true, result: [] }]);
    await once.done;
    expect(errors).not.toHaveBeenCalled();
    expect(once.pauses).toEqual([1_000]);

    const many = polling([fetchFailed(), fetchFailed("UND_ERR_SOCKET"), fetchFailed("ETIMEDOUT"), { ok: true, result: [] }]);
    await many.done;
    const lines = errors.mock.calls.map((c) => c.join(" "));
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain("TypeError: fetch failed (sabab: SocketError UND_ERR_SOCKET other side closed) (ketma-ket 2)");
    expect(lines.join("")).not.toContain(TOKEN);
    expect(many.pauses[0]).toBe(1_000);
    expect(many.pauses[1]!).toBeGreaterThan(1_000);
    expect(logs.mock.calls.map((c) => c.join(" "))).toContain("telegram polling: tiklandi (3 ta xatodan keyin)");
    errors.mockRestore();
    logs.mockRestore();
  });

  it("429 da Telegram aytgan vaqt kutiladi", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const run = polling([{ ok: false, error_code: 429, description: "Too Many Requests: retry after 5", parameters: { retry_after: 5 } }, { ok: true, result: [] }]);
    await run.done;
    expect(run.pauses).toEqual([5_000]);
    errors.mockRestore();
  });

  it("xato matnidagi token yashiriladi", () => {
    const e = Object.assign(new TypeError(`request to https://api.telegram.org/bot${TOKEN}/getUpdates failed`), { cause: new Error(`bot${TOKEN} reset`) });
    expect(describeError(e)).not.toContain(TOKEN);
    expect(describeError(e)).toContain("bot***");
  });
});
