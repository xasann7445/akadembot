-- Admin rollari: bitta asosiy admin (OWNER) va ruxsatli kichik adminlar (ADMIN).
CREATE TYPE "AdminRole" AS ENUM ('OWNER', 'ADMIN');

CREATE TABLE "AdminMember" (
    "telegramId" TEXT NOT NULL,
    "role" "AdminRole" NOT NULL DEFAULT 'ADMIN',
    "permissions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "addedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminMember_pkey" PRIMARY KEY ("telegramId")
);

-- Asosiy admin bittadan ortiq boʻla olmaydi.
CREATE UNIQUE INDEX "AdminMember_single_owner" ON "AdminMember" ("role") WHERE "role" = 'OWNER';

-- Admin paneldan oʻzgartiriladigan karta (yoʻq boʻlsa env dagi CARD_NUMBER/CARD_HOLDER ishlaydi).
CREATE TABLE "CardSetting" (
    "id" TEXT NOT NULL DEFAULT 'main',
    "number" TEXT NOT NULL,
    "holder" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CardSetting_pkey" PRIMARY KEY ("id")
);

-- Foydalanuvchi qidiruvi (ILIKE '%…%') uchun trigram indekslar va sahifalash uchun tartib indeksi.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX "User_name_trgm" ON "User" USING gin ("name" gin_trgm_ops);
CREATE INDEX "AuthAccount_username_trgm" ON "AuthAccount" USING gin ("username" gin_trgm_ops);
CREATE INDEX "AuthAccount_providerUserId_trgm" ON "AuthAccount" USING gin ("providerUserId" gin_trgm_ops);
CREATE INDEX "User_createdAt_idx" ON "User" ("createdAt");
