-- Admin kanali: tayyor ishlar haqida xabar yuboriladigan Telegram kanal.
CREATE TABLE "LogChannel" (
    "id" TEXT NOT NULL DEFAULT 'main',
    "chatId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LogChannel_pkey" PRIMARY KEY ("id")
);
