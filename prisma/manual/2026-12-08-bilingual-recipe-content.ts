/**
 * One-off: turns the single-language recipe content into the bilingual shape (recipes management
 * refactor, phase 3). Every text (`"mąki"`) becomes `{ pl: "mąki" }` or `{ en: "flour" }`, by the
 * recipe's language guessed from Polish letters (ą ć ę ł ń ó ś ź ż). The report lists each guess.
 *
 *   npx tsx prisma/manual/2026-12-08-bilingual-recipe-content.ts           # dry run: report only
 *   npx tsx prisma/manual/2026-12-08-bilingual-recipe-content.ts --write   # report and save
 *
 * Recipes already in the bilingual shape are skipped, so it is safe to run again. Uses DIRECT_URL
 * (or DATABASE_URL) from .env. The site reads both shapes, so it can run before or after deploying.
 */
import 'dotenv/config'
import pg from 'pg'
import { localizeLegacyContent, readLegacyContent } from '../../src/features/recipes/content/legacy'
import {
  ingredientGroupsSchema,
  instructionGroupsSchema,
} from '../../src/features/recipes/content/schema'

type Row = {
  id: number
  title: string
  ingredient_groups: unknown
  instruction_groups: unknown
}

const write = process.argv.includes('--write')

/** The first few texts of the recipe, so the report shows why the language was guessed */
function sample(texts: (string | undefined)[]) {
  const joined = texts.filter(Boolean).join(' · ')
  return joined.length > 90 ? `${joined.slice(0, 90)}…` : joined
}

async function main() {
  const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL
  if (!connectionString) throw new Error('Set DIRECT_URL or DATABASE_URL')

  const client = new pg.Client({ connectionString })
  await client.connect()

  try {
    const { rows } = await client.query<Row>(
      'SELECT id, title, ingredient_groups, instruction_groups FROM recipes ORDER BY id'
    )

    const counts = { en: 0, pl: 0, skipped: 0, failed: 0 }

    for (const row of rows) {
      const stored = {
        ingredientGroups: row.ingredient_groups,
        instructionGroups: row.instruction_groups,
      }
      const header = `#${row.id} ${row.title}`

      const isBilingual =
        ingredientGroupsSchema.safeParse(stored.ingredientGroups).success &&
        instructionGroupsSchema.safeParse(stored.instructionGroups).success
      const legacy = readLegacyContent(stored)

      // Empty content parses as both shapes: nothing to convert
      if (isBilingual) {
        console.log(`${header}\n  skipped: already bilingual (or empty)`)
        counts.skipped++
        continue
      }

      if (!legacy) {
        console.log(`${header}\n  ✗ content matches neither shape, not changed`)
        counts.failed++
        continue
      }

      const { ingredientGroups, instructionGroups, lang } = localizeLegacyContent(
        legacy.ingredientGroups,
        legacy.instructionGroups
      )

      const texts = [
        ...legacy.ingredientGroups.flatMap((group) => group.items.map((item) => item.name)),
        ...legacy.instructionGroups.flatMap((group) => group.steps),
      ]
      console.log(`${header}\n  ${lang === 'pl' ? 'PL' : 'EN'}  ${sample(texts)}`)

      if (write) {
        await client.query(
          `UPDATE recipes SET ingredient_groups = $1::jsonb, instruction_groups = $2::jsonb
           WHERE id = $3`,
          [JSON.stringify(ingredientGroups), JSON.stringify(instructionGroups), row.id]
        )
      }
      counts[lang]++
    }

    console.log(
      `\n${write ? 'Saved' : 'Dry run, would save'}: ${counts.pl} Polish, ${counts.en} English.` +
        ` Skipped: ${counts.skipped}. Failed: ${counts.failed}.`
    )
    if (!write) console.log('Check the guesses above, then run again with --write to save.')
  } finally {
    await client.end()
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
