-- AlterTable
ALTER TABLE "TopUpRequest" ADD COLUMN "reviewedBy" TEXT;

-- CreateTable
CREATE TABLE "TopUpMessage" (
    "id" TEXT NOT NULL,
    "topUpId" TEXT NOT NULL,
    "chatId" TEXT NOT NULL,
    "messageId" INTEGER NOT NULL,
    "caption" TEXT NOT NULL,
    "media" BOOLEAN NOT NULL,

    CONSTRAINT "TopUpMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TopUpPrompt" (
    "adminTelegramId" TEXT NOT NULL,
    "topUpId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TopUpPrompt_pkey" PRIMARY KEY ("adminTelegramId")
);

-- CreateIndex
CREATE UNIQUE INDEX "TopUpMessage_chatId_messageId_key" ON "TopUpMessage"("chatId", "messageId");

-- CreateIndex
CREATE INDEX "TopUpMessage_topUpId_idx" ON "TopUpMessage"("topUpId");

-- AddForeignKey
ALTER TABLE "TopUpMessage" ADD CONSTRAINT "TopUpMessage_topUpId_fkey" FOREIGN KEY ("topUpId") REFERENCES "TopUpRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
