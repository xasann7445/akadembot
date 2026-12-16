import { Api, TelegramClient } from "telegram";
import { NewMessage } from "telegram/events/index.js";
import { StringSession } from "telegram/sessions/index.js";
import type { TgFactory, TgMessage, TgSession } from "./card-reader.js";
import { TgError } from "./card-reader.js";

/** GramJS xatolarini bizning kodlarga aylantiradi (xabar matni/parol hech qachon xatoga qoʻshilmaydi). */
function mapError(error: unknown): TgError {
  if (error instanceof TgError) return error;
  const m = String((error as { errorMessage?: string })?.errorMessage ?? "");
  if (/^FLOOD/.test(m)) return new TgError("flood");
  if (m === "PHONE_CODE_INVALID" || m === "PHONE_CODE_EMPTY") return new TgError("invalid_code");
  if (m === "PHONE_CODE_EXPIRED") return new TgError("code_expired");
  if (m === "PASSWORD_HASH_INVALID") return new TgError("password_invalid");
  if (m === "PHONE_NUMBER_INVALID" || m === "PHONE_NUMBER_BANNED") return new TgError("phone_invalid");
  if (["AUTH_KEY_UNREGISTERED", "SESSION_REVOKED", "SESSION_EXPIRED", "USER_DEACTIVATED", "USER_DEACTIVATED_BAN", "AUTH_KEY_DUPLICATED"].includes(m)) return new TgError("auth_revoked");
  return new TgError("telegram_error");
}

/** Haqiqiy GramJS ulanishi. Faqat oʻqiydi: xabar yubormaydi va oʻchirmaydi. */
export const gramFactory =
  (apiId: number, apiHash: string): TgFactory =>
  (sessionString) => {
    const client = new TelegramClient(new StringSession(sessionString ?? ""), apiId, apiHash, { connectionRetries: 5, autoReconnect: true, requestRetries: 3 });
    client.setLogLevel("none" as never);
    let botId = "";
    const wrap = async <T>(fn: () => Promise<T>) => {
      try {
        return await fn();
      } catch (error) {
        throw mapError(error);
      }
    };
    const toMessage = (m: { id: number; message?: string; date: number; out?: boolean }): TgMessage | null => (m.out ? null : { chatId: botId, messageId: m.id, text: m.message ?? "", date: m.date * 1000 });

    const session: TgSession = {
      // GramJS ulana olmasa xato otmaydi, false qaytaradi.
      connect: () =>
        wrap(async () => {
          if (!(await client.connect())) throw new TgError("telegram_error");
        }),
      sendCode: (phone) => wrap(async () => ({ phoneCodeHash: (await client.sendCode({ apiId, apiHash }, phone)).phoneCodeHash })),
      signIn: (phone, phoneCodeHash, code) =>
        wrap(async () => {
          try {
            await client.invoke(new Api.auth.SignIn({ phoneNumber: phone, phoneCodeHash, phoneCode: code }));
            return "ok" as const;
          } catch (error) {
            if ((error as { errorMessage?: string }).errorMessage === "SESSION_PASSWORD_NEEDED") return "password" as const;
            throw error;
          }
        }),
      signInPassword: (password) =>
        wrap(async () => {
          await client.signInWithPassword(
            { apiId, apiHash },
            {
              password: async () => password,
              onError: async (e) => {
                throw e;
              },
            },
          );
        }),
      save: () => client.session.save() as unknown as string,
      // client.checkAuthorization() emas: u tarmoq xatosida ham false qaytaradi va uzilish "sessiya bekor" boʻlib koʻrinardi.
      isAuthorized: () =>
        wrap(async () => {
          await client.invoke(new Api.updates.GetState());
          return true;
        }),
      isConnected: () => Boolean(client.connected),
      listen: (username, onMessage) =>
        wrap(async () => {
          const entity = await client.getEntity(username);
          botId = String((entity as { id: { toString(): string } }).id);
          client.addEventHandler(
            (event) => {
              const m = event.message;
              // Faqat shu bot chatidan kelgan KIRUVCHI xabar.
              if (m.out || String(m.senderId) !== botId) return;
              const msg = toMessage(m);
              if (msg) void onMessage(msg);
            },
            new NewMessage({ incoming: true }),
          );
        }),
      recent: (username, limit) =>
        wrap(async () => {
          const list = await client.getMessages(username, { limit });
          return list.map((m) => toMessage(m)).filter((m): m is TgMessage => m !== null);
        }),
      logOut: () => wrap(async () => void (await client.invoke(new Api.auth.LogOut()))),
      disconnect: async () => {
        // destroy: disconnect() update loopni toʻxtatmaydi, qayta urinishlarda ular yigʻilib qolardi.
        await client.destroy().catch(() => {});
      },
    };
    return session;
  };
