import type { Announcement } from "@prisma/client";
import { compose } from "./markup.js";

export type SendOutcome =
  | { kind: "sent"; messageId: number; fileId?: string }
  | { kind: "blocked"; error: string }
  | { kind: "retry"; afterMs: number }
  | { kind: "error"; error: string; permanent: boolean };

export type RemoveOutcome =
  | { kind: "deleted" }
  | { kind: "gone" }
  | { kind: "undeletable" }
  | { kind: "retry"; afterMs: number }
  | { kind: "error"; error: string };

/** Telegram bilan aloqa (testlarda soxtasi beriladi). */
export interface Transport {
  /** image: yuklangan rasm baytlari (Telegram file_id hali yoʻq boʻlsa shu yuklanadi) */
  send(chatId: string, announcement: Announcement, image?: Buffer | null): Promise<SendOutcome>;
  remove(chatId: string, messageId: number): Promise<RemoveOutcome>;
}

type CallResult = { ok: boolean; status: number; result?: unknown; description?: string; parameters?: { retry_after?: number } };
export type TgCall = (method: string, body: object, timeoutMs?: number) => Promise<CallResult>;

const retryAfter = (res: CallResult) => Math.max(1, res.parameters?.retry_after ?? 1) * 1000;

export function buttonMarkup(a: Pick<Announcement, "buttonText" | "buttonUrl" | "buttonKind">) {
  if (!a.buttonText || !a.buttonUrl) return undefined;
  const button = a.buttonKind === "webapp" ? { text: a.buttonText, web_app: { url: a.buttonUrl } } : { text: a.buttonText, url: a.buttonUrl };
  return { inline_keyboard: [[button]] };
}

export function telegramTransport(call: TgCall): Transport {
  return {
    async send(chatId, a, image) {
      const { html } = compose(a.title, a.body);
      const reply_markup = buttonMarkup(a);
      try {
        let res;
        if (a.photoFileId || a.imageUrl || image) {
          if (!a.photoFileId && image) {
            // Yuklangan rasm: baytlar bilan (birinchi yuborishdan keyin Telegram file_id beradi).
            const form = new FormData();
            form.append("chat_id", chatId);
            form.append("caption", html);
            form.append("parse_mode", "HTML");
            if (reply_markup) form.append("reply_markup", JSON.stringify(reply_markup));
            form.append("photo", new Blob([new Uint8Array(image)]), "rasm");
            res = await call("sendPhoto", form);
          } else {
            res = await call("sendPhoto", { chat_id: chatId, photo: a.photoFileId ?? a.imageUrl, caption: html, parse_mode: "HTML", ...(reply_markup ? { reply_markup } : {}) });
          }
        } else {
          res = await call("sendMessage", { chat_id: chatId, text: html, parse_mode: "HTML", disable_web_page_preview: true, ...(reply_markup ? { reply_markup } : {}) });
        }
        if (res.ok) {
          const message = res.result as { message_id?: number; photo?: { file_id: string }[] } | undefined;
          if (typeof message?.message_id !== "number") return { kind: "error", error: "no_message_id", permanent: false };
          return { kind: "sent", messageId: message.message_id, fileId: message.photo?.at(-1)?.file_id };
        }
        const text = res.description ?? `HTTP ${res.status}`;
        if (res.status === 429) return { kind: "retry", afterMs: retryAfter(res) };
        if (res.status === 403 || /chat not found|user is deactivated|bot was blocked/i.test(text)) return { kind: "blocked", error: text };
        // Boshqa 4xx: xabarning oʻzida xato (rasm, tugma, belgilash): qayta urinish foyda bermaydi.
        return { kind: "error", error: text, permanent: res.status >= 400 && res.status < 500 };
      } catch (error) {
        return { kind: "error", error: (error as Error).name, permanent: false };
      }
    },

    async remove(chatId, messageId) {
      try {
        const res = await call("deleteMessage", { chat_id: chatId, message_id: messageId });
        if (res.ok) return { kind: "deleted" };
        const text = res.description ?? "";
        if (res.status === 429) return { kind: "retry", afterMs: retryAfter(res) };
        if (/message to delete not found|message identifier is not specified/i.test(text)) return { kind: "gone" };
        if (/can't be deleted|cannot be deleted/i.test(text)) return { kind: "undeletable" };
        if (res.status === 403 || /chat not found/i.test(text)) return { kind: "gone" };
        return { kind: "error", error: text || `HTTP ${res.status}` };
      } catch (error) {
        return { kind: "error", error: (error as Error).name };
      }
    },
  };
}
