import { z } from 'zod'
import { Difficulty } from '@/generated/prisma/browser'
import { amountToInput, parseAmount } from '@/features/recipes/content/parse'
import type {
  IngredientGroup,
  IngredientItem,
  InstructionGroup,
} from '@/features/recipes/content/schema'
import { UNIT_CODES, type UnitCode } from '@/features/recipes/content/units'

/** Server Actions accept bodies up to 4 MB (next.config.mjs); leave room for the other fields */
export const RECIPE_IMAGE_MAX_BYTES = 3.5 * 1024 * 1024

/** An ingredient row as edited: every field a string, so empty inputs are valid until saved */
const ingredientRowSchema = z
  .object({
    amount: z
      .string()
      .trim()
      .refine((value) => {
        if (value === '') return true
        const amount = parseAmount(value)
        return amount !== undefined && amount > 0
      }, 'Enter an amount above 0, e.g. 1,5 or 2/3'),
    unit: z.union([z.enum(UNIT_CODES), z.literal('')]),
    name: z.string().trim().max(200, 'Too long'),
    note: z.string().trim().max(200, 'Too long'),
  })
  .refine((row) => isBlankRow(row) || row.name !== '', {
    message: 'Name is required',
    path: ['name'],
  })

const ingredientGroupRowSchema = z.object({
  title: z.string().trim().max(120, 'Title is too long'),
  items: z.array(ingredientRowSchema),
})

const instructionGroupRowSchema = z.object({
  title: z.string().trim().max(120, 'Title is too long'),
  // Objects rather than strings: `useFieldArray` needs them
  steps: z.array(z.object({ text: z.string().trim().max(2000, 'Step is too long') })),
})

type IngredientRow = {
  amount: string
  unit: UnitCode | ''
  name: string
  note: string
}

/** A row nothing was typed into, e.g. one added with Enter and left empty. Dropped on save. */
export function isBlankRow(row: IngredientRow) {
  return !row.amount.trim() && !row.unit && !row.name.trim() && !row.note.trim()
}

/**
 * Recipe form values. Shared by the form (via `zodResolver`) and the server actions, which validate
 * the same data again. `time` stays a string here so an empty input is valid.
 */
export const recipeSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(120, 'Title is too long'),
  description: z.string().trim().max(500, 'Description is too long'),
  servings: z
    .string()
    .trim()
    .refine((value) => /^[1-9]\d*$/.test(value), 'Enter a whole number, 1 or more'),
  ingredientGroups: z
    .array(ingredientGroupRowSchema)
    .refine(
      (groups) => groups.some((group) => group.items.some((row) => !isBlankRow(row))),
      'Add at least one ingredient'
    ),
  instructionGroups: z
    .array(instructionGroupRowSchema)
    .refine(
      (groups) => groups.some((group) => group.steps.some((step) => step.text.trim())),
      'Add at least one step'
    ),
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
export type IngredientGroupRow = RecipeFormValues['ingredientGroups'][number]
export type InstructionGroupRow = RecipeFormValues['instructionGroups'][number]

export const emptyIngredientRow = (): IngredientRow => ({
  amount: '',
  unit: '',
  name: '',
  note: '',
})
export const emptyIngredientGroup = (): IngredientGroupRow => ({
  title: '',
  items: [emptyIngredientRow()],
})
export const emptyInstructionGroup = (): InstructionGroupRow => ({
  title: '',
  steps: [{ text: '' }],
})

/**
 * Validated form groups → the stored shape. Blank rows, empty steps and groups left with nothing
 * in them are dropped; amounts become numbers.
 */
export function toStoredContent(
  values: Pick<RecipeFormValues, 'ingredientGroups' | 'instructionGroups'>
) {
  const ingredientGroups: IngredientGroup[] = values.ingredientGroups
    .map((group) => ({
      title: group.title.trim() || undefined,
      items: group.items
        .filter((row) => !isBlankRow(row))
        .map((row) => ({
          amount: row.amount.trim() ? parseAmount(row.amount) : undefined,
          unit: row.unit || undefined,
          name: row.name.trim(),
          note: row.note.trim() || undefined,
        })),
    }))
    .filter((group) => group.items.length > 0)

  const instructionGroups: InstructionGroup[] = values.instructionGroups
    .map((group) => ({
      title: group.title.trim() || undefined,
      steps: group.steps.map((step) => step.text.trim()).filter(Boolean),
    }))
    .filter((group) => group.steps.length > 0)

  return { ingredientGroups, instructionGroups }
}

/** A stored (or freshly parsed) ingredient as an editable row */
export function toIngredientRow(item: Partial<IngredientItem>): IngredientRow {
  return {
    amount: amountToInput(item.amount),
    unit: item.unit ?? '',
    name: item.name ?? '',
    note: item.note ?? '',
  }
}

/** Stored groups → form rows. An empty list gives one empty group to start from. */
export function toFormContent(stored: {
  ingredientGroups: IngredientGroup[]
  instructionGroups: InstructionGroup[]
}): Pick<RecipeFormValues, 'ingredientGroups' | 'instructionGroups'> {
  const ingredientGroups = stored.ingredientGroups.map((group) => ({
    title: group.title ?? '',
    items: group.items.map(toIngredientRow),
  }))

  const instructionGroups = stored.instructionGroups.map((group) => ({
    title: group.title ?? '',
    steps: group.steps.map((text) => ({ text })),
  }))

  return {
    ingredientGroups: ingredientGroups.length ? ingredientGroups : [emptyIngredientGroup()],
    instructionGroups: instructionGroups.length ? instructionGroups : [emptyInstructionGroup()],
  }
}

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
