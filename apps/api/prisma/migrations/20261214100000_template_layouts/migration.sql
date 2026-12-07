-- Shablonlar: tavsif, kategoriya, fayl tahlili va slayd turlari (limitlar bilan).
ALTER TABLE "Template" ADD COLUMN "description" TEXT;
ALTER TABLE "Template" ADD COLUMN "category" TEXT;
ALTER TABLE "Template" ADD COLUMN "analysis" JSONB;

CREATE INDEX "Template_category_idx" ON "Template"("category");

CREATE TABLE "TemplateSlideLayout" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "slideType" TEXT NOT NULL,
    "slideIndex" INTEGER NOT NULL DEFAULT 0,
    "placeholders" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TemplateSlideLayout_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TemplateSlideLayout_templateId_slideType_key" ON "TemplateSlideLayout"("templateId", "slideType");

ALTER TABLE "TemplateSlideLayout" ADD CONSTRAINT "TemplateSlideLayout_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "Template"("id") ON DELETE CASCADE ON UPDATE CASCADE;
