-- Shablon: har-tur limitlar oʻrniga bitta dizayn sozlamasi (ranglar, xavfsiz hudud, fon slaydlari).
ALTER TABLE "Template" ADD COLUMN "design" JSONB;

-- Admin qoʻlda tanlagan titul/kontent namuna slaydlari saqlanib qoladi.
UPDATE "Template" t SET "design" = jsonb_strip_nulls(jsonb_build_object(
  'coverSlide', (SELECT l."slideIndex" FROM "TemplateSlideLayout" l WHERE l."templateId" = t."id" AND l."slideType" = 'title'),
  'contentSlide', (SELECT l."slideIndex" FROM "TemplateSlideLayout" l WHERE l."templateId" = t."id" AND l."slideType" = 'content')
))
WHERE EXISTS (SELECT 1 FROM "TemplateSlideLayout" l WHERE l."templateId" = t."id" AND l."slideType" IN ('title', 'content'));

DROP TABLE "TemplateSlideLayout";
