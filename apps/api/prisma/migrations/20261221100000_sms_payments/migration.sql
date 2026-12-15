-- SMS orqali avtomatik tasdiqlanadigan toʻlovlar.
ALTER TYPE "TopUpStatus" ADD VALUE 'EXPIRED';

ALTER TABLE "TopUpRequest" ADD COLUMN "uniqueAmount" INTEGER,
ADD COLUMN "expiresAt" TIMESTAMP(3),
ADD COLUMN "smsId" TEXT,
ADD COLUMN "paidAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "TopUpRequest_smsId_key" ON "TopUpRequest"("smsId");

-- Noyob summa faqat kutilayotgan (PENDING) toʻlovlar orasida takrorlanmaydi (poyga holatida ham bazada kafolat).
CREATE UNIQUE INDEX "TopUpRequest_uniqueAmount_pending_key" ON "TopUpRequest"("uniqueAmount") WHERE "status" = 'PENDING' AND "uniqueAmount" IS NOT NULL;

CREATE TABLE "SmsEvent" (
    "id" TEXT NOT NULL,
    "sender" TEXT,
    "text" TEXT NOT NULL,
    "amount" INTEGER,
    "outcome" TEXT NOT NULL,
    "topUpId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SmsEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SmsEvent_createdAt_idx" ON "SmsEvent"("createdAt");
