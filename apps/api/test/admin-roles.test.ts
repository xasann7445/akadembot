import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createBot } from "../src/telegram/bot.js";
import { signInitData } from "./helpers-webapp.js";
import { db, resetDb, testEnv, WEB } from "./helpers.js";

const TOKEN = "123:TEST";
const env = testEnv({ TELEGRAM_BOT_TOKEN: TOKEN, TELEGRAM_BOT_USERNAME: "akadem_test_bot", ADMIN_TELEGRAM_IDS: "1001", WEB_URL: WEB });
beforeEach(resetDb);
afterAll(() => db.$disconnect());

const owner = { id: 1001, first_name: "Ega" };
const sub = { id: 2002, first_name: "Kichik", username: "kichik_admin" };
const alice = { id: 7001, first_name: "Alisa", username: "Alisa_Dev" };
type Person = { id: number; first_name: string; username?: string };

function telegram(botEnv = env) {
  const calls: { method: string; body: Record<string, unknown> }[] = [];
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    const raw = init?.body;
    calls.push({ method: String(url).split("/").pop()!, body: raw instanceof FormData ? Object.fromEntries(raw.entries()) : JSON.parse(String(raw)) });
    return Response.json({ ok: true, result: { message_id: 1 } });
  }) as typeof fetch;
  return { calls, bot: createBot(db, botEnv, fetcher)! };
}

async function session(person: Person, appEnv = env, tg = telegram(appEnv)) {
  const app = createApp(db, appEnv, { bot: tg.bot });
  const origin = appEnv.WEB_URL;
  const { token } = (await request(app).post("/api/auth/telegram/webapp").set("origin", origin).send({ initData: signInitData(TOKEN, person) }).expect(200)).body;
  const send = (method: "get" | "post" | "put" | "patch" | "delete", url: string) => request(app)[method](url).set("origin", origin).set("authorization", `Bearer ${token}`);
  const id = (await db.authAccount.findFirstOrThrow({ where: { providerUserId: String(person.id) } })).userId;
  return {
    id,
    tg,
    get: (url: string) => send("get", url),
    post: (url: string, body: object = {}) => send("post", url).send(body),
    put: (url: string, body: object) => send("put", url).send(body),
    patch: (url: string, body: object) => send("patch", url).send(body),
    del: (url: string) => send("delete", url),
  };
}
type S = Awaited<ReturnType<typeof session>>;

async function withSub(permissions: string[]) {
  const boss = await session(owner);
  const helper = await session(sub);
  await boss.post("/api/admin/admins", { userId: helper.id, permissions }).expect(201);
  return { boss, helper };
}

describe("rollar", () => {
  it("env dagi mavjud admin asosiy admin boʻladi", async () => {
    const boss = await session(owner);
    expect((await boss.get("/api/me").expect(200)).body.admin).toEqual({ role: "owner", permissions: ["templates", "payments", "stats", "announcements"] });
    expect(await db.adminMember.findMany()).toMatchObject([{ telegramId: "1001", role: "OWNER" }]);
  });

  it("OWNER_TELEGRAM_ID berilsa, ega oʻsha va egalikni topshirib boʻlmaydi", async () => {
    const locked = { ...env, OWNER_TELEGRAM_ID: "2002" };
    const boss = await session(sub, locked);
    expect((await boss.get("/api/me")).body.admin.role).toBe("owner");
    const res = await boss.post("/api/admin/admins/1001/make-owner", { confirm: "ASOSIY" }).expect(409);
    expect(res.body.error).toBe("owner_locked");
  });

  it("oddiy foydalanuvchi: admin emas, hamma admin yoʻllari 403", async () => {
    await session(owner);
    const user = await session(alice);
    expect((await user.get("/api/me")).body).toMatchObject({ isAdmin: false, admin: null });
    for (const url of ["/api/admin/stats", "/api/admin/events", "/api/admin/users", "/api/admin/admins", "/api/admin/templates", "/api/admin/topups"]) await user.get(url).expect(403);
  });

  it("kirmagan soʻrov 401", async () => {
    await request(createApp(db, env, { bot: null })).get("/api/admin/stats").expect(401);
  });
});

describe("kichik admin ruxsatlari", () => {
  /** Faqat asosiy adminniki: kichik adminda hamma ruxsat boʻlsa ham 403 */
  const ownerOnly: [string, (s: S, id: string) => request.Test][] = [
    ["foydalanuvchilar roʻyxati", (s) => s.get("/api/admin/users")],
    ["foydalanuvchi maʼlumoti", (s, id) => s.get(`/api/admin/users/${id}`)],
    ["balans", (s, id) => s.post(`/api/admin/users/${id}/balance`, { balance: "real", delta: 1000, reason: "sinov", requestKey: "12345678" })],
    ["ban", (s, id) => s.post(`/api/admin/users/${id}/block`, { blocked: true, reason: "sinov" })],
    ["adminlar roʻyxati", (s) => s.get("/api/admin/admins")],
    ["admin qoʻshish", (s, id) => s.post("/api/admin/admins", { userId: id, permissions: [] })],
    ["oʻz ruxsatini oshirish", (s) => s.patch("/api/admin/admins/2002", { permissions: ["payments"] })],
    ["egani oʻchirish", (s) => s.del("/api/admin/admins/1001")],
    ["egalikni olish", (s) => s.post("/api/admin/admins/2002/make-owner", { confirm: "ASOSIY" })],
    ["karta oʻqish", (s) => s.get("/api/admin/card")],
    ["karta oʻzgartirish", (s) => s.put("/api/admin/card", { number: "8600111122223333", holder: "X" })],
    ["narxlar", (s) => s.put("/api/admin/settings", { values: {} })],
    ["majburiy kanallar", (s) => s.get("/api/admin/subscription")],
    ["kanal qoʻshish", (s) => s.post("/api/admin/subscription/channels", { ref: "@kanal" })],
    ["Telegram akkaunt", (s) => s.get("/api/admin/telegram-account")],
    ["Telegram akkauntni uzish", (s) => s.del("/api/admin/telegram-account")],
    ["audit", (s) => s.get("/api/admin/audit")],
    ["promokodlar", (s) => s.get("/api/admin/promos")],
    ["yordam xabarlari", (s) => s.get("/api/admin/support")],
    ["ishlar", (s) => s.get("/api/admin/jobs")],
    ["AI koʻrsatmalari", (s) => s.get("/api/admin/ai-instructions")],
    ["slayd turlari", (s) => s.get("/api/admin/slide-types")],
    ["hisobot kanali", (s) => s.get("/api/admin/log-channel")],
    ["API sarfi", (s) => s.get("/api/admin/usage")],
    ["nomaʼlum yangi yoʻl", (s) => s.get("/api/admin/kelajakdagi-endpoint")],
    ["katta harf bilan", (s) => s.get("/api/admin/USERS")],
    ["kodlangan yoʻl", (s) => s.get("/api/admin/%75sers")],
    ["prefiksga oʻxshash", (s) => s.get("/api/admin/stats-users")],
  ];

  it.each(ownerOnly)("hamma ruxsat bilan ham 403: %s", async (_name, call) => {
    const { helper } = await withSub(["templates", "payments", "stats", "announcements"]);
    const victim = await session(alice);
    await call(helper, victim.id).expect(403);
    expect(await db.user.findUniqueOrThrow({ where: { id: victim.id } })).toMatchObject({ realBalance: 0, blockedAt: null });
  });

  it("kichik admin katta summa qoʻsha olmaydi (hamma ruxsat bilan ham): 403, balans oʻzgarmaydi", async () => {
    const { helper } = await withSub(["templates", "payments", "stats", "announcements"]);
    const victim = await session(alice);
    for (const delta of [10_000_001, 1_000_000_000]) {
      await helper.post(`/api/admin/users/${victim.id}/balance`, { balance: "real", delta, reason: "sinov", requestKey: `big-${delta}-key`, confirmLarge: true }).expect(403);
    }
    expect(await db.user.findUniqueOrThrow({ where: { id: victim.id } })).toMatchObject({ realBalance: 0 });
  });

  const sections: [string, string][] = [
    ["stats", "/api/admin/stats?range=7d"],
    ["payments", "/api/admin/topups"],
    ["payments", "/api/admin/payments/unmatched"],
    ["templates", "/api/admin/templates"],
    ["announcements", "/api/admin/announcements"],
  ];

  it.each(sections)("%s ruxsati: %s", async (permission, url) => {
    const { boss, helper } = await withSub([]);
    await helper.get(url).expect(403);
    await boss.patch("/api/admin/admins/2002", { permissions: [permission] }).expect(200);
    await helper.get(url).expect(200);
    for (const [other, otherUrl] of sections) if (other !== permission) await helper.get(otherUrl).expect(403);
  });

  it("ruxsatsiz kichik admin ham admin: /events ochiq, sonlar yashirin", async () => {
    const { helper } = await withSub([]);
    await db.smsEvent.create({ data: { id: "s1", text: "kirim", outcome: "unmatched", amount: 5000 } });
    expect((await helper.get("/api/admin/events").expect(200)).body).toEqual({ pending: 0, unmatched: 0 });
  });

  it("nomaʼlum ruxsat nomi qabul qilinmaydi", async () => {
    const { boss } = await withSub([]);
    await boss.patch("/api/admin/admins/2002", { permissions: ["owner"] }).expect(400);
    await boss.patch("/api/admin/admins/2002", { permissions: [], role: "OWNER" }).expect(400);
  });

  it("oʻz toʻlovini tasdiqlay olmaydi, boshqanikini tasdiqlaydi", async () => {
    const { helper } = await withSub(["payments"]);
    const victim = await session(alice);
    const own = await db.topUpRequest.create({ data: { userId: helper.id, amount: 50_000 } });
    const other = await db.topUpRequest.create({ data: { userId: victim.id, amount: 20_000 } });
    expect((await helper.post(`/api/admin/topups/${own.id}/approve`).expect(403)).body.error).toBe("own_topup");
    await helper.post(`/api/admin/topups/${other.id}/approve`).expect(200);
    expect((await db.user.findUniqueOrThrow({ where: { id: victim.id } })).realBalance).toBe(20_000);
    expect(await db.auditLog.count({ where: { action: "topup.approve", adminId: helper.id } })).toBe(1);
  });

  it("botdagi ✅ tugmasi ham ruxsatga qaraydi", async () => {
    const { boss, helper } = await withSub([]);
    const victim = await session(alice);
    const topUp = await db.topUpRequest.create({ data: { userId: victim.id, amount: 20_000 } });
    const press = () => helper.tg.bot.handleUpdate({ update_id: 1, callback_query: { id: "c", data: `tp:ok:${topUp.id}`, from: sub, message: { message_id: 5, chat: { id: sub.id } } } });
    await press();
    expect((await db.topUpRequest.findUniqueOrThrow({ where: { id: topUp.id } })).status).toBe("PENDING");
    await boss.patch("/api/admin/admins/2002", { permissions: ["payments"] }).expect(200);
    await press();
    expect((await db.topUpRequest.findUniqueOrThrow({ where: { id: topUp.id } })).status).toBe("APPROVED");
  });
});

describe("asosiy admin", () => {
  it("hamma boʻlimni ocha oladi", async () => {
    const boss = await session(owner);
    for (const url of ["stats", "stats?range=today", "events", "users", `users/${boss.id}`, "admins", "card", "topups", "topups?status=HISTORY", "payments/unmatched", "templates", "announcements", "audit", "settings", "subscription", "jobs", "promos", "support", "usage"]) {
      expect((await boss.get(`/api/admin/${url}`)).status, url).toBe(200);
    }
  });

  it("kartani oʻzgartiradi: toʻldirish sahifasi darhol yangisini koʻradi", async () => {
    const cardEnv = { ...env };
    const boss = await session(owner, cardEnv);
    await boss.put("/api/admin/card", { number: "8600 1111 2222 3333", holder: "Yangi Ega" }).expect(200);
    expect((await boss.get("/api/topup/info").expect(200)).body).toMatchObject({ cardNumber: "8600111122223333", cardHolder: "Yangi Ega" });
    await boss.put("/api/admin/card", { number: "123", holder: null }).expect(400);
  });
});

describe("admin qoʻshish va olib tashlash", () => {
  it("qoʻshadi, botda xabar boradi, jurnalga yoziladi", async () => {
    const tg = telegram();
    const boss = await session(owner, env, tg);
    const helper = await session(sub);
    expect((await boss.post("/api/admin/admins", { userId: helper.id, permissions: ["stats"] }).expect(201)).body.notified).toBe(true);
    expect(tg.calls.find((c) => c.method === "sendMessage" && String(c.body.chat_id) === "2002")?.body.text).toContain("Siz admin qilindingiz");
    const list = (await boss.get("/api/admin/admins").expect(200)).body.items;
    expect(list).toMatchObject([{ telegramId: "1001", role: "owner" }, { telegramId: "2002", role: "admin", permissions: ["stats"], name: "Kichik", username: "kichik_admin" }]);
    expect(await db.auditLog.count({ where: { action: "admin.add" } })).toBe(1);
    expect((await boss.post("/api/admin/admins", { userId: helper.id, permissions: [] }).expect(409)).body.error).toBe("admin_exists");
  });

  it("olib tashlangach keyingi soʻrovdayoq 403", async () => {
    const { boss, helper } = await withSub(["stats"]);
    await helper.get("/api/admin/stats?range=7d").expect(200);
    await boss.del("/api/admin/admins/2002").expect(200);
    await helper.get("/api/admin/stats?range=7d").expect(403);
    expect((await helper.get("/api/me")).body.isAdmin).toBe(false);
  });

  it("egani oʻchirib, pasaytirib boʻlmaydi", async () => {
    const boss = await session(owner);
    expect((await boss.del("/api/admin/admins/1001").expect(409)).body.error).toBe("owner_protected");
    expect((await boss.patch("/api/admin/admins/1001", { permissions: [] }).expect(409)).body.error).toBe("owner_protected");
  });

  it("egalik faqat tasdiq soʻzi bilan oʻtadi va ega bitta qoladi", async () => {
    const { boss, helper } = await withSub(["stats"]);
    await boss.post("/api/admin/admins/2002/make-owner", { confirm: "ha" }).expect(400);
    await boss.post("/api/admin/admins/2002/make-owner", { confirm: "ASOSIY" }).expect(200);
    expect(await db.adminMember.findMany({ where: { role: "OWNER" } })).toMatchObject([{ telegramId: "2002" }]);
    expect((await helper.get("/api/me")).body.admin.role).toBe("owner");
    expect((await boss.get("/api/me")).body.admin.role).toBe("admin");
    await boss.get("/api/admin/admins").expect(403);
  });

  it("adminni bloklab boʻlmaydi", async () => {
    const { boss, helper } = await withSub([]);
    expect((await boss.post(`/api/admin/users/${helper.id}/block`, { blocked: true, reason: "sinov" }).expect(409)).body.error).toBe("cannot_block_admin");
  });
});

describe("foydalanuvchi qidiruvi", () => {
  const find = async (s: S, q: string) => (await s.get(`/api/admin/users?q=${encodeURIComponent(q)}`).expect(200)).body.items.map((u: { name: string }) => u.name);

  it.each([
    ["ism, qisman", "lis"],
    ["ism, katta harf", "ALISA"],
    ["username @ bilan", "@alisa_dev"],
    ["username @ siz", "lisa_de"],
    ["Telegram ID", "7001"],
    ["Telegram ID, qisman", "700"],
  ])("%s: %s", async (_name, q) => {
    const boss = await session(owner);
    await session(alice);
    expect(await find(boss, q)).toEqual(["Alisa"]);
  });

  it("topilmasa boʻsh", async () => {
    expect(await find(await session(owner), "bunday-odam-yoq")).toEqual([]);
  });

  it("natijada username, ID, balans va sana bor; sahifalanadi", async () => {
    const boss = await session(owner);
    await session(alice);
    await db.user.createMany({ data: Array.from({ length: 25 }, (_, i) => ({ name: `Talaba ${i}` })) });
    expect((await boss.get("/api/admin/users?q=alisa").expect(200)).body.items[0]).toMatchObject({ username: "Alisa_Dev", telegramId: "7001", realBalance: 0, createdAt: expect.any(String) });
    const first = (await boss.get("/api/admin/users?q=talaba&page=0").expect(200)).body;
    const second = (await boss.get("/api/admin/users?q=talaba&page=1").expect(200)).body;
    expect(first.items).toHaveLength(20);
    expect(first.more).toBe(true);
    expect(second.items).toHaveLength(5);
    expect(new Set([...first.items, ...second.items].map((u: { id: string }) => u.id)).size).toBe(25);
  });
});

describe("koʻrsatkichlar", () => {
  it("bazadan hisoblanadi, oldingi davr bilan", async () => {
    const boss = await session(owner);
    const ago = (days: number) => new Date(Date.now() - days * 86_400_000);
    await db.user.update({ where: { id: boss.id }, data: { createdAt: ago(10) } });
    await db.topUpRequest.createMany({
      data: [
        { userId: boss.id, amount: 30_000, status: "APPROVED", reviewedAt: new Date(), smsId: "a" },
        { userId: boss.id, amount: 10_000, status: "APPROVED", reviewedAt: new Date() },
        { userId: boss.id, amount: 20_000, status: "APPROVED", reviewedAt: ago(9) },
        { userId: boss.id, amount: 99_000, status: "REJECTED", reviewedAt: new Date() },
        { userId: boss.id, amount: 5_000 },
      ],
    });
    await db.job.create({ data: { userId: boss.id, service: "referat", title: "x", status: "DONE", input: {}, price: 1000, finishedAt: new Date() } });
    const body = (await boss.get("/api/admin/stats?range=7d").expect(200)).body;
    expect(body.kpis).toEqual({
      totalUsers: { value: 1, previous: 1 },
      newUsers: { value: 0, previous: 1 },
      revenue: { value: 40_000, previous: 20_000 },
      autoPayments: { value: 1, previous: 0 },
      jobs: { value: 1, previous: 0 },
      pending: { value: 1, previous: null },
    });
    expect(body.jobsByService).toEqual({ referat: 1 });
    expect(body.points).toHaveLength(7);
    expect(body.points.at(-1)).toMatchObject({ revenue: 40_000, jobs: 1 });
    await boss.get("/api/admin/stats?range=yil").expect(400);
  });
});

describe("moslanmagan kirimlar", () => {
  async function setup() {
    const { boss, helper } = await withSub(["payments"]);
    const victim = await session(alice);
    await db.smsEvent.create({ data: { id: "sms-1", text: "Kirim 25000, qoldiq 9 999 999", outcome: "unmatched", amount: 25_000 } });
    const topUp = await db.topUpRequest.create({ data: { userId: victim.id, amount: 25_000, uniqueAmount: 25_100, status: "EXPIRED" } });
    return { boss, helper, victim, topUp };
  }

  it("bank xabari matnini faqat ega koʻradi", async () => {
    const { boss, helper, topUp } = await setup();
    expect((await boss.get("/api/admin/payments/unmatched").expect(200)).body[0].text).toContain("qoldiq");
    expect((await helper.get("/api/admin/payments/unmatched").expect(200)).body[0]).toMatchObject({ text: null, amount: 25_000, candidates: [{ id: topUp.id, userName: "Alisa" }] });
  });

  it("qoʻlda tasdiqlash: tushgan summa bir marta qoʻshiladi", async () => {
    const { helper, victim, topUp } = await setup();
    const approve = () => helper.post("/api/admin/payments/unmatched/approve", { eventId: "sms-1", topUpId: topUp.id });
    const results = await Promise.all([approve(), approve()]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await db.user.findUniqueOrThrow({ where: { id: victim.id } })).realBalance).toBe(25_000);
    expect((await db.smsEvent.findUniqueOrThrow({ where: { id: "sms-1" } })).outcome).toBe("paid");
  });

  it("summasi mos kelmaydigan soʻrovga biriktirib boʻlmaydi", async () => {
    const { helper, victim } = await setup();
    const big = await db.topUpRequest.create({ data: { userId: victim.id, amount: 5_000_000 } });
    await helper.post("/api/admin/payments/unmatched/approve", { eventId: "sms-1", topUpId: big.id }).expect(409);
  });
});

describe("bot /start tugmalari", () => {
  const httpsEnv = { ...env, WEB_URL: "https://akadem.test" };
  async function start(person: Person) {
    const tg = telegram(httpsEnv);
    await tg.bot.handleUpdate({ update_id: 1, message: { text: "/start", chat: { id: person.id, type: "private" }, from: person } });
    return tg.calls.find((c) => c.method === "sendMessage")!.body.reply_markup;
  }
  const app = [{ text: "📱 Ilovani ochish", web_app: { url: "https://akadem.test" } }];
  const referral = [{ text: "👥 Referal", web_app: { url: "https://akadem.test/referal" } }];
  const panel = [{ text: "🛠 Admin panelni ochish", web_app: { url: "https://akadem.test/admin" } }];

  it("oddiy foydalanuvchi: faqat ilova", async () => {
    expect(await start(alice)).toEqual({ inline_keyboard: [app, referral] });
  });
  it("asosiy admin: ilova va tagida admin panel", async () => {
    expect(await start(owner)).toEqual({ inline_keyboard: [app, referral, panel] });
  });
  it("kichik admin: qoʻshilgach chiqadi, olib tashlangach yoʻqoladi", async () => {
    expect(await start(sub)).toEqual({ inline_keyboard: [app, referral] });
    const { boss } = await withSub([]);
    expect(await start(sub)).toEqual({ inline_keyboard: [app, referral, panel] });
    await boss.del("/api/admin/admins/2002").expect(200);
    expect(await start(sub)).toEqual({ inline_keyboard: [app, referral] });
  });
});
