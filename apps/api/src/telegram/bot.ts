import type { Job } from "@prisma/client";
import type { Db } from "../db.js";
import type { Env } from "../env.js";
import { createStorage } from "../files/storage.js";

export type SendResult = "sent" | "not_started" | "failed";

interface Update {
  update_id: number;
  message?: { text?: string; chat: { id: number; type: string }; from?: { id: number } };
}

/** Token boʻlmasa null: sayt botsiz ham toʻliq ishlaydi. */
export function createBot(db: Db, env: Env, fetcher: typeof fetch = fetch) {
  const token = env.TELEGRAM_BOT_TOKEN;
  if (!token) return null;
  const storage = createStorage(env.FILES_DIR);

  async function call(method: string, body: FormData | object, timeoutMs = 60_000) {
    const form = body instanceof FormData;
    const res = await fetcher(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: form ? undefined : { "content-type": "application/json" },
      body: form ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = (await res.json().catch(() => ({ ok: false }))) as { ok: boolean; result?: unknown; error_code?: number; description?: string };
    return { ...data, status: res.status };
  }

  async function sendDocument(chatId: string, name: string, data: Buffer): Promise<SendResult> {
    const form = new FormData();
    form.append("chat_id", chatId);
    form.append("document", new Blob([new Uint8Array(data)]), name);
    try {
      const res = await call("sendDocument", form);
      if (res.ok) return "sent";
      // 403: foydalanuvchi /start bosmagan yoki botni bloklagan; 400 "chat not found" ham shu.
      if (res.status === 403 || /chat not found/i.test(res.description ?? "")) return "not_started";
      console.error("telegram sendDocument:", res.description);
      return "failed";
    } catch (error) {
      // Xato matnida token boʻlgan URL boʻlishi mumkin, faqat turini yozamiz.
      console.error("telegram sendDocument:", (error as Error).name);
      return "failed";
    }
  }

  /** Ish fayllarini egasining Telegramiga yuboradi. */
  async function sendJob(job: Pick<Job, "id" | "userId">): Promise<SendResult | "not_linked"> {
    const account = await db.authAccount.findFirst({ where: { userId: job.userId, provider: "TELEGRAM" } });
    if (!account) return "not_linked";
    const files = await db.generatedFile.findMany({ where: { jobId: job.id, userId: job.userId } });
    let result: SendResult = "failed";
    for (const file of files) {
      result = await sendDocument(account.providerUserId, file.name, await storage.read(file.storagePath));
      if (result !== "sent") return result;
    }
    return result;
  }

  /** /start [ref_ID]: referalni eslab qoladi va salomlashadi. */
  async function handleUpdate(update: Update) {
    const message = update.message;
    if (!message?.text?.startsWith("/start") || message.chat.type !== "private" || !message.from) return;
    const telegramId = String(message.from.id);
    const ref = message.text.match(/^\/start\s+ref_([a-z0-9]{10,40})$/i)?.[1];
    const referrer = ref ? await db.user.findUnique({ where: { id: ref }, select: { id: true } }) : null;
    // Birinchi kelgan taklif saqlanadi, keyingisi uni almashtirmaydi.
    const known = await db.botUser.findUnique({ where: { telegramId } });
    if (!known) await db.botUser.create({ data: { telegramId, referrerId: referrer?.id } });

    const url = referrer ? `${env.WEB_URL}/login?ref=${referrer.id}` : env.WEB_URL;
    const sent = await call("sendMessage", {
      chat_id: message.chat.id,
      text: `Assalomu alaykum! Men AkademBot yordamchisiman. Tayyor fayllaringizni shu yerga yuboraman.\n\nSayt: ${url}`,
    });
    // Foydalanuvchi ID si logga yozilmaydi.
    console.log(sent.ok ? "telegram: /start ga javob yuborildi" : `telegram: /start javobi ketmadi (${sent.status})`);
  }

  /** Long polling. Webhook shart emas, bitta server nusxasi uchun yetarli. */
  function startPolling() {
    let offset = 0;
    let stopped = false;
    console.log("telegram: bot xabarlarni tinglayapti");
    void (async () => {
      while (!stopped) {
        try {
          const res = await call("getUpdates", { offset, timeout: 30, allowed_updates: ["message"] }, 40_000);
          if (!res.ok) {
            console.error("telegram getUpdates:", res.description);
            await new Promise((r) => setTimeout(r, 15_000));
            continue;
          }
          for (const update of res.result as Update[]) {
            offset = update.update_id + 1;
            await handleUpdate(update).catch((error: Error) => console.error("telegram update:", error.name));
          }
        } catch (error) {
          console.error("telegram polling:", (error as Error).name);
          await new Promise((r) => setTimeout(r, 5_000));
        }
      }
    })();
    return () => {
      stopped = true;
    };
  }

  return { sendDocument, sendJob, handleUpdate, startPolling };
}

export type Bot = NonNullable<ReturnType<typeof createBot>>;
