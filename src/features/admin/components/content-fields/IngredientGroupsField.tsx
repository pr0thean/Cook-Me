'use client'

import { ChevronDownIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline'
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form'
import { parseIngredientLines } from '@/features/recipes/content/parse'
import { otherLang } from '@/features/recipes/content/localized'
import { UNIT_CODES, type ContentLang } from '@/features/recipes/content/units'
import {
  emptyIngredientGroup,
  emptyIngredientRow,
  isBlankRow,
  pastedIngredientRow,
  type RecipeFormValues,
} from '../../recipeSchema'
import {
  arrayErrorMessage,
  fieldClass,
  GroupShell,
  IconButton,
  PasteBox,
  ReorderButtons,
} from './parts'

/**
 * Ingredient groups editor: titled groups of `[amount] [unit] [name] [note]` rows. Texts are edited
 * in `lang`; amounts and units are shared by both languages.
 */
export function IngredientGroupsField({ lang }: { lang: ContentLang }) {
  const {
    control,
    formState: { errors },
  } = useFormContext<RecipeFormValues>()
  const { fields, append, remove, move } = useFieldArray({ control, name: 'ingredientGroups' })
  const error = arrayErrorMessage(errors.ingredientGroups)

  return (
    <div className="space-y-3">
      <h3 className="font-semibold">Ingredients</h3>

      {fields.map((field, index) => (
        <IngredientGroup
          key={field.id}
          index={index}
          count={fields.length}
          lang={lang}
          onMove={move}
          onRemove={() => remove(index)}
        />
      ))}

      {error && (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={() =>
          append(emptyIngredientGroup(), {
            focusName: `ingredientGroups.${fields.length}.title.${lang}`,
          })
        }
        className="text-gray-light flex cursor-pointer items-center gap-1 text-sm hover:text-white"
      >
        <PlusIcon className="h-4 w-4" aria-hidden /> Add ingredient group
      </button>
    </div>
  )
}

type GroupProps = {
  index: number
  count: number
  lang: ContentLang
  onMove: (from: number, to: number) => void
  onRemove: () => void
}

/** One ingredient group with its rows */
function IngredientGroup({ index, count, lang, onMove, onRemove }: GroupProps) {
  const {
    control,
    register,
    getValues,
    formState: { errors },
  } = useFormContext<RecipeFormValues>()
  const itemsName = `ingredientGroups.${index}.items` as const
  const { fields, insert, append, remove, move, replace } = useFieldArray({
    control,
    name: itemsName,
  })

  const groupErrors = errors.ingredientGroups?.[index]
  // `useWatch` re-renders only this group on typing, not the whole form
  const group = useWatch({ control, name: `ingredientGroups.${index}` })
  const hasContent =
    !!group?.title.en.trim() ||
    !!group?.title.pl.trim() ||
    !!group?.items.some((row) => !isBlankRow(row))
  // The other language's text shows as a placeholder, to translate from or check against
  const other = otherLang(lang)

  /** Adds pasted lines; they replace the group's rows when those are all still empty */
  const addPasted = (text: string) => {
    const parsed = parseIngredientLines(text).map((item) => pastedIngredientRow(item, lang))
    if (!parsed.length) return 0

    const current = getValues(itemsName)
    const allEmpty = current.every(isBlankRow)

    if (allEmpty) replace(parsed)
    else append(parsed, { shouldFocus: false })

    return parsed.length
  }

  /**
   * Enter never submits the recipe from here: in the note (the row's last field) it adds a row
   * below and moves to it, in the other fields it moves to the next field.
   */
  const handleRowKeyDown = (rowIndex: number) => (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    const target = event.target as HTMLElement
    if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) return

    event.preventDefault()

    const rowFields = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('input, select'))
    const next = rowFields[rowFields.indexOf(target) + 1]

    if (next) next.focus()
    else
      insert(rowIndex + 1, emptyIngredientRow(), {
        focusName: `${itemsName}.${rowIndex + 1}.amount`,
      })
  }

  const groupLabel = `ingredient group ${index + 1}`

  return (
    <GroupShell
      kind="Ingredient group"
      label={groupLabel}
      index={index}
      count={count}
      onMove={onMove}
      hasContent={hasContent}
      onRemove={onRemove}
      titleInput={
        <input
          key={lang}
          {...register(`ingredientGroups.${index}.title.${lang}`)}
          lang={lang}
          placeholder={group?.title[other] || 'Group title (optional), e.g. Dough'}
          aria-label={`Title of ${groupLabel}`}
          aria-invalid={groupErrors?.title?.[lang] ? 'true' : 'false'}
          className={fieldClass}
        />
      }
    >
      {groupErrors?.title?.[lang] && (
        <p role="alert" className="text-sm text-red-300">
          {groupErrors.title[lang].message}
        </p>
      )}

      <ul className="space-y-2">
        {fields.map((field, rowIndex) => {
          const rowErrors = groupErrors?.items?.[rowIndex]
          const rowLabel = `ingredient ${rowIndex + 1}`
          const row = group?.items[rowIndex]
          const messages = [
            rowErrors?.amount?.message,
            rowErrors?.name?.[lang]?.message,
            rowErrors?.note?.[lang]?.message,
          ]

          return (
            <li key={field.id}>
              <div
                onKeyDown={handleRowKeyDown(rowIndex)}
                className="grid grid-cols-[4.5rem_6rem_1fr] items-stretch gap-2 sm:grid-cols-[4.5rem_6rem_1fr_1fr_auto]"
              >
                <input
                  {...register(`${itemsName}.${rowIndex}.amount`)}
                  inputMode="decimal"
                  placeholder="1,5"
                  aria-label={`Amount of ${rowLabel}`}
                  aria-invalid={rowErrors?.amount ? 'true' : 'false'}
                  className={fieldClass}
                />
                {/* Without native styling the select matches the inputs' height in every browser */}
                <div className="relative h-full">
                  <select
                    {...register(`${itemsName}.${rowIndex}.unit`)}
                    aria-label={`Unit of ${rowLabel}`}
                    className={`${fieldClass} h-full cursor-pointer appearance-none pr-7`}
                  >
                    <option value="">—</option>
                    {UNIT_CODES.map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </select>
                  <ChevronDownIcon
                    className="text-gray-light pointer-events-none absolute top-1/2 right-2 h-4 w-4 -translate-y-1/2"
                    aria-hidden
                  />
                </div>
                <input
                  key={`name-${lang}`}
                  {...register(`${itemsName}.${rowIndex}.name.${lang}`)}
                  lang={lang}
                  placeholder={row?.name[other] || 'Name, e.g. flour'}
                  aria-label={`Name of ${rowLabel}`}
                  aria-invalid={rowErrors?.name?.[lang] ? 'true' : 'false'}
                  className={fieldClass}
                />
                <input
                  key={`note-${lang}`}
                  {...register(`${itemsName}.${rowIndex}.note.${lang}`)}
                  lang={lang}
                  placeholder={row?.note[other] || 'Note (optional)'}
                  aria-label={`Note of ${rowLabel}`}
                  aria-invalid={rowErrors?.note?.[lang] ? 'true' : 'false'}
                  className={`${fieldClass} col-span-2 sm:col-span-1`}
                />
                <div className="flex items-center justify-end">
                  <ReorderButtons
                    label={rowLabel}
                    index={rowIndex}
                    count={fields.length}
                    onMove={move}
                  />
                  <IconButton label={`Remove ${rowLabel}`} onClick={() => remove(rowIndex)}>
                    <TrashIcon className="h-4 w-4" />
                  </IconButton>
                </div>
              </div>

              {messages.filter(Boolean).map((message) => (
                <p key={message} role="alert" className="mt-1 text-sm text-red-300">
                  {message}
                </p>
              ))}
            </li>
          )
        })}
      </ul>

      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={() =>
            append(emptyIngredientRow(), { focusName: `${itemsName}.${fields.length}.amount` })
          }
          className="text-gray-light flex cursor-pointer items-center gap-1 text-sm hover:text-white"
        >
          <PlusIcon className="h-4 w-4" aria-hidden /> Add ingredient
        </button>

        <PasteBox
          hint={`one ingredient per line, in ${lang === 'pl' ? 'Polish' : 'English'}`}
          placeholder={
            lang === 'pl'
              ? '1,5 kg kwaśnych jabłek, jak Golden Delicious\n2 łyżki cukru\nszczypta soli'
              : '1.5 kg tart apples, like Golden Delicious\n2 tbsp sugar\na pinch of salt'
          }
          onAdd={addPasted}
        />
      </div>
    </GroupShell>
  )
}
