// E2E uchun API: alohida bazani yaratadi, tozalaydi va serverni ishga tushiradi.
import { execSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

const adminUrl = "postgresql://akadem:akadem_local@localhost:5439/akadembot";

const admin = new PrismaClient({ datasourceUrl: adminUrl });
const found = await admin.$queryRaw`SELECT 1 FROM pg_database WHERE datname = 'akadembot_e2e'`;
if (found.length === 0) await admin.$executeRawUnsafe("CREATE DATABASE akadembot_e2e");
await admin.$disconnect();

execSync("npx prisma migrate deploy", { cwd: "apps/api", env: process.env, stdio: "inherit" });

const db = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL });
const tables = await db.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
await db.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} CASCADE`);
await db.$disconnect();

await import("../apps/api/dist/index.js");

// Ichki shablonlar yoʻq: admin yuklagandek bitta kichik test shabloni qoʻshiladi va yoqiladi
// (ilova seed i emas, faqat e2e muhiti). Shablonsiz holat API testlarida tekshiriladi.
const { readFileSync } = await import("node:fs");
const { loadEnv } = await import("../apps/api/dist/env.js");
const { prisma } = await import("../apps/api/dist/db.js");
const { createTemplates } = await import("../apps/api/dist/templates/service.js");
const templates = createTemplates(prisma, loadEnv());
const row = await templates.upload({ file: readFileSync("e2e/fixtures/template.pptx"), filename: "sinov.pptx", name: "Sinov dizayni", category: "science", adminId: "e2e" });
await templates.idle();
await prisma.template.update({ where: { id: row.id }, data: { enabled: true } });
// Shablonni almashtirish testi uchun ikkinchi shablon
const second = await templates.upload({ file: readFileSync("e2e/fixtures/template.pptx"), filename: "ikkinchi.pptx", name: "Ikkinchi dizayn", category: "minimal", adminId: "e2e" });
await templates.idle();
await prisma.template.update({ where: { id: second.id }, data: { enabled: true } });
console.log("e2e: test shabloni tayyor");
