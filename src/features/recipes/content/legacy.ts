import { z } from 'zod'
import type { IngredientGroup, InstructionGroup, LocalizedText } from './schema'
import { UNIT_CODES, type ContentLang } from './units'

/*
 * The single-language content shape from before the bilingual migration, where every text was a
 * plain string. Read by `readRecipeContent` until `2026-12-08-bilingual-recipe-content.ts` has run,
 * and by the one-off migration scripts. Delete once the data is migrated and those scripts are gone.
 */

const legacyTextSchema = z.string().trim().min(1)

export const legacyIngredientGroupsSchema = z.array(
  z.object({
    title: legacyTextSchema.optional(),
    items: z
      .array(
        z.object({
          amount: z.number().positive().optional(),
          unit: z.enum(UNIT_CODES).optional(),
          name: legacyTextSchema,
          note: legacyTextSchema.optional(),
        })
      )
      .min(1),
  })
)

export const legacyInstructionGroupsSchema = z.array(
  z.object({
    title: legacyTextSchema.optional(),
    steps: z.array(legacyTextSchema).min(1),
  })
)

export type LegacyIngredientGroup = z.infer<typeof legacyIngredientGroupsSchema>[number]
export type LegacyInstructionGroup = z.infer<typeof legacyInstructionGroupsSchema>[number]

/** Both columns in the legacy shape, or `undefined` when they aren't */
export function readLegacyContent(stored: {
  ingredientGroups: unknown
  instructionGroups: unknown
}) {
  const ingredients = legacyIngredientGroupsSchema.safeParse(stored.ingredientGroups)
  const instructions = legacyInstructionGroupsSchema.safeParse(stored.instructionGroups)

  if (!ingredients.success || !instructions.success) return undefined
  return { ingredientGroups: ingredients.data, instructionGroups: instructions.data }
}

const POLISH_LETTERS = /[ąćęłńóśźż]/i

/** Which language legacy content is written in, judged by Polish letters anywhere in it */
export function guessContentLang(
  ingredientGroups: LegacyIngredientGroup[],
  instructionGroups: LegacyInstructionGroup[]
): ContentLang {
  const texts = [
    ...ingredientGroups.flatMap((group) => [
      group.title,
      ...group.items.flatMap((item) => [item.name, item.note]),
    ]),
    ...instructionGroups.flatMap((group) => [group.title, ...group.steps]),
  ]

  return texts.some((text) => text && POLISH_LETTERS.test(text)) ? 'pl' : 'en'
}

/** Legacy content → the bilingual shape, every text put under the guessed language */
export function localizeLegacyContent(
  ingredientGroups: LegacyIngredientGroup[],
  instructionGroups: LegacyInstructionGroup[]
): {
  ingredientGroups: IngredientGroup[]
  instructionGroups: InstructionGroup[]
  lang: ContentLang
} {
  const lang = guessContentLang(ingredientGroups, instructionGroups)
  const wrap = (text: string): LocalizedText => ({ [lang]: text })
  const wrapOptional = (text: string | undefined) => (text === undefined ? undefined : wrap(text))

  return {
    lang,
    ingredientGroups: ingredientGroups.map((group) => ({
      title: wrapOptional(group.title),
      items: group.items.map((item) => ({
        amount: item.amount,
        unit: item.unit,
        name: wrap(item.name),
        note: wrapOptional(item.note),
      })),
    })),
    instructionGroups: instructionGroups.map((group) => ({
      title: wrapOptional(group.title),
      steps: group.steps.map(wrap),
    })),
  }
}
