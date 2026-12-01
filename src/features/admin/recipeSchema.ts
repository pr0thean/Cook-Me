import { z } from 'zod'
import { Difficulty } from '@/generated/prisma/browser'

/** Server Actions accept bodies up to 4 MB (next.config.mjs); leave room for the other fields */
export const RECIPE_IMAGE_MAX_BYTES = 3.5 * 1024 * 1024

/** A Tiptap document. Replaced by structured ingredients/steps in phase 2. */
const richTextSchema = z.looseObject({ type: z.literal('doc') }).nullable()

/**
 * Recipe form values. Shared by the form (via `zodResolver`) and the server actions, which validate
 * the same data again. `time` stays a string here so an empty input is valid.
 */
export const recipeSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(120, 'Title is too long'),
  description: z.string().trim().max(500, 'Description is too long'),
  ingredients: richTextSchema,
  instruction: richTextSchema,
  difficulty: z.enum(Difficulty),
  time: z
    .string()
    .trim()
    .refine((value) => value === '' || /^[1-9]\d*$/.test(value), 'Enter whole minutes above 0'),
  categoryIds: z.array(z.number().int()),
  tagIds: z.array(z.number().int()),
})

export type RecipeFormValues = z.input<typeof recipeSchema>
export type RecipeFormField = keyof RecipeFormValues

/** What `saveRecipe` returns when saving fails. On success it redirects instead of returning. */
export type SaveRecipeResult = {
  success: false
  error?: string
  fieldErrors?: Partial<Record<RecipeFormField | 'image', string>>
}

/** First message per field, in the shape `SaveRecipeResult.fieldErrors` uses */
export function toFieldErrors(error: z.ZodError<RecipeFormValues>) {
  const { fieldErrors } = z.flattenError(error)
  const result: Partial<Record<RecipeFormField, string>> = {}

  for (const [field, messages] of Object.entries(fieldErrors)) {
    if (messages?.[0]) result[field as RecipeFormField] = messages[0]
  }

  return result
}
