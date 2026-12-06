CREATE TABLE "Template" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tier" TEXT NOT NULL DEFAULT 'premium',
    "status" TEXT NOT NULL DEFAULT 'processing',
    "error" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "builtin" BOOLEAN NOT NULL DEFAULT false,
    "theme" JSONB,
    "source" TEXT,
    "license" TEXT,
    "author" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,
    "sourcePath" TEXT,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Template_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Template_slug_key" ON "Template"("slug");
CREATE INDEX "Template_tier_position_idx" ON "Template"("tier", "position");
