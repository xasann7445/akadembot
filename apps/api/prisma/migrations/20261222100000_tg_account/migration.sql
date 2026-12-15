-- Karta xabarlarini oʻqiydigan Telegram akkaunt (sessiya AES-256-GCM bilan shifrlangan holda).
CREATE TABLE "TgAccount" (
    "id" TEXT NOT NULL DEFAULT 'main',
    "phoneLast4" TEXT NOT NULL,
    "sessionEnc" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'connected',
    "connectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastMessageAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TgAccount_pkey" PRIMARY KEY ("id")
);
