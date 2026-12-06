ALTER TABLE "User" ADD COLUMN "bonusBannerSeenAt" TIMESTAMP(3);

-- Allaqachon ish yaratganlar bannerni qayta koʻrmasin.
UPDATE "User" SET "bonusBannerSeenAt" = CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM "Job" WHERE "Job"."userId" = "User"."id");
