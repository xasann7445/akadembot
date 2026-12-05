import { execSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";
import { ADMIN_URL, TEST_URL } from "./db-url.js";

export default async function setup() {
  const admin = new PrismaClient({ datasourceUrl: ADMIN_URL });
  const found = await admin.$queryRaw<unknown[]>`SELECT 1 FROM pg_database WHERE datname = 'akadembot_test'`;
  if (found.length === 0) await admin.$executeRawUnsafe("CREATE DATABASE akadembot_test");
  await admin.$disconnect();
  execSync("npx prisma migrate deploy", { env: { ...process.env, DATABASE_URL: TEST_URL }, stdio: "pipe" });
}
