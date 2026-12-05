import { loadEnv } from "./env.js";
import { prisma } from "./db.js";
import { createApp } from "./app.js";

const env = loadEnv();
// Development rejimida test kirish ochiq, shuning uchun tarmoqqa chiqmaymiz.
const host = env.NODE_ENV === "development" ? "127.0.0.1" : "0.0.0.0";

createApp(prisma, env).listen(env.PORT, host, () => {
  console.log(`API: http://localhost:${env.PORT} (${env.NODE_ENV})`);
});
