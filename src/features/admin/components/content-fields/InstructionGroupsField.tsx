'use client'

import { PlusIcon, TrashIcon } from '@heroicons/react/24/outline'
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form'
import { parseSteps } from '@/features/recipes/content/parse'
import { otherLang } from '@/features/recipes/content/localized'
import type { ContentLang } from '@/features/recipes/content/units'
import {
  emptyInstructionGroup,
  emptyStep,
  isBlankStep,
  pastedStep,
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

/** Instruction groups editor: titled groups of numbered plain-text steps, edited in `lang` */
export function InstructionGroupsField({ lang }: { lang: ContentLang }) {
  const {
    control,
    formState: { errors },
  } = useFormContext<RecipeFormValues>()
  const { fields, append, remove, move } = useFieldArray({ control, name: 'instructionGroups' })
  const error = arrayErrorMessage(errors.instructionGroups)

  return (
    <div className="space-y-3">
      <h3 className="font-semibold">Steps</h3>

      {fields.map((field, index) => (
        <InstructionGroup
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
          append(emptyInstructionGroup(), {
            focusName: `instructionGroups.${fields.length}.title.${lang}`,
          })
        }
        className="text-gray-light flex cursor-pointer items-center gap-1 text-sm hover:text-white"
      >
        <PlusIcon className="h-4 w-4" aria-hidden /> Add step group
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

/** One instruction group with its steps */
function InstructionGroup({ index, count, lang, onMove, onRemove }: GroupProps) {
  const {
    control,
    register,
    getValues,
    formState: { errors },
  } = useFormContext<RecipeFormValues>()
  const stepsName = `instructionGroups.${index}.steps` as const
  const { fields, insert, append, remove, move, replace } = useFieldArray({
    control,
    name: stepsName,
  })

  const groupErrors = errors.instructionGroups?.[index]
  // `useWatch` re-renders only this group on typing, not the whole form
  const group = useWatch({ control, name: `instructionGroups.${index}` })
  const hasContent =
    !!group?.title.en.trim() ||
    !!group?.title.pl.trim() ||
    !!group?.steps.some((step) => !isBlankStep(step))
  // The other language's text shows as a placeholder, to translate from or check against
  const other = otherLang(lang)

  /** Adds pasted paragraphs; they replace the group's steps when those are all still empty */
  const addPasted = (text: string) => {
    const steps = parseSteps(text).map((step) => pastedStep(step, lang))
    if (!steps.length) return 0

    if (getValues(stepsName).every(isBlankStep)) replace(steps)
    else append(steps, { shouldFocus: false })

    return steps.length
  }

  const groupLabel = `step group ${index + 1}`

  return (
    <GroupShell
      kind="Step group"
      label={groupLabel}
      index={index}
      count={count}
      onMove={onMove}
      hasContent={hasContent}
      onRemove={onRemove}
      titleInput={
        <input
          key={lang}
          {...register(`instructionGroups.${index}.title.${lang}`)}
          lang={lang}
          placeholder={group?.title[other] || 'Group title (optional), e.g. Filling'}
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

      <ol className="space-y-2">
        {fields.map((field, stepIndex) => {
          const stepError = groupErrors?.steps?.[stepIndex]?.text?.[lang]?.message
          const stepLabel = `step ${stepIndex + 1}`

          return (
            <li key={field.id}>
              <div className="flex items-start gap-2">
                <span className="text-gray-light w-6 shrink-0 pt-1.5 text-right text-sm tabular-nums">
                  {stepIndex + 1}.
                </span>
                <textarea
                  key={lang}
                  {...register(`${stepsName}.${stepIndex}.text.${lang}`)}
                  lang={lang}
                  rows={2}
                  placeholder={group?.steps[stepIndex]?.text[other] || 'Describe the step'}
                  aria-label={`Text of ${stepLabel}`}
                  aria-invalid={stepError ? 'true' : 'false'}
                  onKeyDown={(event) => {
                    // Enter adds the next step; Shift+Enter is a line break within this one
                    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) {
                      return
                    }
                    event.preventDefault()
                    insert(stepIndex + 1, emptyStep(), {
                      focusName: `${stepsName}.${stepIndex + 1}.text.${lang}`,
                    })
                  }}
                  className={`${fieldClass} field-sizing-content min-h-16`}
                />
                <div className="flex shrink-0 items-center">
                  <ReorderButtons
                    label={stepLabel}
                    index={stepIndex}
                    count={fields.length}
                    onMove={move}
                  />
                  <IconButton label={`Remove ${stepLabel}`} onClick={() => remove(stepIndex)}>
                    <TrashIcon className="h-4 w-4" />
                  </IconButton>
                </div>
              </div>

              {stepError && (
                <p role="alert" className="mt-1 ml-8 text-sm text-red-300">
                  {stepError}
                </p>
              )}
            </li>
          )
        })}
      </ol>

      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={() =>
            append(emptyStep(), { focusName: `${stepsName}.${fields.length}.text.${lang}` })
          }
          className="text-gray-light flex cursor-pointer items-center gap-1 text-sm hover:text-white"
        >
          <PlusIcon className="h-4 w-4" aria-hidden /> Add step
        </button>

        <PasteBox
          hint={`one step per paragraph (or per line when there are no blank lines), in ${lang === 'pl' ? 'Polish' : 'English'}`}
          placeholder={
            lang === 'pl'
              ? 'Wymieszaj mąkę z cukrem.\n\nDodaj masło i zagnieć ciasto.'
              : 'Mix the flour with the sugar.\n\nAdd the butter and knead the dough.'
          }
          onAdd={addPasted}
        />
      </div>
    </GroupShell>
  )
}
