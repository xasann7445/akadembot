import type { Prisma, PrismaClient } from "@prisma/client";
import { DEFAULT_SETTINGS, SETTING_KEYS, type SettingKey, type Settings } from "@akadembot/shared";

type Client = PrismaClient | Prisma.TransactionClient;

export async function getSetting(db: Client, key: SettingKey): Promise<number> {
  const row = await db.setting.findUnique({ where: { key } });
  return row?.value ?? DEFAULT_SETTINGS[key];
}

export async function getSettings(db: Client): Promise<Settings> {
  const rows = await db.setting.findMany({ where: { key: { in: SETTING_KEYS } } });
  const stored = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return { ...DEFAULT_SETTINGS, ...stored };
}
