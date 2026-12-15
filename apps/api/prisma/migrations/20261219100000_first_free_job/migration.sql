-- "Birinchi ish bepul": roʻyxatdan oʻtish bonusi oʻrniga.
ALTER TABLE "User" ADD COLUMN "freeUsed" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Job" ADD COLUMN "free" BOOLEAN NOT NULL DEFAULT false;

-- Hozirgi foydalanuvchilar: ish yaratib boʻlganlarda huquq ishlatilgan, yaratmaganlarda ochiq qoladi.
UPDATE "User" SET "freeUsed" = true WHERE EXISTS (SELECT 1 FROM "Job" WHERE "Job"."userId" = "User"."id");

-- Roʻyxatdan oʻtish bonusi va uning bir martalik banneri olib tashlandi (balanslarga tegilmaydi).
ALTER TABLE "User" DROP COLUMN "bonusBannerSeenAt";
DELETE FROM "Setting" WHERE "key" = 'signup.bonus';
