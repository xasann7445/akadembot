import { loadEnv } from "./env.js";
import { prisma } from "./db.js";
import { createApp, makeReader } from "./app.js";
import { createProvider } from "./ai/index.js";
import { generationAvailable } from "./ai/availability.js";
import { startWorker } from "./jobs/worker.js";
import { createTemplates } from "./templates/service.js";
import { expireStale } from "./billing/sms-payments.js";
import { createBot } from "./telegram/bot.js";
import { applyCard } from "./billing/card.js";
import { createStorage } from "./files/storage.js";
import { createAnnouncements } from "./announcements/service.js";
import { telegramTransport } from "./announcements/transport.js";

const env = loadEnv();
const ai = createProvider(env);
await applyCard(prisma, env);
// Development rejimida test kirish ochiq, shuning uchun tarmoqqa chiqmaymiz.
const host = env.NODE_ENV === "development" ? "127.0.0.1" : "::"; // IPv4 va IPv6 (Railway ichki tarmogʻi)

if (!generationAvailable(env, ai)) {
  console.warn("DIQQAT: AI sozlanmagan, yangi ishlar qabul qilinmaydi. AI_PROVIDER va kalitni sozlang.");
}
// Server qayta ishga tushganda yarim qolgan shablon importlari davom ettiriladi.
void createTemplates(prisma, env).resume().catch((error) => console.error("templates resume:", (error as Error).message));
const bot = createBot(prisma, env);
// SMS toʻlovlari: muddati oʻtganlar "expired" boʻladi (qolganini soʻrovlar ham lazy tozalaydi).
setInterval(() => void expireStale(prisma).catch((e: Error) => console.error("expire:", e.name)), 60_000).unref();
if (bot && env.TELEGRAM_BOT_POLLING) bot.startPolling();
// Karta xabarlarini oʻqiydigan Telegram akkaunt (admin paneldan ulangan boʻlsa) tinglashni boshlaydi.
const reader = makeReader(prisma, env, bot);
void reader.start().catch((e: Error) => console.error("tg reader:", e.name));
// Eʼlonlarni botdan yuborish/oʻchirish (fon ishchisi); qayta ishga tushsa qolgan joyidan davom etadi.
const announcements = createAnnouncements(prisma, bot ? telegramTransport(bot.telegramCall) : null, { storage: createStorage(env.FILES_DIR) });
announcements.start();
const worker = env.WORKER_ENABLED
  ? startWorker({
      db: prisma,
      env,
      ai,
      // Tayyor fayl Telegramga ham boradi (hisob bogʻlangan va /start bosilgan boʻlsa).
      onDone: async (job) => {
        await bot?.sendJob(job);
        // Admin kanaliga hisobot (xatosi ishni buzmaydi)
        await bot?.logChannel.logJob(job).catch((e: Error) => console.error("log kanali:", e.message));
      },
    })
  : null;

createApp(prisma, env, { ai, bot, reader, announcements, onJobCreated: () => worker?.wake() }).listen(env.PORT, host, () => {
  console.log(`API: http://localhost:${env.PORT} (${env.NODE_ENV}, AI: ${ai.id})`);
});
