-- AlterTable
ALTER TABLE "LoginToken" ADD COLUMN "completeHash" TEXT,
ADD COLUMN "completeUsed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "chatId" TEXT,
ADD COLUMN "messageId" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "LoginToken_completeHash_key" ON "LoginToken"("completeHash");
