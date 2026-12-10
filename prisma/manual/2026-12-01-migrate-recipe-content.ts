/**
 * One-off: fills `ingredient_groups` / `instruction_groups` from the old Tiptap `ingredients` /
 * `instruction` columns (recipes management refactor, phase 2). Run after
 * `2026-12-01-structured-recipe-content.sql`.
 *
 *   npx tsx prisma/manual/2026-12-01-migrate-recipe-content.ts           # dry run: report only
 *   npx tsx prisma/manual/2026-12-01-migrate-recipe-content.ts --write   # report and save
 *
 * Recipes that already have structured content (e.g. edited in the new form) are skipped unless
 * `--force` is passed. `servings` is left null. Uses DIRECT_URL (or DATABASE_URL) from .env.
 */
import 'dotenv/config'
import pg from 'pg'
import { formatQuantity } from '../../src/features/recipes/content/format'
import {
  guessContentLang,
  legacyIngredientGroupsSchema as ingredientGroupsSchema,
  legacyInstructionGroupsSchema as instructionGroupsSchema,
} from '../../src/features/recipes/content/legacy'
import { convertIngredients, convertInstructions } from './tiptap-to-groups'

type Row = {
  id: number
  title: string
  ingredients: unknown
  instruction: unknown
  ingredient_groups: unknown[]
  instruction_groups: unknown[]
}

const write = process.argv.includes('--write')
const force = process.argv.includes('--force')

async function main() {
  const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL
  if (!connectionString) throw new Error('Set DIRECT_URL or DATABASE_URL')

  const client = new pg.Client({ connectionString })
  await client.connect()

  try {
    const { rows } = await client.query<Row>(
      `SELECT id, title, ingredients, instruction, ingredient_groups, instruction_groups
       FROM recipes ORDER BY id`
    )

    let converted = 0
    let skipped = 0
    let failed = 0

    for (const row of rows) {
      const header = `\n#${row.id} ${row.title}`

      if (!force && (row.ingredient_groups.length > 0 || row.instruction_groups.length > 0)) {
        console.log(`${header}\n  skipped: already has structured content (--force to redo)`)
        skipped++
        continue
      }

      const { ingredientGroups, warnings: ingredientWarnings } = convertIngredients(row.ingredients)
      const { instructionGroups, warnings: instructionWarnings } = convertInstructions(
        row.instruction
      )

      const ingredientsCheck = ingredientGroupsSchema.safeParse(ingredientGroups)
      const instructionsCheck = instructionGroupsSchema.safeParse(instructionGroups)

      const lang = guessContentLang(ingredientGroups, instructionGroups)

      console.log(`${header} (units in ${lang === 'pl' ? 'Polish' : 'English'})`)
      console.log('  Ingredients:')
      for (const group of ingredientGroups) {
        console.log(`    [${group.title ?? 'untitled'}]`)
        for (const item of group.items) {
          const quantity = formatQuantity(item.amount, item.unit, lang) || '–'
          const flag = item.amount === undefined && /\d/.test(item.name) ? '  ⚠ check amount' : ''
          console.log(
            `      ${quantity.padEnd(16)} | ${item.name}${item.note ? ` | (${item.note})` : ''}${flag}`
          )
        }
      }
      console.log('  Steps:')
      for (const group of instructionGroups) {
        console.log(`    [${group.title ?? 'untitled'}]`)
        group.steps.forEach((step, index) => {
          const flat = step.replace(/\n/g, ' ⏎ ')
          const short = flat.length > 100 ? `${flat.slice(0, 100)}…` : flat
          console.log(`      ${index + 1}. ${short}`)
        })
      }

      const warnings = [
        ...ingredientWarnings,
        ...instructionWarnings,
        ...(ingredientGroups.length ? [] : ['No ingredients found']),
        ...(instructionGroups.length ? [] : ['No steps found']),
      ]
      for (const warning of warnings) console.log(`  ⚠ ${warning}`)

      if (!ingredientsCheck.success || !instructionsCheck.success) {
        console.log('  ✗ Invalid result, not saved:')
        console.log(ingredientsCheck.error ?? instructionsCheck.error)
        failed++
        continue
      }

      if (write) {
        await client.query(
          `UPDATE recipes SET ingredient_groups = $1::jsonb, instruction_groups = $2::jsonb
           WHERE id = $3`,
          [JSON.stringify(ingredientGroups), JSON.stringify(instructionGroups), row.id]
        )
      }
      converted++
    }

    console.log(
      `\n${write ? 'Saved' : 'Dry run, would save'}: ${converted}. Skipped: ${skipped}. Failed: ${failed}.`
    )
    if (!write) console.log('Run again with --write to save.')
    if (write && converted) {
      console.log(
        'Recipe pages are statically cached: deploy after this, so they build with the new content.'
      )
    }
  } finally {
    await client.end()
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
