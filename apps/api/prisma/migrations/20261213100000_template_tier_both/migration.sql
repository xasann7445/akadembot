-- Oddiy (kodda yozilgan) Standart shablonlar olib tashlandi; git dagi import shablonlari ikkala darajada ("both").
DELETE FROM "Template" WHERE "builtin" = true AND "slug" IN ('zumrad', 'tun', 'qum', 'dengiz', 'grafit', 'anor', 'binafsha', 'oq');
UPDATE "Template" SET "tier" = 'both' WHERE "builtin" = true;
