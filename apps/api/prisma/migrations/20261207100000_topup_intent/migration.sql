-- CreateTable
CREATE TABLE "TopUpIntent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "telegramId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "topUpId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TopUpIntent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TopUpIntent_codeHash_key" ON "TopUpIntent"("codeHash");

-- CreateIndex
CREATE UNIQUE INDEX "TopUpIntent_topUpId_key" ON "TopUpIntent"("topUpId");

-- CreateIndex
CREATE INDEX "TopUpIntent_userId_createdAt_idx" ON "TopUpIntent"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "TopUpIntent_telegramId_usedAt_idx" ON "TopUpIntent"("telegramId", "usedAt");

-- AddForeignKey
ALTER TABLE "TopUpIntent" ADD CONSTRAINT "TopUpIntent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TopUpIntent" ADD CONSTRAINT "TopUpIntent_topUpId_fkey" FOREIGN KEY ("topUpId") REFERENCES "TopUpRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;
