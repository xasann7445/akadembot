import { loadEnv } from "./env.js";
import { prisma } from "./db.js";
import { createApp } from "./app.js";
import { createProvider } from "./ai/index.js";
import { startWorker } from "./jobs/worker.js";

const env = loadEnv();
const ai = createProvider(env);
// Development rejimida test kirish ochiq, shuning uchun tarmoqqa chiqmaymiz.
const host = env.NODE_ENV === "development" ? "127.0.0.1" : "0.0.0.0";

const worker = env.WORKER_ENABLED ? startWorker({ db: prisma, env, ai }) : null;

createApp(prisma, env, { ai, onJobCreated: () => worker?.wake() }).listen(env.PORT, host, () => {
  console.log(`API: http://localhost:${env.PORT} (${env.NODE_ENV}, AI: ${ai.id})`);
});
