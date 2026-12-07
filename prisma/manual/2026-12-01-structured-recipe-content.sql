-- Recipes management refactor, phase 2: structured ingredients/steps and servings (additive).
--
-- The old Tiptap columns (`ingredients`, `instruction`) stay until the converted content has been
-- checked; a later file drops them.
--
-- Afterwards `npm run db:push` should report that the database is already in sync. Then fill the new
-- columns with `npx tsx prisma/manual/2026-12-01-migrate-recipe-content.ts` (see that file).

BEGIN;

ALTER TABLE "recipes"
  ADD COLUMN "ingredient_groups" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN "instruction_groups" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN "servings" INTEGER;

COMMIT;
