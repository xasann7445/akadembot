ALTER TABLE "RequiredChannel" ADD COLUMN "lastAlertAt" TIMESTAMP(3);

-- Kanal qoʻshilgan, lekin yoqish kalitiga hech qachon tegilmagan boʻlsa, majburiy obuna yoqiladi.
-- Admin ataylab oʻchirgan (value = 0) holatga tegilmaydi.
INSERT INTO "Setting" ("key", "value", "updatedAt")
SELECT 'sub.enabled', 1, CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM "RequiredChannel" WHERE "active")
ON CONFLICT ("key") DO NOTHING;
