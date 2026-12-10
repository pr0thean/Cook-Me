'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { PlusIcon } from '@heroicons/react/24/outline'
import Link from 'next/link'
import { useState, useTransition } from 'react'
import { Controller, FormProvider, useForm, type FieldErrors } from 'react-hook-form'
import { saveRecipe } from '@/app/actions/recipe'
import { createTag } from '@/app/actions/tag'
import { Label } from '@/components/atoms/Label'
import { TextInput } from '@/components/atoms/TextInput'
import { Select } from '@/components/atoms/select/Select'
import { Difficulty, type Category, type Tag } from '@/generated/prisma/browser'
import type { RecipeForEdit } from '@/lib/data/recipes'
import type { ContentLang } from '@/features/recipes/content/units'
import {
  recipeSchema,
  toFormContent,
  type RecipeFormField,
  type RecipeFormValues,
  type SaveRecipeResult,
} from '../recipeSchema'
import { useUnsavedChangesWarning } from '../useUnsavedChangesWarning'
import { IngredientGroupsField } from './content-fields/IngredientGroupsField'
import { InstructionGroupsField } from './content-fields/InstructionGroupsField'
import { hasEnglishErrors, LanguageBar } from './content-fields/LanguageBar'
import { ImageField } from './ImageField'
import { ToggleChip } from './ToggleChip'

const difficultyOptions: { label: string; value: Difficulty }[] = [
  { label: 'Easy', value: Difficulty.EASY },
  { label: 'Medium', value: Difficulty.MEDIUM },
  { label: 'Hard', value: Difficulty.HARD },
]

type Props = {
  categories: Pick<Category, 'id' | 'name'>[]
  tags: Pick<Tag, 'id' | 'name'>[]
  /** Edit mode when given, create mode otherwise */
  recipe?: RecipeForEdit
}

/** Form values for a new recipe, or the saved ones of the recipe being edited */
function getDefaultValues(recipe?: RecipeForEdit): RecipeFormValues {
  return {
    title: recipe?.title ?? '',
    description: recipe?.description ?? '',
    servings: recipe?.servings?.toString() ?? '',
    ...toFormContent(recipe ?? { ingredientGroups: [], instructionGroups: [] }),
    difficulty: recipe?.difficulty ?? Difficulty.MEDIUM,
    time: recipe?.time?.toString() ?? '',
    categoryIds: recipe?.categories.map((category) => category.id) ?? [],
    tagIds: recipe?.tags.map((tag) => tag.id) ?? [],
  }
}

/** A section of the form: a heading over its fields */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="border-blue-gray border-b pb-1 text-lg font-semibold">{title}</h2>
      {children}
    </section>
  )
}

/**
 * The language to start editing in: Polish when the recipe has Polish but no English yet (migrated
 * recipes), so it opens on what is there to translate
 */
function initialContentLang(values: RecipeFormValues): ContentLang {
  const texts = [
    ...values.ingredientGroups.flatMap((group) => group.items.map((row) => row.name)),
    ...values.instructionGroups.flatMap((group) => group.steps.map((step) => step.text)),
  ]
  const hasPolish = texts.some((text) => text.pl.trim())
  const hasEnglish = texts.some((text) => text.en.trim())
  return hasPolish && !hasEnglish ? 'pl' : 'en'
}

/** Toggles `id` in a list of ids */
function toggle(ids: number[], id: number) {
  return ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]
}

/** Create/edit form for a recipe */
export const RecipeForm = ({ categories, tags: initialTags, recipe }: Props) => {
  const isEdit = !!recipe

  const [defaultValues] = useState(() => getDefaultValues(recipe))
  const form = useForm({
    resolver: zodResolver(recipeSchema),
    defaultValues,
  })
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isDirty, isSubmitting },
  } = form

  const [image, setImage] = useState<File | null>(null)
  const [imageError, setImageError] = useState<string>()
  const [formError, setFormError] = useState<string>()
  const [saved, setSaved] = useState(false)
  // Which language the ingredient and step texts are edited in; amounts and units are shared
  const [contentLang, setContentLang] = useState(() => initialContentLang(defaultValues))

  const [tags, setTags] = useState(initialTags)
  const [newTagName, setNewTagName] = useState('')
  const [tagError, setTagError] = useState<string>()
  const [isCreatingTag, startCreatingTag] = useTransition()

  useUnsavedChangesWarning((isDirty || image !== null) && !saved)

  const onSubmit = async (values: RecipeFormValues) => {
    setFormError(undefined)
    setImageError(undefined)

    const formData = new FormData()
    formData.set('data', JSON.stringify(values))
    if (image) formData.set('image', image)

    const result: SaveRecipeResult | undefined = await saveRecipe(recipe?.id ?? null, formData)

    // On success the action redirects to the list and the call resolves without a value
    if (!result) {
      setSaved(true)
      return
    }

    const { image: imageFieldError, ...fieldErrors } = result.fieldErrors ?? {}
    setImageError(imageFieldError)

    for (const [field, message] of Object.entries(fieldErrors)) {
      setError(field as RecipeFormField, { message }, { shouldFocus: true })
    }

    if (result.error) setFormError(result.error)
  }

  /** Missing English is easy to miss while editing Polish: show the English fields */
  const onInvalid = (invalid: FieldErrors<RecipeFormValues>) => {
    if (
      hasEnglishErrors(invalid.ingredientGroups as FieldErrors) ||
      hasEnglishErrors(invalid.instructionGroups as FieldErrors)
    ) {
      setContentLang('en')
    }
  }

  const handleCreateTag = (onCreated: (tagId: number) => void) => {
    const name = newTagName.trim()
    if (!name) return

    setTagError(undefined)
    startCreatingTag(async () => {
      const result = await createTag(name)

      if (!result.success) {
        setTagError(result.error)
        return
      }

      setTags((current) => [...current, result.tag])
      setNewTagName('')
      onCreated(result.tag.id)
    })
  }

  return (
    <FormProvider {...form}>
      <form
        onSubmit={handleSubmit(onSubmit, onInvalid)}
        noValidate
        className="max-w-3xl space-y-8 pb-24"
      >
        <Section title="Basics">
          <TextInput
            variant="primary"
            {...register('title')}
            label="Title"
            placeholder="e.g. Apple Pie"
            error={errors.title?.message}
          />

          <div className="flex flex-col gap-1">
            <Label name="recipe-description" label="Description (optional)" />
            <textarea
              id="recipe-description"
              {...register('description')}
              rows={3}
              placeholder="Anything worth knowing before you start, e.g. the tin size"
              aria-invalid={errors.description ? 'true' : 'false'}
              className="border-gray w-full rounded-sm border bg-black/80 px-4 py-2 text-white focus:outline-hidden"
            />
            {errors.description && (
              <span role="alert" className="text-sm text-red-300">
                {errors.description.message}
              </span>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <Controller
              control={control}
              name="difficulty"
              render={({ field }) => (
                <Select
                  name="difficulty"
                  label="Difficulty"
                  items={difficultyOptions}
                  value={field.value}
                  onValueChange={field.onChange}
                  allowClear={false}
                />
              )}
            />

            <TextInput
              variant="primary"
              {...register('time')}
              label="Time in minutes (optional)"
              type="number"
              inputMode="numeric"
              min={1}
              placeholder="e.g. 45"
              error={errors.time?.message}
            />

            <TextInput
              variant="primary"
              {...register('servings')}
              label="Servings"
              type="number"
              inputMode="numeric"
              min={1}
              placeholder="e.g. 4"
              error={errors.servings?.message}
            />
          </div>
        </Section>

        <Section title="Ingredients & steps">
          <LanguageBar lang={contentLang} onLangChange={setContentLang} />
          <IngredientGroupsField lang={contentLang} />
          <InstructionGroupsField lang={contentLang} />
        </Section>

        <Section title="Categories & tags">
          <Controller
            control={control}
            name="categoryIds"
            render={({ field }) => (
              <div className="space-y-2">
                <span className="text-sm">Categories</span>
                {categories.length === 0 ? (
                  <p className="text-gray-light text-sm">
                    No categories yet. Add them in the{' '}
                    <Link href="/admin/categories" className="underline">
                      Categories tab
                    </Link>
                    .
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {categories.map((category) => (
                      <ToggleChip
                        key={category.id}
                        label={category.name}
                        selected={field.value.includes(category.id)}
                        onToggle={() => field.onChange(toggle(field.value, category.id))}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          />

          <Controller
            control={control}
            name="tagIds"
            render={({ field }) => (
              <div className="space-y-2">
                <span className="text-sm">Tags</span>
                <div className="flex flex-wrap items-center gap-2">
                  {tags.map((tag) => (
                    <ToggleChip
                      key={tag.id}
                      label={tag.name}
                      selected={field.value.includes(tag.id)}
                      onToggle={() => field.onChange(toggle(field.value, tag.id))}
                    />
                  ))}

                  <div className="flex items-center gap-1">
                    <input
                      value={newTagName}
                      onChange={(event) => setNewTagName(event.target.value)}
                      onKeyDown={(event) => {
                        // Enter adds the tag instead of submitting the recipe
                        if (event.key === 'Enter') {
                          event.preventDefault()
                          handleCreateTag((id) => field.onChange([...field.value, id]))
                        }
                      }}
                      placeholder="New tag"
                      aria-label="New tag name"
                      className="border-blue-gray w-28 rounded-full border bg-transparent px-3 py-1 text-sm outline-none focus:border-white"
                    />
                    <button
                      type="button"
                      onClick={() => handleCreateTag((id) => field.onChange([...field.value, id]))}
                      disabled={isCreatingTag || !newTagName.trim()}
                      aria-label="Add tag"
                      className="hover:bg-blue-gray cursor-pointer rounded-full p-1 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <PlusIcon className="h-5 w-5" />
                    </button>
                  </div>
                </div>
                {tagError && (
                  <p role="alert" className="text-sm text-red-300">
                    {tagError}
                  </p>
                )}
              </div>
            )}
          />
        </Section>

        <Section title="Image">
          <ImageField
            label="Recipe photo"
            currentUrl={recipe?.imageUrl}
            file={image}
            onFileChange={(file) => {
              setImage(file)
              setImageError(undefined)
            }}
            error={imageError}
          />
        </Section>

        {/* Always reachable, however long the form gets */}
        <div className="border-blue-gray fixed inset-x-0 bottom-0 z-20 border-t bg-black/95 px-4 py-3">
          <div className="flex justify-center gap-3">
            {formError && (
              <p role="alert" className="mr-auto text-sm text-red-300">
                {formError}
              </p>
            )}

            <Link
              href="/admin/recipes"
              className="bg-blue-gray-dark hover:bg-blue-gray rounded-sm px-4 py-2 font-semibold"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={isSubmitting || saved}
              className="bg-orange hover:bg-orange-dark text-off-black cursor-pointer rounded-sm px-6 py-2 font-semibold disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting || saved ? 'Saving…' : isEdit ? 'Save changes' : 'Create recipe'}
            </button>
          </div>
        </div>
      </form>
    </FormProvider>
  )
}
