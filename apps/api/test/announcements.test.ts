import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { compose, toPlain, toTelegramHtml } from "../src/announcements/markup.js";
import { createAnnouncements, DELETE_WINDOW_MS, type Clock } from "../src/announcements/service.js";
import { telegramTransport, type RemoveOutcome, type SendOutcome, type TgCall, type Transport } from "../src/announcements/transport.js";
import { createBot } from "../src/telegram/bot.js";
import { signInitData } from "./helpers-webapp.js";
import { db, resetDb, testEnv, WEB } from "./helpers.js";

beforeEach(resetDb);
afterAll(() => db.$disconnect());

/** Virtual soat: sleep vaqtni oldinga suradi, haqiqiy kutish yoʻq. */
function fakeClock() {
  let t = 1_000_000;
  const sleeps: number[] = [];
  const clock: Clock = { now: () => t, sleep: async (ms) => void (sleeps.push(ms), (t += ms)) };
  return { clock, sleeps, advance: (ms: number) => (t += ms), at: () => t };
}

/** Soxta Telegram: kimga nima yuborilgani va oʻchirilgani yoziladi. */
function fakeTransport(clock: { at(): number }) {
  const sent: { chatId: string; at: number; messageId: number }[] = [];
  const removed: { chatId: string; messageId: number }[] = [];
  let next = 100;
  const sendRules = new Map<string, SendOutcome[]>();
  const removeRules = new Map<number, RemoveOutcome>();
  const attempts = new Map<string, number>();
  const transport: Transport = {
    async send(chatId) {
      attempts.set(chatId, (attempts.get(chatId) ?? 0) + 1);
      const rule = sendRules.get(chatId)?.shift();
      if (rule) return rule;
      const messageId = next++;
      sent.push({ chatId, at: clock.at(), messageId });
      return { kind: "sent", messageId };
    },
    async remove(chatId, messageId) {
      const rule = removeRules.get(messageId);
      if (rule && rule.kind !== "retry") return rule;
      if (rule) {
        removeRules.delete(messageId);
        return rule;
      }
      removed.push({ chatId, messageId });
      return { kind: "deleted" };
    },
  };
  return { transport, sent, removed, attempts, onSend: (chat: string, ...r: SendOutcome[]) => sendRules.set(chat, r), onRemove: (id: number, r: RemoveOutcome) => removeRules.set(id, r) };
}

async function seedUsers(n: number, { telegram = true, blocked = false }: { telegram?: boolean; blocked?: boolean } = {}) {
  const ids: string[] = [];
  const base = await db.user.count();
  for (let i = 0; i < n; i++) {
    const user = await db.user.create({
      data: {
        name: `U${base + i}`,
        blockedAt: blocked ? new Date() : null,
        accounts: telegram ? { create: { provider: "TELEGRAM", providerUserId: String(9000 + base + i) } } : undefined,
      },
    });
    ids.push(user.id);
  }
  return ids;
}

const draft = (extra: Record<string, unknown> = {}) => db.announcement.create({ data: { title: "Yangilik", body: "Matn **qalin**", ...extra } });

describe("belgilash", () => {
  it("qalin, kursiv va havola Telegram HTML ga xavfsiz oʻtadi", () => {
    expect(toTelegramHtml("**Qalin** va _kursiv_ <b>x</b> & [Sayt](https://a.uz/x_y_z)")).toBe(
      '<b>Qalin</b> va <i>kursiv</i> &lt;b&gt;x&lt;/b&gt; &amp; <a href="https://a.uz/x_y_z">Sayt</a>',
    );
    expect(toTelegramHtml("snake_case_name va 2*3**")).toBe("snake_case_name va 2*3**");
    expect(toPlain("**Qalin** _kursiv_ [Sayt](https://a.uz)")).toBe("Qalin kursiv Sayt");
    // havola faqat http(s): javascript: oddiy matn boʻlib qoladi
    expect(toTelegramHtml("[x](javascript:alert(1))")).not.toContain("<a");
    expect(compose("A<B", "m").html).toBe("<b>A&lt;B</b>\n\nm");
  });
});

describe("ommaviy yuborish", () => {
  it("soniyasiga belgilangan chegaradan oshmaydi, hammaga bir martadan boradi", async () => {
    await seedUsers(45);
    const a = await draft();
    const t = fakeClock();
    const tg = fakeTransport(t);
    const svc = createAnnouncements(db, tg.transport, { ratePerSec: 20, clock: t.clock, autoRun: false });
    expect(await svc.startSend(a.id, "admin")).toMatchObject({ started: true, recipients: 45 });
    await svc.drain();
    expect(tg.sent).toHaveLength(45);
    expect(new Set(tg.sent.map((s) => s.chatId)).size).toBe(45);
    const perSecond = new Map<number, number>();
    for (const s of tg.sent) perSecond.set(Math.floor((s.at - 1_000_000) / 1000), (perSecond.get(Math.floor((s.at - 1_000_000) / 1000)) ?? 0) + 1);
    expect(Math.max(...perSecond.values())).toBeLessThanOrEqual(20);
    expect(perSecond.size).toBeGreaterThanOrEqual(3);
    expect((await db.announcement.findUniqueOrThrow({ where: { id: a.id } })).status).toBe("SENT");
    expect(await svc.progress(a.id)).toMatchObject({ total: 45, sent: 45, failed: 0, blocked: 0, pending: 0, etaSeconds: null });
    // chat_id va message_id bazada saqlangan
    const rows = await db.announcementDelivery.findMany({ where: { announcementId: a.id } });
    expect(rows.every((r) => r.status === "SENT" && r.messageId !== null && r.chatId && r.sentAt)).toBe(true);
  });

  it("429 (retry_after) kelsa kutib qayta uriniladi va takrorlanmaydi", async () => {
    await seedUsers(3);
    const a = await draft();
    const t = fakeClock();
    const tg = fakeTransport(t);
    const [first] = await db.authAccount.findMany({ orderBy: { providerUserId: "asc" } });
    tg.onSend(first!.providerUserId, { kind: "retry", afterMs: 7000 });
    const svc = createAnnouncements(db, tg.transport, { ratePerSec: 20, clock: t.clock, autoRun: false });
    await svc.startSend(a.id, "admin");
    await svc.drain();
    expect(t.sleeps.some((ms) => ms >= 7000)).toBe(true);
    expect(tg.sent).toHaveLength(3);
    expect(tg.sent.filter((s) => s.chatId === first!.providerUserId)).toHaveLength(1);
    expect(await svc.progress(a.id)).toMatchObject({ sent: 3, failed: 0 });
  });

  it("botni bloklagan foydalanuvchi belgilanadi, qayta urinilmaydi va keyingi eʼlonga kirmaydi", async () => {
    await seedUsers(3);
    const t = fakeClock();
    const tg = fakeTransport(t);
    const accounts = await db.authAccount.findMany({ orderBy: { providerUserId: "asc" } });
    const blocked = accounts[1]!;
    tg.onSend(blocked.providerUserId, { kind: "blocked", error: "Forbidden: bot was blocked by the user" });
    const svc = createAnnouncements(db, tg.transport, { ratePerSec: 20, clock: t.clock, autoRun: false });
    const a = await draft();
    await svc.startSend(a.id, "admin");
    await svc.drain();
    expect(tg.attempts.get(blocked.providerUserId)).toBe(1);
    expect(await svc.progress(a.id)).toMatchObject({ sent: 2, blocked: 1 });
    expect((await db.authAccount.findUniqueOrThrow({ where: { id: blocked.id } })).botBlockedAt).not.toBeNull();

    const b = await draft({ title: "Ikkinchi" });
    expect(await svc.startSend(b.id, "admin")).toMatchObject({ recipients: 2 });
    await svc.drain();
    expect(tg.attempts.get(blocked.providerUserId)).toBe(1);
  });

  it("vaqtinchalik xato 3 martadan keyin FAILED, doimiysi darrov", async () => {
    await seedUsers(2);
    const t = fakeClock();
    const tg = fakeTransport(t);
    const [x, y] = await db.authAccount.findMany({ orderBy: { providerUserId: "asc" } });
    const boom: SendOutcome = { kind: "error", error: "ETIMEDOUT", permanent: false };
    tg.onSend(x!.providerUserId, boom, boom, boom);
    tg.onSend(y!.providerUserId, { kind: "error", error: "Bad Request: wrong file", permanent: true });
    const svc = createAnnouncements(db, tg.transport, { clock: t.clock, autoRun: false });
    const a = await draft();
    await svc.startSend(a.id, "admin");
    await svc.drain();
    expect(tg.attempts.get(x!.providerUserId)).toBe(3);
    expect(tg.attempts.get(y!.providerUserId)).toBe(1);
    expect(await svc.progress(a.id)).toMatchObject({ failed: 2, sent: 0 });
  });

  it("takroriy bosish va ikkinchi ishga tushirish dublikat yubormaydi; restartdan keyin qolgan joyidan davom etadi", async () => {
    const ids = await seedUsers(6);
    const a = await draft();
    const t = fakeClock();
    const tg1 = fakeTransport(t);
    const svc1 = createAnnouncements(db, tg1.transport, { ratePerSec: 2, clock: t.clock, autoRun: false });
    await svc1.startSend(a.id, "admin");
    expect(await svc1.startSend(a.id, "admin")).toMatchObject({ started: false });
    expect(await db.announcementDelivery.count({ where: { announcementId: a.id } })).toBe(6);

    // "Server oʻchdi": 2 tasi yuborilgan, qolgani kutmoqda
    const firstTwo = await db.announcementDelivery.findMany({ where: { announcementId: a.id }, orderBy: { id: "asc" }, take: 2 });
    await db.announcementDelivery.updateMany({ where: { id: { in: firstTwo.map((d) => d.id) } }, data: { status: "SENT", messageId: 1, sentAt: new Date() } });

    const tg2 = fakeTransport(t);
    const svc2 = createAnnouncements(db, tg2.transport, { ratePerSec: 2, clock: t.clock, autoRun: false });
    await svc2.drain();
    await svc2.drain();
    expect(tg2.sent).toHaveLength(4);
    expect(tg2.sent.map((s) => s.chatId)).not.toEqual(expect.arrayContaining(firstTwo.map((d) => d.chatId)));
    expect(await db.announcementDelivery.count({ where: { announcementId: a.id, status: "SENT" } })).toBe(6);
    expect(ids).toHaveLength(6);
  });

  it("ban qilinganlarga yuborilmaydi; Telegramsiz foydalanuvchi faqat ilovada oladi", async () => {
    await seedUsers(2);
    await seedUsers(1, { blocked: true });
    await seedUsers(1, { telegram: false });
    const t = fakeClock();
    const tg = fakeTransport(t);
    const svc = createAnnouncements(db, tg.transport, { clock: t.clock, autoRun: false });
    const a = await draft();
    await svc.startSend(a.id, "admin");
    await svc.drain();
    expect(tg.sent).toHaveLength(2);
    // ilovada: bloklanmagan 3 kishi
    expect(await db.notification.count({ where: { announcementId: a.id } })).toBe(3);
  });
});

describe("oʻchirish", () => {
  async function sentAnnouncement(users: number, rate = 20) {
    await seedUsers(users);
    const a = await draft();
    const t = fakeClock();
    const tg = fakeTransport(t);
    const svc = createAnnouncements(db, tg.transport, { ratePerSec: rate, clock: t.clock, autoRun: false });
    await svc.startSend(a.id, "admin");
    await svc.drain();
    return { a, t, tg, svc };
  }

  it("har bir saqlangan message_id uchun deleteMessage chaqiriladi; ilovadagi nusxa yoʻqoladi; takroriy chaqiruv zarar qilmaydi", async () => {
    const { a, tg, svc } = await sentAnnouncement(5);
    const ids = tg.sent.map((s) => s.messageId).sort();
    expect(await svc.startDelete(a.id)).toEqual({ started: true });
    expect(await db.notification.count({ where: { announcementId: a.id } })).toBe(0);
    expect(await svc.startDelete(a.id)).toEqual({ started: false });
    await svc.drain();
    expect(tg.removed.map((r) => r.messageId).sort()).toEqual(ids);
    expect((await db.announcement.findUniqueOrThrow({ where: { id: a.id } })).status).toBe("DELETED");
    expect(await svc.progress(a.id)).toMatchObject({ deleted: 5, undeletable: 0 });
    await svc.startDelete(a.id);
    await svc.drain();
    expect(tg.removed).toHaveLength(5);
  });

  it("48 soatdan eskisi soʻrovsiz UNDELETABLE, topilmagani GONE (xato emas)", async () => {
    const { a, tg, svc } = await sentAnnouncement(4);
    const rows = await db.announcementDelivery.findMany({ where: { announcementId: a.id }, orderBy: { id: "asc" } });
    await db.announcementDelivery.update({ where: { id: rows[0]!.id }, data: { sentAt: new Date(Date.now() - DELETE_WINDOW_MS - 60_000) } });
    tg.onRemove(rows[1]!.messageId!, { kind: "gone" });
    tg.onRemove(rows[2]!.messageId!, { kind: "undeletable" });
    await svc.startDelete(a.id);
    await svc.drain();
    const byId = new Map((await db.announcementDelivery.findMany({ where: { announcementId: a.id } })).map((d) => [d.id, d.status]));
    expect(byId.get(rows[0]!.id)).toBe("UNDELETABLE");
    expect(byId.get(rows[1]!.id)).toBe("GONE");
    expect(byId.get(rows[2]!.id)).toBe("UNDELETABLE");
    expect(byId.get(rows[3]!.id)).toBe("DELETED");
    // 48 soatdan eskisi uchun Telegramga umuman murojaat qilinmagan
    expect(tg.removed.map((r) => r.messageId)).not.toContain(rows[0]!.messageId);
    expect(await svc.progress(a.id)).toMatchObject({ deleted: 1, gone: 1, undeletable: 2 });
    expect((await db.announcement.findUniqueOrThrow({ where: { id: a.id } })).status).toBe("DELETED");
  });

  it("429 da kutib davom etadi; oʻchirish toʻxtab qolsa qayta ishga tushganda tugaydi", async () => {
    const { a, tg, t, svc } = await sentAnnouncement(4, 2);
    const rows = await db.announcementDelivery.findMany({ where: { announcementId: a.id }, orderBy: { id: "asc" } });
    tg.onRemove(rows[0]!.messageId!, { kind: "retry", afterMs: 5000 });
    t.sleeps.length = 0;
    await svc.startDelete(a.id);
    await svc.drain();
    expect(t.sleeps.some((ms) => ms >= 5000)).toBe(true);
    expect(tg.removed).toHaveLength(4);

    // yarim qolgan: DELETING holatida, ikkita xabar hali oʻchirilmagan
    const b = await draft({ title: "Yana" });
    await db.announcement.update({ where: { id: b.id }, data: { status: "DELETING" } });
    const chat = (await db.authAccount.findFirstOrThrow()).providerUserId;
    const user = (await db.authAccount.findFirstOrThrow()).userId;
    await db.announcementDelivery.create({ data: { announcementId: b.id, userId: user, chatId: chat, messageId: 55, status: "SENT", sentAt: new Date() } });
    const tg2 = fakeTransport(t);
    await createAnnouncements(db, tg2.transport, { clock: t.clock, autoRun: false }).drain();
    expect(tg2.removed).toEqual([{ chatId: chat, messageId: 55 }]);
    expect((await db.announcement.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("DELETED");
  });

  it("yuborilayotganda oʻchirilsa, kutayotganlar bekor boʻladi", async () => {
    await seedUsers(5);
    const a = await draft();
    const t = fakeClock();
    const tg = fakeTransport(t);
    const svc = createAnnouncements(db, tg.transport, { clock: t.clock, autoRun: false });
    await svc.startSend(a.id, "admin");
    await svc.startDelete(a.id);
    await svc.drain();
    expect(tg.sent).toHaveLength(0);
    expect((await db.announcement.findUniqueOrThrow({ where: { id: a.id } })).status).toBe("DELETED");
    expect(await db.announcementDelivery.count({ where: { announcementId: a.id, status: "CANCELLED" } })).toBe(5);
  });

  it("qoralama darrov oʻchiriladi", async () => {
    const a = await draft();
    const svc = createAnnouncements(db, fakeTransport(fakeClock()).transport, { autoRun: false });
    expect(await svc.startDelete(a.id)).toEqual({ started: true });
    expect((await db.announcement.findUniqueOrThrow({ where: { id: a.id } })).status).toBe("DELETED");
  });
});

describe("Telegram chaqiruvlari", () => {
  it("rasm boʻlsa sendPhoto, matn caption; tugma web_app/url; 403/429/400 ajratiladi", async () => {
    const calls: { method: string; body: Record<string, unknown> }[] = [];
    let reply: { ok: boolean; status: number; description?: string; parameters?: { retry_after: number }; result?: unknown } = { ok: true, status: 200, result: { message_id: 7, photo: [{ file_id: "small" }, { file_id: "big" }] } };
    const call: TgCall = async (method, body) => (calls.push({ method, body: body as Record<string, unknown> }), reply);
    const tr = telegramTransport(call);
    const base = { id: "x", title: "Sarlavha", body: "**Matn**", imageUrl: null, photoFileId: null, buttonText: null, buttonUrl: null, buttonKind: null } as never;
    const photo = { ...(base as object), imageUrl: "https://a.uz/i.png", buttonText: "Ochish", buttonUrl: "https://a.uz", buttonKind: "webapp" } as never;

    expect(await tr.send("1", photo)).toEqual({ kind: "sent", messageId: 7, fileId: "big" });
    expect(calls[0]).toMatchObject({ method: "sendPhoto", body: { chat_id: "1", photo: "https://a.uz/i.png", parse_mode: "HTML", reply_markup: { inline_keyboard: [[{ text: "Ochish", web_app: { url: "https://a.uz" } }]] } } });
    expect(String(calls[0]!.body.caption)).toContain("<b>Sarlavha</b>");
    const referal = { ...(base as object), buttonText: "Referal", buttonUrl: "https://akadem.test/referal", buttonKind: "webapp" } as never;
    await tr.send("1", referal);
    expect(calls.at(-1)!.body.reply_markup).toEqual({ inline_keyboard: [[{ text: "Referal", web_app: { url: "https://akadem.test/referal" } }]] });
    await tr.send("1", base);
    expect(calls[2]).toMatchObject({ method: "sendMessage", body: { text: "<b>Sarlavha</b>\n\n<b>Matn</b>" } });
    expect(calls[2]!.body.reply_markup).toBeUndefined();

    reply = { ok: false, status: 429, description: "Too Many Requests", parameters: { retry_after: 9 } };
    expect(await tr.send("1", base)).toEqual({ kind: "retry", afterMs: 9000 });
    reply = { ok: false, status: 403, description: "Forbidden: bot was blocked by the user" };
    expect((await tr.send("1", base)).kind).toBe("blocked");
    reply = { ok: false, status: 400, description: "Bad Request: chat not found" };
    expect((await tr.send("1", base)).kind).toBe("blocked");
    reply = { ok: false, status: 400, description: "Bad Request: can't parse entities" };
    expect(await tr.send("1", base)).toMatchObject({ kind: "error", permanent: true });

    reply = { ok: false, status: 400, description: "Bad Request: message to delete not found" };
    expect(await tr.remove("1", 5)).toEqual({ kind: "gone" });
    reply = { ok: false, status: 400, description: "Bad Request: message can't be deleted for everyone" };
    expect(await tr.remove("1", 5)).toEqual({ kind: "undeletable" });
    reply = { ok: false, status: 429, parameters: { retry_after: 3 } };
    expect(await tr.remove("1", 5)).toEqual({ kind: "retry", afterMs: 3000 });
  });
});

describe("admin API", () => {
  const TOKEN = "123:TEST";
  const env = testEnv({ TELEGRAM_BOT_TOKEN: TOKEN, TELEGRAM_BOT_USERNAME: "akadem_test_bot", ADMIN_TELEGRAM_IDS: "1001", WEB_URL: WEB });
  const owner = { id: 1001, first_name: "Ega" };
  const sub = { id: 2002, first_name: "Kichik" };
  const alice = { id: 7001, first_name: "Alisa" };

  async function open(person: { id: number; first_name: string }, svc: ReturnType<typeof createAnnouncements>) {
    const bot = createBot(db, env, (async () => Response.json({ ok: true, result: { message_id: 1 } })) as typeof fetch)!;
    const app = createApp(db, env, { bot, announcements: svc });
    const { token } = (await request(app).post("/api/auth/telegram/webapp").set("origin", WEB).send({ initData: signInitData(TOKEN, person) }).expect(200)).body;
    const send = (m: "get" | "post", url: string) => request(app)[m](url).set("origin", WEB).set("authorization", `Bearer ${token}`);
    return { id: (await db.authAccount.findFirstOrThrow({ where: { providerUserId: String(person.id) } })).userId, get: (u: string) => send("get", u), post: (u: string, b: object = {}) => send("post", u).send(b) };
  }
  const setup = () => {
    const t = fakeClock();
    const tg = fakeTransport(t);
    return { t, tg, svc: createAnnouncements(db, tg.transport, { clock: t.clock, autoRun: false }) };
  };

  it("ruxsatsiz admin va oddiy foydalanuvchi 403, ruxsati bor kichik admin ishlaydi", async () => {
    const { svc } = setup();
    const boss = await open(owner, svc);
    const helper = await open(sub, svc);
    const user = await open(alice, svc);
    const made = (await boss.post("/api/admin/announcements", { title: "Salom", body: "Matn" }).expect(201)).body.id as string;
    await boss.post("/api/admin/admins", { userId: helper.id, permissions: ["stats"] }).expect(201);
    for (const who of [helper, user]) {
      await who.get("/api/admin/announcements").expect(403);
      await who.post("/api/admin/announcements", { title: "Salom", body: "Matn" }).expect(403);
      await who.post(`/api/admin/announcements/${made}/test`).expect(403);
      await who.post(`/api/admin/announcements/${made}/send`).expect(403);
      await who.post(`/api/admin/announcements/${made}/delete`).expect(403);
    }
    await boss.post("/api/admin/admins/2002", {}).catch(() => {});
    expect(await db.announcementDelivery.count()).toBe(0);
  });

  it("kichik adminga eʼlonlar ruxsati berilsa ishlaydi", async () => {
    const { svc } = setup();
    const boss = await open(owner, svc);
    const helper = await open(sub, svc);
    await boss.post("/api/admin/admins", { userId: helper.id, permissions: ["announcements"] }).expect(201);
    await helper.post("/api/admin/announcements", { title: "Salom", body: "Matn" }).expect(201);
    await helper.get("/api/admin/announcements").expect(200);
  });

  it("sinov faqat adminning oʻziga, hammaga yuborish alohida; hamma amal jurnalda", async () => {
    const { svc, tg } = setup();
    const boss = await open(owner, svc);
    await open(alice, svc);
    await open(sub, svc);
    const id = (await boss.post("/api/admin/announcements", { title: "Salom", body: "Matn **qalin**" }).expect(201)).body.id as string;

    await boss.post(`/api/admin/announcements/${id}/test`).expect(200);
    expect(tg.sent).toHaveLength(1);
    expect(tg.sent[0]!.chatId).toBe("1001");
    expect(await db.announcementDelivery.count()).toBe(0);
    expect((await db.announcement.findUniqueOrThrow({ where: { id } })).status).toBe("DRAFT");

    const audience = (await boss.get(`/api/admin/announcements/${id}/audience`).expect(200)).body;
    expect(audience).toEqual({ recipients: 3, inApp: 3 });

    const sentRes = (await boss.post(`/api/admin/announcements/${id}/send`).expect(200)).body;
    expect(sentRes).toEqual({ ok: true, started: true, recipients: 3 });
    expect((await boss.post(`/api/admin/announcements/${id}/send`).expect(200)).body.started).toBe(false);
    await svc.drain();
    const [row] = (await boss.get("/api/admin/announcements").expect(200)).body;
    expect(row).toMatchObject({ id, status: "SENT", progress: { total: 3, sent: 3, failed: 0, blocked: 0 } });
    expect(tg.sent).toHaveLength(1 + 3);

    await boss.post(`/api/admin/announcements/${id}/delete`).expect(200);
    await svc.drain();
    const [after] = (await boss.get("/api/admin/announcements").expect(200)).body;
    expect(after).toMatchObject({ status: "DELETED", progress: { deleted: 3 } });
    expect(tg.removed).toHaveLength(3);

    const actions = (await db.auditLog.findMany({ orderBy: { createdAt: "asc" } })).map((a) => a.action).filter((a) => a.startsWith("announcement."));
    expect(actions).toEqual(["announcement.create", "announcement.test", "announcement.send", "announcement.delete"]);
  });

  it("ilova ichida: yuborilganda koʻrinadi, oʻchirilganda yoʻqoladi", async () => {
    const { svc } = setup();
    const boss = await open(owner, svc);
    const user = await open(alice, svc);
    const id = (await boss.post("/api/admin/announcements", { title: "Yangilik", body: "**Matn** [havola](https://a.uz)" }).expect(201)).body.id as string;
    expect((await user.get("/api/notifications").expect(200)).body).toHaveLength(0);
    await boss.post(`/api/admin/announcements/${id}/send`).expect(200);
    const list = (await user.get("/api/notifications").expect(200)).body as { title: string; body: string }[];
    expect(list).toMatchObject([{ title: "Yangilik", body: "Matn havola" }]);
    await boss.post(`/api/admin/announcements/${id}/delete`).expect(200);
    expect((await user.get("/api/notifications").expect(200)).body).toHaveLength(0);
  });

  it("tekshiruv: rasm bilan matn 1024 dan oshmasin, tugma toʻliq va https boʻlsin", async () => {
    const { svc } = setup();
    const boss = await open(owner, svc);
    const long = "a".repeat(1100);
    await boss.post("/api/admin/announcements", { title: "Salom", body: long, imageUrl: "https://a.uz/i.png" }).expect(400);
    await boss.post("/api/admin/announcements", { title: "Salom", body: long }).expect(201);
    await boss.post("/api/admin/announcements", { title: "Salom", body: "Matn", buttonText: "Ochish" }).expect(400);
    await boss.post("/api/admin/announcements", { title: "Salom", body: "Matn", buttonText: "Ochish", buttonUrl: "http://a.uz" }).expect(400);
    await boss.post("/api/admin/announcements", { title: "Salom", body: "Matn", imageUrl: "javascript:alert(1)" }).expect(400);
    const ok = await boss.post("/api/admin/announcements", { title: "Salom", body: "Matn", imageUrl: "https://a.uz/i.png", buttonText: "Ochish", buttonUrl: "https://a.uz", buttonKind: "webapp" }).expect(201);
    expect(await db.announcement.findUniqueOrThrow({ where: { id: ok.body.id } })).toMatchObject({ buttonKind: "webapp", imageUrl: "https://a.uz/i.png" });
  });

  it("botga yozgan foydalanuvchining 'bloklagan' belgisi tozalanadi", async () => {
    await seedUsers(1);
    const account = await db.authAccount.findFirstOrThrow();
    await db.authAccount.update({ where: { id: account.id }, data: { botBlockedAt: new Date() } });
    const bot = createBot(db, env, (async () => Response.json({ ok: true, result: { message_id: 1 } })) as typeof fetch)!;
    await bot.handleUpdate({ update_id: 1, message: { message_id: 1, date: 0, text: "salom", chat: { id: Number(account.providerUserId), type: "private" }, from: { id: Number(account.providerUserId), first_name: "U" } } } as never);
    await new Promise((r) => setTimeout(r, 100));
    expect((await db.authAccount.findUniqueOrThrow({ where: { id: account.id } })).botBlockedAt).toBeNull();
  });
});
