-- Eʼlonlarni botga ulash. Faqat qoʻshuvchi: mavjud jadvallar va maʼlumotlar oʻchirilmaydi.
CREATE TYPE "AnnouncementStatus" AS ENUM ('DRAFT', 'SENDING', 'SENT', 'DELETING', 'DELETED');
CREATE TYPE "DeliveryStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'BLOCKED', 'CANCELLED', 'DELETED', 'GONE', 'UNDELETABLE');

ALTER TABLE "Announcement"
  ADD COLUMN "imageUrl" TEXT,
  ADD COLUMN "photoFileId" TEXT,
  ADD COLUMN "buttonText" TEXT,
  ADD COLUMN "buttonUrl" TEXT,
  ADD COLUMN "buttonKind" TEXT,
  ADD COLUMN "status" "AnnouncementStatus" NOT NULL DEFAULT 'DRAFT',
  ADD COLUMN "createdById" TEXT,
  ADD COLUMN "startedAt" TIMESTAMP(3),
  ADD COLUMN "finishedAt" TIMESTAMP(3),
  ADD COLUMN "deletedAt" TIMESTAMP(3);
-- Eski eʼlonlar ilova ichida allaqachon yuborilgan.
UPDATE "Announcement" SET "status" = 'SENT', "startedAt" = "createdAt", "finishedAt" = "createdAt";
CREATE INDEX "Announcement_status_idx" ON "Announcement"("status");

ALTER TABLE "Notification" ADD COLUMN "announcementId" TEXT;
CREATE INDEX "Notification_announcementId_idx" ON "Notification"("announcementId");
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_announcementId_fkey" FOREIGN KEY ("announcementId") REFERENCES "Announcement"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "AuthAccount" ADD COLUMN "botBlockedAt" TIMESTAMP(3);

CREATE TABLE "AnnouncementDelivery" (
    "id" TEXT NOT NULL,
    "announcementId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "chatId" TEXT NOT NULL,
    "messageId" INTEGER,
    "status" "DeliveryStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "sentAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    "error" TEXT,

    CONSTRAINT "AnnouncementDelivery_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AnnouncementDelivery_announcementId_userId_key" ON "AnnouncementDelivery"("announcementId", "userId");
CREATE INDEX "AnnouncementDelivery_announcementId_status_idx" ON "AnnouncementDelivery"("announcementId", "status");
ALTER TABLE "AnnouncementDelivery" ADD CONSTRAINT "AnnouncementDelivery_announcementId_fkey" FOREIGN KEY ("announcementId") REFERENCES "Announcement"("id") ON DELETE CASCADE ON UPDATE CASCADE;
