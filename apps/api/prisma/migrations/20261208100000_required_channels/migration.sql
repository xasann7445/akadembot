-- CreateTable
CREATE TABLE "RequiredChannel" (
    "id" TEXT NOT NULL,
    "chatId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "username" TEXT,
    "inviteLink" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "alertedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RequiredChannel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChannelSeen" (
    "channelId" TEXT NOT NULL,
    "telegramId" TEXT NOT NULL,
    "joinedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChannelSeen_pkey" PRIMARY KEY ("channelId","telegramId")
);

-- CreateIndex
CREATE UNIQUE INDEX "RequiredChannel_chatId_key" ON "RequiredChannel"("chatId");

-- CreateIndex
CREATE INDEX "RequiredChannel_active_position_idx" ON "RequiredChannel"("active", "position");

-- AddForeignKey
ALTER TABLE "ChannelSeen" ADD CONSTRAINT "ChannelSeen_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "RequiredChannel"("id") ON DELETE CASCADE ON UPDATE CASCADE;
