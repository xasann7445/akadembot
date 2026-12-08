import { loadEnv } from "./env.js";
import { prisma } from "./db.js";
import { createApp } from "./app.js";
import { createProvider } from "./ai/index.js";
import { generationAvailable } from "./ai/availability.js";
import { startWorker } from "./jobs/worker.js";
import { ensureBuiltins } from "./templates/themes.js";
import { createTemplates } from "./templates/service.js";
import { createBot } from "./telegram/bot.js";

const env = loadEnv();
const ai = createProvider(env);
// Development rejimida test kirish ochiq, shuning uchun tarmoqqa chiqmaymiz.
const host = env.NODE_ENV === "development" ? "127.0.0.1" : "::"; // IPv4 va IPv6 (Railway ichki tarmogʻi)

if (!generationAvailable(env, ai)) {
  console.warn("DIQQAT: AI sozlanmagan, yangi ishlar qabul qilinmaydi. AI_PROVIDER va kalitni sozlang.");
}
// Server qayta ishga tushganda yarim qolgan shablon importlari davom ettiriladi.
void createTemplates(prisma, env).resume().catch((error) => console.error("templates resume:", (error as Error).message));
// Mavjud shablonlar slayd turlari va limitlar bilan yangi tizimga koʻchiriladi.
void ensureBuiltins(prisma).catch((error) => console.error("templates sync:", (error as Error).message));
const bot = createBot(prisma, env);
if (bot && env.TELEGRAM_BOT_POLLING) bot.startPolling();
const worker = env.WORKER_ENABLED
  ? startWorker({
      db: prisma,
      env,
      ai,
      // Tayyor fayl Telegramga ham boradi (hisob bogʻlangan va /start bosilgan boʻlsa).
      onDone: async (job) => {
        await bot?.sendJob(job);
      },
    })
  : null;

createApp(prisma, env, { ai, bot, onJobCreated: () => worker?.wake() }).listen(env.PORT, host, () => {
  console.log(`API: http://localhost:${env.PORT} (${env.NODE_ENV}, AI: ${ai.id})`);
});
