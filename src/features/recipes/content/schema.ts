import { z } from 'zod'
import { localizeLegacyContent, readLegacyContent } from './legacy'
import { UNIT_CODES } from './units'

const textSchema = z.string().trim().min(1)

/**
 * Text in the recipe content, in English and/or Polish. English is required when saving from the
 * form; recipes migrated from Polish-only content can have just `pl` until they're translated.
 */
export const localizedTextSchema = z
  .object({ en: textSchema.optional(), pl: textSchema.optional() })
  .refine((text) => text.en !== undefined || text.pl !== undefined, 'Text in at least one language')

export const ingredientItemSchema = z.object({
  /** A plain number, e.g. 1.5 or 0.667. Lines without one are shown as entered and never scaled. */
  amount: z.number().positive().optional(),
  unit: z.enum(UNIT_CODES).optional(),
  name: localizedTextSchema,
  /** Shown in grey after the name, e.g. "opcjonalnie" */
  note: localizedTextSchema.optional(),
})

export const ingredientGroupSchema = z.object({
  title: localizedTextSchema.optional(),
  items: z.array(ingredientItemSchema).min(1),
})

export const instructionGroupSchema = z.object({
  title: localizedTextSchema.optional(),
  /** Plain text, no formatting */
  steps: z.array(localizedTextSchema).min(1),
})

export const ingredientGroupsSchema = z.array(ingredientGroupSchema)
export const instructionGroupsSchema = z.array(instructionGroupSchema)

export type LocalizedText = z.infer<typeof localizedTextSchema>
export type IngredientItem = z.infer<typeof ingredientItemSchema>
export type IngredientGroup = z.infer<typeof ingredientGroupSchema>
export type InstructionGroup = z.infer<typeof instructionGroupSchema>

/**
 * Reads the stored JSON columns. Content still in the single-language shape (before the bilingual
 * migration) is converted on the fly. Anything else that doesn't match the schema reads as no
 * content, so one bad row can't break the recipe page.
 */
export function readRecipeContent(stored: {
  ingredientGroups: unknown
  instructionGroups: unknown
}) {
  const ingredients = ingredientGroupsSchema.safeParse(stored.ingredientGroups)
  const instructions = instructionGroupsSchema.safeParse(stored.instructionGroups)

  if (ingredients.success && instructions.success) {
    return { ingredientGroups: ingredients.data, instructionGroups: instructions.data }
  }

  const legacy = readLegacyContent(stored)
  if (legacy) {
    const { ingredientGroups, instructionGroups } = localizeLegacyContent(
      legacy.ingredientGroups,
      legacy.instructionGroups
    )
    return { ingredientGroups, instructionGroups }
  }

  if (!ingredients.success) console.error('Invalid ingredient groups:', ingredients.error)
  if (!instructions.success) console.error('Invalid instruction groups:', instructions.error)

  return {
    ingredientGroups: ingredients.success ? ingredients.data : [],
    instructionGroups: instructions.success ? instructions.data : [],
  }
}
