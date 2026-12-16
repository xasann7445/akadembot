import { beforeEach, describe, expect, it, vi } from "vitest";

const client = vi.hoisted(() => ({ connect: vi.fn(), invoke: vi.fn(), destroy: vi.fn(), setLogLevel: vi.fn() }));
vi.mock("telegram", () => ({
  Api: { updates: { GetState: class {} }, auth: {} },
  TelegramClient: function () {
    return client;
  },
}));
vi.mock("telegram/events/index.js", () => ({ NewMessage: class {} }));
vi.mock("telegram/sessions/index.js", () => ({ StringSession: class {} }));

const { gramFactory } = await import("../src/telegram/gram.js");
const session = () => gramFactory(1, "hash")("saqlangan");
const rpc = (errorMessage: string) => Object.assign(new Error(errorMessage), { errorMessage });

describe("GramJS xatolarini ajratish", () => {
  beforeEach(() => {
    client.connect.mockReset();
    client.invoke.mockReset();
    client.destroy.mockReset().mockResolvedValue(undefined);
  });

  it("connect() false qaytarsa: tarmoq xatosi", async () => {
    client.connect.mockResolvedValue(false);
    await expect(session().connect()).rejects.toMatchObject({ code: "telegram_error" });
  });

  it.each([new Error("ECONNRESET"), new Error("TIMEOUT"), rpc("AUTH_RESTART")])("tarmoq xatosi sessiya bekor deb hisoblanmaydi: %s", async (error) => {
    client.invoke.mockRejectedValue(error);
    await expect(session().isAuthorized()).rejects.toMatchObject({ code: "telegram_error" });
  });

  it.each(["AUTH_KEY_UNREGISTERED", "SESSION_REVOKED"])("%s: sessiya bekor", async (code) => {
    client.invoke.mockRejectedValue(rpc(code));
    await expect(session().isAuthorized()).rejects.toMatchObject({ code: "auth_revoked" });
  });

  it("disconnect() clientni butunlay yopadi", async () => {
    await session().disconnect();
    expect(client.destroy).toHaveBeenCalledOnce();
  });
});
