-- Referat va mustaqil ish: asosiy narx 4 000 soʻm (admin oldin saqlagan boʻlsa ham yangilanadi).
INSERT INTO "Setting" ("key", "value", "updatedAt") VALUES ('price.referat.base', 4000, now())
ON CONFLICT ("key") DO UPDATE SET "value" = 4000, "updatedAt" = now();
