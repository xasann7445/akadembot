-- Taqdimot bitta tur: Standart/Premium boʻlinishi yoʻq. Faqat maʼlumot koʻchiriladi, ustunlar oʻchirilmaydi
-- ("Template"."tier" va "Template"."builtin" endi ishlatilmaydi).

-- Narx: hozirgi Standart narxi yagona narx boʻladi (admin oʻzgartirgan boʻlsa shu qiymat).
INSERT INTO "Setting" ("key", "value", "updatedAt")
SELECT 'price.presentation', "value", CURRENT_TIMESTAMP FROM "Setting" WHERE "key" = 'price.presentation.standard'
ON CONFLICT ("key") DO NOTHING;

-- AI modeli va qoʻshimcha koʻrsatmalar: Standart sozlamasi yagona taqdimot sozlamasi boʻladi.
INSERT INTO "Setting" ("key", "value", "updatedAt")
SELECT 'ai.model.presentation', "value", CURRENT_TIMESTAMP FROM "Setting" WHERE "key" = 'ai.model.presentation_standard'
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "AiInstruction" ("slot", "text", "updatedAt")
SELECT 'presentation', "text", CURRENT_TIMESTAMP FROM "AiInstruction" WHERE "slot" = 'presentation_standard'
ON CONFLICT ("slot") DO NOTHING;

-- Git dagi 17 ta ichki shablon olib tashlandi: shablonlar faqat admin paneldan qoʻshiladi.
-- Ular bilan yaratilgan eski taqdimotlar (fayl va natija) "Job" jadvalida qoladi.
DELETE FROM "Template" WHERE "builtin" = true;
