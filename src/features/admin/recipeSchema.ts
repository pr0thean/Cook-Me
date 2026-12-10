import { z } from 'zod'
import { Difficulty } from '@/generated/prisma/browser'
import { amountToInput, parseAmount, type ParsedIngredient } from '@/features/recipes/content/parse'
import type {
  IngredientGroup,
  IngredientItem,
  InstructionGroup,
  LocalizedText,
} from '@/features/recipes/content/schema'
import { UNIT_CODES, type ContentLang, type UnitCode } from '@/features/recipes/content/units'

/** Server Actions accept bodies up to 4 MB (next.config.mjs); leave room for the other fields */
export const RECIPE_IMAGE_MAX_BYTES = 3.5 * 1024 * 1024

/** A text as edited in both languages: empty strings until typed into */
const textPairSchema = (max: number) =>
  z.object({
    en: z.string().trim().max(max, 'Too long'),
    pl: z.string().trim().max(max, 'Too long'),
  })

export type TextPair = { en: string; pl: string }

const MISSING_ENGLISH = 'Add the English text (or use Translate)'

/** English is required wherever there is Polish */
function requireEnglish(text: TextPair, path: (string | number)[], ctx: z.RefinementCtx) {
  if (text.pl && !text.en) ctx.addIssue({ code: 'custom', message: MISSING_ENGLISH, path })
}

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
    name: textPairSchema(200),
    note: textPairSchema(200),
  })
  .superRefine((row, ctx) => {
    if (isBlankRow(row)) return
    if (!row.name.en) {
      ctx.addIssue({
        code: 'custom',
        message: row.name.pl ? MISSING_ENGLISH : 'Name is required',
        path: ['name', 'en'],
      })
    }
    requireEnglish(row.note, ['note', 'en'], ctx)
  })

const ingredientGroupRowSchema = z
  .object({
    title: textPairSchema(120),
    items: z.array(ingredientRowSchema),
  })
  .superRefine((group, ctx) => requireEnglish(group.title, ['title', 'en'], ctx))

const stepRowSchema = z
  // An object rather than the text itself: `useFieldArray` needs objects
  .object({ text: textPairSchema(2000) })
  .superRefine((step, ctx) => requireEnglish(step.text, ['text', 'en'], ctx))

const instructionGroupRowSchema = z
  .object({
    title: textPairSchema(120),
    steps: z.array(stepRowSchema),
  })
  .superRefine((group, ctx) => requireEnglish(group.title, ['title', 'en'], ctx))

type IngredientRow = {
  amount: string
  unit: UnitCode | ''
  name: TextPair
  note: TextPair
}

const isBlankPair = (text: TextPair) => !text.en.trim() && !text.pl.trim()

/** A row nothing was typed into, e.g. one added with Enter and left empty. Dropped on save. */
export function isBlankRow(row: IngredientRow) {
  return !row.amount.trim() && !row.unit && isBlankPair(row.name) && isBlankPair(row.note)
}

/** A step with no text in either language. Dropped on save. */
export const isBlankStep = (step: { text: TextPair }) => isBlankPair(step.text)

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
      (groups) => groups.some((group) => group.steps.some((step) => !isBlankStep(step))),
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

const emptyPair = (): TextPair => ({ en: '', pl: '' })

export const emptyIngredientRow = (): IngredientRow => ({
  amount: '',
  unit: '',
  name: emptyPair(),
  note: emptyPair(),
})
export const emptyIngredientGroup = (): IngredientGroupRow => ({
  title: emptyPair(),
  items: [emptyIngredientRow()],
})
export const emptyStep = (): InstructionGroupRow['steps'][number] => ({ text: emptyPair() })
export const emptyInstructionGroup = (): InstructionGroupRow => ({
  title: emptyPair(),
  steps: [emptyStep()],
})

/** Edited text → stored text: only the languages typed in, `undefined` when neither was */
function toLocalized(text: TextPair): LocalizedText | undefined {
  const en = text.en.trim()
  const pl = text.pl.trim()
  if (!en && !pl) return undefined
  return { ...(en && { en }), ...(pl && { pl }) }
}

/** Stored text → edited text */
function toPair(text: LocalizedText | undefined): TextPair {
  return { en: text?.en ?? '', pl: text?.pl ?? '' }
}

/**
 * Validated form groups → the stored shape. Blank rows, empty steps and groups left with nothing
 * in them are dropped; amounts become numbers.
 */
export function toStoredContent(
  values: Pick<RecipeFormValues, 'ingredientGroups' | 'instructionGroups'>
) {
  const ingredientGroups: IngredientGroup[] = values.ingredientGroups
    .map((group) => ({
      title: toLocalized(group.title),
      items: group.items
        .filter((row) => !isBlankRow(row))
        .map((row) => ({
          amount: row.amount.trim() ? parseAmount(row.amount) : undefined,
          unit: row.unit || undefined,
          // Validation guarantees a name
          name: toLocalized(row.name)!,
          note: toLocalized(row.note),
        })),
    }))
    .filter((group) => group.items.length > 0)

  const instructionGroups: InstructionGroup[] = values.instructionGroups
    .map((group) => ({
      title: toLocalized(group.title),
      steps: group.steps
        .map((step) => toLocalized(step.text))
        .filter((text): text is LocalizedText => text !== undefined),
    }))
    .filter((group) => group.steps.length > 0)

  return { ingredientGroups, instructionGroups }
}

/** A stored ingredient as an editable row */
export function toIngredientRow(item: IngredientItem): IngredientRow {
  return {
    amount: amountToInput(item.amount),
    unit: item.unit ?? '',
    name: toPair(item.name),
    note: toPair(item.note),
  }
}

/** A pasted (parsed) ingredient as an editable row, its text in the language being edited */
export function pastedIngredientRow(item: ParsedIngredient, lang: ContentLang): IngredientRow {
  return {
    amount: amountToInput(item.amount),
    unit: item.unit ?? '',
    name: { ...emptyPair(), [lang]: item.name },
    note: { ...emptyPair(), [lang]: item.note ?? '' },
  }
}

/** A pasted step as an editable one, its text in the language being edited */
export function pastedStep(text: string, lang: ContentLang) {
  return { text: { ...emptyPair(), [lang]: text } }
}

/** Stored groups → form rows. An empty list gives one empty group to start from. */
export function toFormContent(stored: {
  ingredientGroups: IngredientGroup[]
  instructionGroups: InstructionGroup[]
}): Pick<RecipeFormValues, 'ingredientGroups' | 'instructionGroups'> {
  const ingredientGroups = stored.ingredientGroups.map((group) => ({
    title: toPair(group.title),
    items: group.items.map(toIngredientRow),
  }))

  const instructionGroups = stored.instructionGroups.map((group) => ({
    title: toPair(group.title),
    steps: group.steps.map((text) => ({ text: toPair(text) })),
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
