import type { Announcement, DeliveryStatus } from "@prisma/client";
import type { Db } from "../db.js";
import type { Storage } from "../files/storage.js";
import { HttpError } from "../lib/errors.js";
import { toPlain } from "./markup.js";
import type { Transport } from "./transport.js";

/** Telegram botga bir lahzada ~30 xabar ruxsat beradi: xavfsiz chegara. */
export const DEFAULT_RATE = 20;
/** Telegram botga xabarlarni yuborilganidan keyin shuncha vaqt ichida oʻchirishga ruxsat beradi. */
export const DELETE_WINDOW_MS = 48 * 3600_000;
const MAX_ATTEMPTS = 3;

export interface Clock {
  now(): number;
  sleep(ms: number): Promise<void>;
}
const realClock: Clock = { now: () => Date.now(), sleep: (ms) => new Promise((r) => setTimeout(r, ms)) };

export interface AnnouncementProgress {
  total: number;
  /** Telegramga yetib borgan */
  sent: number;
  failed: number;
  /** Botni bloklagan yoki botga hech yozmagan */
  blocked: number;
  pending: number;
  deleted: number;
  /** Foydalanuvchi oʻzi oʻchirgan yoki xabar topilmagan */
  gone: number;
  /** Telegram oʻchirishga ruxsat bermadi (48 soatdan eski) */
  undeletable: number;
  etaSeconds: number | null;
}

export function createAnnouncements(
  db: Db,
  transport: Transport | null,
  { ratePerSec = DEFAULT_RATE, clock = realClock, autoRun = true, storage = null }: { ratePerSec?: number; clock?: Clock; autoRun?: boolean; storage?: Storage | null } = {},
) {
  let running: Promise<void> | null = null;
  let again = false;

  /** Yuboriladigan auditoriya: Telegram hisobi bor, bloklanmagan (ban) va bot xabar yubora oladigan foydalanuvchilar. */
  const audienceWhere = { blockedAt: null, accounts: { some: { provider: "TELEGRAM" as const, botBlockedAt: null } } };
  const audienceCount = () => (transport ? db.user.count({ where: audienceWhere }) : Promise.resolve(0));

  /** Yuklangan rasm baytlari (Telegram file_id olinmaguncha kerak). Fayl yoʻqolgan boʻlsa null: imageUrl yoki matn ishlaydi. */
  async function loadImage(a: Announcement): Promise<Buffer | null> {
    if (!a.imageFile || a.photoFileId || !storage) return null;
    return storage.read(a.imageFile).catch(() => null);
  }

  /** Bitta chatga yuborish (sinov uchun): rasm yuklab, file_id ni saqlaydi. */
  async function sendOne(chatId: string, a: Announcement) {
    const out = await transport!.send(chatId, a, await loadImage(a));
    if (out.kind === "sent" && out.fileId && !a.photoFileId) await db.announcement.update({ where: { id: a.id }, data: { photoFileId: out.fileId } });
    return out;
  }

  async function progress(id: string): Promise<AnnouncementProgress> {
    const rows = await db.announcementDelivery.groupBy({ by: ["status"], where: { announcementId: id }, _count: true });
    const n = (...s: DeliveryStatus[]) => rows.filter((r) => s.includes(r.status)).reduce((sum, r) => sum + r._count, 0);
    const pending = n("PENDING");
    return {
      total: rows.reduce((sum, r) => sum + r._count, 0),
      sent: n("SENT", "DELETED", "GONE", "UNDELETABLE"),
      failed: n("FAILED"),
      blocked: n("BLOCKED"),
      pending,
      deleted: n("DELETED"),
      gone: n("GONE"),
      undeletable: n("UNDELETABLE"),
      etaSeconds: pending ? Math.ceil(pending / ratePerSec) : null,
    };
  }

  async function startSend(id: string, adminId: string): Promise<{ started: boolean; recipients: number }> {
    const found = await db.announcement.findUnique({ where: { id } });
    if (!found) throw new HttpError(404, "not_found");
    // Takroriy bosish zarar qilmaydi: allaqachon boshlangan eʼlon qayta boshlanmaydi.
    if (found.status !== "DRAFT") return { started: false, recipients: 0 };
    const recipients = await db.$transaction(async (tx) => {
      const claimed = await tx.announcement.updateMany({ where: { id, status: "DRAFT" }, data: { status: "SENDING", startedAt: new Date(), createdById: found.createdById ?? adminId } });
      if (!claimed.count) return null;
      // Ilova ichida: bloklanmagan hamma foydalanuvchiga (majburiy obuna bu yerga taʼsir qilmaydi).
      const users = await tx.user.findMany({ where: { blockedAt: null }, select: { id: true } });
      const plain = toPlain(found.body);
      for (let i = 0; i < users.length; i += 1000) {
        await tx.notification.createMany({ data: users.slice(i, i + 1000).map((u) => ({ userId: u.id, title: found.title, body: plain, announcementId: id })) });
      }
      let count = 0;
      if (transport) {
        const targets = await tx.authAccount.findMany({ where: { provider: "TELEGRAM", botBlockedAt: null, user: { blockedAt: null } }, select: { userId: true, providerUserId: true } });
        for (let i = 0; i < targets.length; i += 1000) {
          const chunk = targets.slice(i, i + 1000);
          const res = await tx.announcementDelivery.createMany({ data: chunk.map((t) => ({ announcementId: id, userId: t.userId, chatId: t.providerUserId })), skipDuplicates: true });
          count += res.count;
        }
      }
      return count;
    }, { timeout: 60_000 });
    if (recipients === null) return { started: false, recipients: 0 };
    wake();
    return { started: true, recipients };
  }

  /** Oʻchirish: ilovadagi nusxa darrov yoʻqoladi, Telegramdagilar fonda oʻchiriladi. Takroriy chaqiruv zarar qilmaydi. */
  async function startDelete(id: string): Promise<{ started: boolean }> {
    const found = await db.announcement.findUnique({ where: { id } });
    if (!found) throw new HttpError(404, "not_found");
    if (found.status === "DELETED" || found.status === "DELETING") return { started: false };
    await db.$transaction(async (tx) => {
      await tx.notification.deleteMany({ where: { announcementId: id } });
      await tx.announcementDelivery.updateMany({ where: { announcementId: id, status: "PENDING" }, data: { status: "CANCELLED" } });
      const hasSent = (await tx.announcementDelivery.count({ where: { announcementId: id, status: "SENT" } })) > 0;
      // Telegramda oʻchiriladigan narsa yoʻq (qoralama yoki hech kimga yetmagan): darrov "oʻchirildi".
      await tx.announcement.update({ where: { id }, data: hasSent || found.status === "SENDING" ? { status: "DELETING" } : { status: "DELETED", deletedAt: new Date() } });
    });
    wake();
    return { started: true };
  }

  async function pause(ms: number) {
    await clock.sleep(ms);
  }

  async function sendBatch(a: Announcement): Promise<"more" | "done" | "stopped"> {
    if (!transport) return "done";
    const batch = await db.announcementDelivery.findMany({ where: { announcementId: a.id, status: "PENDING" }, orderBy: { id: "asc" }, take: ratePerSec });
    if (!batch.length) return "done";
    const startedAt = clock.now();
    let wait = 0;
    let fileId = a.photoFileId;
    const image = await loadImage(a);
    await Promise.all(
      batch.map(async (d) => {
        const out = await transport.send(d.chatId, { ...a, photoFileId: fileId }, fileId ? null : image);
        if (out.kind === "sent") {
          if (out.fileId && !fileId) fileId = out.fileId;
          // Soʻrov "oʻchirish" bilan toʻqnashib CANCELLED boʻlib qolgan boʻlsa ham, yuborilgan xabar yoʻqolib ketmasin.
          await db.announcementDelivery.update({ where: { id: d.id }, data: { status: "SENT", messageId: out.messageId, sentAt: new Date(), attempts: { increment: 1 }, error: null } });
        } else if (out.kind === "blocked") {
          await db.$transaction([
            db.announcementDelivery.update({ where: { id: d.id }, data: { status: "BLOCKED", attempts: { increment: 1 }, error: out.error.slice(0, 200) } }),
            // Qayta urinilmaydi va keyingi eʼlonlarga ham kiritilmaydi (foydalanuvchi botga yozsa tiklanadi).
            db.authAccount.updateMany({ where: { userId: d.userId, provider: "TELEGRAM" }, data: { botBlockedAt: new Date() } }),
          ]);
        } else if (out.kind === "retry") {
          wait = Math.max(wait, out.afterMs);
        } else {
          const failed = out.permanent || d.attempts + 1 >= MAX_ATTEMPTS;
          await db.announcementDelivery.update({ where: { id: d.id }, data: { attempts: { increment: 1 }, error: out.error.slice(0, 200), ...(failed ? { status: "FAILED" } : {}) } });
        }
      }),
    );
    if (fileId && fileId !== a.photoFileId) await db.announcement.update({ where: { id: a.id }, data: { photoFileId: fileId } });
    // 429: Telegram aytgan vaqt kutiladi, shu xabarlar PENDING boʻlib qolgani uchun keyin qayta uriniladi.
    if (wait) await pause(wait);
    const elapsed = clock.now() - startedAt;
    if (elapsed < 1000) await pause(1000 - elapsed);
    return "more";
  }

  async function deleteBatch(a: Announcement): Promise<"more" | "done"> {
    const batch = await db.announcementDelivery.findMany({ where: { announcementId: a.id, status: "SENT" }, orderBy: { id: "asc" }, take: ratePerSec });
    if (!batch.length) return "done";
    const startedAt = clock.now();
    let wait = 0;
    let calls = 0;
    await Promise.all(
      batch.map(async (d) => {
        const mark = (status: DeliveryStatus, error?: string) =>
          db.announcementDelivery.update({ where: { id: d.id }, data: { status, deletedAt: new Date(), ...(error ? { error } : {}) } });
        // 48 soatdan eskisini Telegram baribir oʻchirtirmaydi: soʻrov yuborilmaydi.
        if (!d.sentAt || Date.now() - d.sentAt.getTime() > DELETE_WINDOW_MS || d.messageId === null) return void (await mark("UNDELETABLE", "48 soatdan eski"));
        calls++;
        const out = await transport!.remove(d.chatId, d.messageId);
        if (out.kind === "deleted") await mark("DELETED");
        else if (out.kind === "gone") await mark("GONE");
        else if (out.kind === "undeletable") await mark("UNDELETABLE", "Telegram ruxsat bermadi");
        else if (out.kind === "retry") wait = Math.max(wait, out.afterMs);
        else if (d.attempts + 1 >= MAX_ATTEMPTS) await mark("UNDELETABLE", out.error.slice(0, 200));
        else await db.announcementDelivery.update({ where: { id: d.id }, data: { attempts: { increment: 1 }, error: out.error.slice(0, 200) } });
      }),
    );
    if (wait) await pause(wait);
    const elapsed = clock.now() - startedAt;
    if (calls && elapsed < 1000) await pause(1000 - elapsed);
    return "more";
  }

  async function processOne(id: string) {
    for (;;) {
      const a = await db.announcement.findUnique({ where: { id } });
      if (!a) return;
      if (a.status === "SENDING") {
        const step = await sendBatch(a);
        if (step === "done") {
          // Boshqa tomondan (oʻchirish) holat oʻzgargan boʻlsa tegilmaydi.
          await db.announcement.updateMany({ where: { id, status: "SENDING" }, data: { status: "SENT", finishedAt: new Date() } });
        }
      } else if (a.status === "DELETING") {
        if (!transport || (await deleteBatch(a)) === "done") {
          await db.announcement.updateMany({ where: { id, status: "DELETING" }, data: { status: "DELETED", deletedAt: new Date(), finishedAt: new Date() } });
        }
      } else return;
    }
  }

  async function runAll() {
    do {
      again = false;
      const open = await db.announcement.findMany({ where: { status: { in: ["SENDING", "DELETING"] } }, orderBy: { createdAt: "asc" }, select: { id: true } });
      for (const { id } of open) await processOne(id);
    } while (again);
  }

  /** Bitta ishchi: bir vaqtda faqat bitta aylanish ishlaydi (tezlik chegarasi umumiy boʻlishi uchun). */
  function drain(): Promise<void> {
    if (running) {
      again = true;
      return running;
    }
    running = runAll()
      .catch((error: Error) => console.error("eʼlon ishchisi:", error.name))
      .finally(() => {
        running = null;
      });
    return running;
  }

  function wake() {
    if (autoRun) void drain();
  }

  let timer: NodeJS.Timeout | null = null;
  return {
    audienceCount,
    sendOne,
    progress,
    startSend,
    startDelete,
    drain,
    wake,
    /** Server qayta ishga tushganda yarim qolgan yuborish/oʻchirish qolgan joyidan davom etadi. */
    start() {
      wake();
      timer ??= setInterval(wake, 30_000);
      timer.unref();
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
    },
    hasTransport: Boolean(transport),
    transport,
    ratePerSec,
  };
}

export type Announcements = ReturnType<typeof createAnnouncements>;
