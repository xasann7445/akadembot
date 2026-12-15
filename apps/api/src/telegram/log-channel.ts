import type { Job } from "@prisma/client";
import { SERVICE_NAMES, formatSom } from "@akadembot/shared";
import type { Db } from "../db.js";
import { HttpError } from "../lib/errors.js";
import { parseChannelRef } from "../subscription/index.js";
import type { Storage } from "../files/storage.js";
import type { Call } from "./topups.js";

const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const KEY = "main";

const when = (date: Date) =>
  new Intl.DateTimeFormat("uz-UZ", { timeZone: "Asia/Tashkent", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(date);

/** Admin kanali: tayyor boʻlgan ishlar (kim, nima, necha pulga, qachon) shu kanalga tashlanadi. */
export function createLogChannel(
  db: Db,
  call: Call,
  storage: Storage,
  sendDocument: (chatId: string, name: string, data: Buffer, extra?: { caption?: string }) => Promise<string>,
) {
  const get = () => db.logChannel.findUnique({ where: { id: KEY } });

  /** Kanalni tekshiradi (bot admin boʻlishi shart), sinov xabarini yuboradi va saqlaydi. */
  async function connect(ref: string) {
    const chatRef = parseChannelRef(ref);
    if (!chatRef) throw new HttpError(400, "channel_ref_invalid");
    const chat = await call("getChat", { chat_id: chatRef }, 15_000).catch(() => null);
    const info = chat?.result as { id?: number; title?: string; type?: string } | undefined;
    if (!chat?.ok || !info?.id) throw new HttpError(404, "channel_not_found");
    if (info.type !== "channel" && info.type !== "supergroup" && info.type !== "group") throw new HttpError(400, "channel_ref_invalid");
    const test = await call("sendMessage", { chat_id: info.id, text: "✅ AkademBot ulandi: tayyor ishlar haqidagi xabarlar shu yerga keladi." }, 15_000).catch(() => null);
    // Bot kanalga yozolmasa (admin emas yoki "xabar yuborish" huquqi yoʻq) saqlanmaydi.
    if (!test?.ok) throw new HttpError(422, "bot_cannot_post");
    const title = info.title ?? String(info.id);
    return db.logChannel.upsert({
      where: { id: KEY },
      create: { id: KEY, chatId: String(info.id), title },
      update: { chatId: String(info.id), title, enabled: true },
    });
  }

  /** Ish muvaffaqiyatli tugaganda chaqiriladi. Xatosi ishga taʼsir qilmaydi. */
  async function logJob(job: Job) {
    const channel = await get();
    if (!channel?.enabled) return;
    const user = await db.user.findUnique({ where: { id: job.userId }, include: { accounts: true } });
    const tg = user?.accounts.find((a) => a.provider === "TELEGRAM");
    const names: Record<string, { uz: string }> = SERVICE_NAMES;
    const service = names[job.service]?.uz ?? job.service;
    const lines = [
      `<b>${esc(service)}</b> tayyor`,
      `Mavzu: ${esc(job.title)}`,
      `Kim: ${esc(user?.name ?? "—")}${tg?.username ? ` (@${esc(tg.username)})` : ""}`,
      `Narxi: ${job.free ? "bepul (birinchi ish)" : `${formatSom(job.price)} soʻm`}`,
      `Vaqt: ${when(job.finishedAt ?? new Date())}`,
    ];
    const hasFiles = (await db.generatedFile.count({ where: { jobId: job.id } })) > 0;
    // Taqdimotda fayl shablon tanlangach yasaladi: u keyin logFiles bilan keladi.
    if (!hasFiles) lines.push("Fayl: foydalanuvchi shablonni tasdiqlagach yuboriladi");
    await call("sendMessage", { chat_id: channel.chatId, text: lines.join("\n"), parse_mode: "HTML", disable_web_page_preview: true });
    await logFiles(job);
  }

  /** Ishning tayyor fayllarini (.docx, .pptx, PDF) kanalga tashlaydi. Xatosi ishga taʼsir qilmaydi. */
  async function logFiles(job: Pick<Job, "id" | "title">) {
    const channel = await get();
    if (!channel?.enabled) return;
    const files = await db.generatedFile.findMany({ where: { jobId: job.id }, orderBy: { createdAt: "asc" } });
    for (const file of files) {
      const result = await sendDocument(channel.chatId, file.name, await storage.read(file.storagePath), { caption: job.title.slice(0, 200) });
      if (result !== "sent") console.error("log kanali: fayl yuborilmadi");
    }
  }

  return { get, connect, logJob, logFiles };
}
