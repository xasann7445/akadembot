import type { Prisma, PrismaClient } from "@prisma/client";
import { DEFAULT_SETTINGS, type SettingKey } from "@akadembot/shared";

export async function getSetting(
  db: PrismaClient | Prisma.TransactionClient,
  key: SettingKey,
): Promise<number> {
  const row = await db.setting.findUnique({ where: { key } });
  return row?.value ?? DEFAULT_SETTINGS[key];
}
