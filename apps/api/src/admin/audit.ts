import type { Prisma, PrismaClient } from "@prisma/client";

type Client = PrismaClient | Prisma.TransactionClient;

/** Har bir oʻzgartiruvchi admin harakati shu yerga yoziladi. */
export const audit = (db: Client, adminId: string, action: string, target: string | null, details: Prisma.InputJsonObject = {}) =>
  db.auditLog.create({ data: { adminId, action, target, details } });
