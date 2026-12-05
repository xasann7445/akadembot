import { PrismaClient } from "@prisma/client";

export const prisma = new PrismaClient({
  // Yuk ostida tranzaksiya boʻsh ulanishni biroz uzoqroq kutsin.
  transactionOptions: { maxWait: 10_000, timeout: 15_000 },
});
export type Db = PrismaClient;
