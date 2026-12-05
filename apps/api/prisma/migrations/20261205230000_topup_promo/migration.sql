-- CreateEnum
CREATE TYPE "PromoKind" AS ENUM ('AMOUNT', 'PERCENT');

ALTER TABLE "PromoCode" ADD COLUMN "kind" "PromoKind" NOT NULL DEFAULT 'AMOUNT';
ALTER TABLE "PromoRedemption" ADD COLUMN "appliedAt" TIMESTAMP(3);
ALTER TABLE "TopUpRequest" ADD COLUMN "receiptHash" TEXT;
