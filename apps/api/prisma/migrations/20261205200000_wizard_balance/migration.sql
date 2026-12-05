-- CreateEnum
CREATE TYPE "ChargeState" AS ENUM ('HELD', 'CAPTURED', 'REFUNDED');

-- AlterTable
ALTER TABLE "ApiUsage" ADD COLUMN     "provider" TEXT NOT NULL DEFAULT 'mock',
ADD COLUMN     "service" TEXT;

-- AlterTable
ALTER TABLE "Job" ADD COLUMN     "chargeState" "ChargeState" NOT NULL DEFAULT 'HELD',
ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "requestKey" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Job_userId_requestKey_key" ON "Job"("userId", "requestKey");


