import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

// Dev serverlar bilan toʻqnashmaslik uchun alohida portlar va baza.
const WEB = "http://localhost:3200";
const API_PORT = "4200";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  reporter: [["list"]],
  use: { baseURL: WEB, ...devices["Desktop Chrome"], locale: "uz-UZ", trace: "retain-on-failure" },
  webServer: [
    {
      command: "npm run build -w @akadembot/shared && npm run build -w @akadembot/api && node e2e/start-api.mjs",
      url: `http://127.0.0.1:${API_PORT}/api/health`,
      timeout: 240_000,
      env: {
        NODE_ENV: "development",
        PORT: API_PORT,
        WEB_URL: WEB,
        DATABASE_URL: "postgresql://akadem:akadem_local@localhost:5439/akadembot_e2e",
        AI_PROVIDER: "mock",
        // Soxta token: bot polling yoqilmagan, faqat havola yasaladi.
        TELEGRAM_BOT_TOKEN: "123456:e2e-token",
        TELEGRAM_BOT_USERNAME: "akadem_e2e_bot",
        TELEGRAM_BOT_POLLING: "false",
        // Majburiy obuna testi shu portda soxta Bot API ochadi; boshqa testlarda u yopiq.
        TELEGRAM_API_URL: "http://127.0.0.1:4299",
        // Lokal .env dagi haqiqiy admin ID si test adminini yopib qoʻymasin.
        ADMIN_TELEGRAM_IDS: "",
        ADMIN_TELEGRAM_ID: "",
        OWNER_TELEGRAM_ID: "",
        AI_MOCK_DELAY_MS: "30",
        FILES_DIR: path.resolve("test-results/files"),
        CARD_NUMBER: "8600 1234 5678 9012",
        CARD_HOLDER: "AKADEMBOT TEST",
        SMS_WEBHOOK_SECRET: "e2e-sms-secret-0123456789abcdef",
      },
    },
    {
      command: "npm run build -w @akadembot/web && npm run start -w @akadembot/web -- -p 3200",
      url: `${WEB}/login`,
      timeout: 300_000,
      // SITE_URL: www/http yoʻnaltirish testi (e2e/site.spec.ts) shu domen uchun ishlaydi.
      env: { API_URL: `http://127.0.0.1:${API_PORT}`, SITE_URL: "https://akadem.example" },
    },
  ],
});
