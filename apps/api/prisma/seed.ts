import { PrismaClient } from "@prisma/client";
import { DEFAULT_SETTINGS } from "@akadembot/shared";

const prisma = new PrismaClient();

// Mavjud qiymatlarga tegmaydi: admin oʻzgartirgan narxlar saqlanib qoladi.
for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
  await prisma.setting.upsert({ where: { key }, create: { key, value }, update: {} });
}
await prisma.$disconnect();
console.log("Boshlangʻich sozlamalar yozildi.");
