-- CreateTable
CREATE TABLE "BotUser" (
    "telegramId" TEXT NOT NULL,
    "referrerId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BotUser_pkey" PRIMARY KEY ("telegramId")
);
