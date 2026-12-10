'use client'

import { LanguageIcon } from '@heroicons/react/24/outline'
import clsx from 'clsx'
import { useState } from 'react'
import { useFormContext, type FieldErrors } from 'react-hook-form'
import { translateRecipeContent, type TranslateRecipeResult } from '@/app/actions/translate'
import { Spinner } from '@/components/atoms/Spinner'
import { formatQuantity } from '@/features/recipes/content/format'
import { CONTENT_LANGS, LANG_NAMES } from '@/features/recipes/content/localized'
import { parseAmount } from '@/features/recipes/content/parse'
import type { ContentLang } from '@/features/recipes/content/units'
import type { TranslatedContent } from '@/lib/translate'
import type { RecipeFormValues, TextPair } from '../../recipeSchema'

type Content = Pick<RecipeFormValues, 'ingredientGroups' | 'instructionGroups'>

/** True when any error in the tree sits on an English text (`…en`) */
export function hasEnglishErrors(errors: FieldErrors | undefined): boolean {
  if (!errors || typeof errors !== 'object') return false
  return Object.entries(errors).some(
    ([key, value]) =>
      key !== 'ref' && (key === 'en' ? !!value : hasEnglishErrors(value as FieldErrors))
  )
}

/** Groups, rows and steps per group: a translation only fits content of the same shape */
function shapeOf(content: Content) {
  return JSON.stringify([
    content.ingredientGroups.map((group) => group.items.length),
    content.instructionGroups.map((group) => group.steps.length),
  ])
}

/** Every text pair of the content with its form path, in a stable order */
function textFields(content: Content) {
  const fields: { path: string; text: TextPair }[] = []

  content.ingredientGroups.forEach((group, groupIndex) => {
    const base = `ingredientGroups.${groupIndex}`
    fields.push({ path: `${base}.title`, text: group.title })
    group.items.forEach((row, rowIndex) => {
      fields.push({ path: `${base}.items.${rowIndex}.name`, text: row.name })
      fields.push({ path: `${base}.items.${rowIndex}.note`, text: row.note })
    })
  })

  content.instructionGroups.forEach((group, groupIndex) => {
    const base = `instructionGroups.${groupIndex}`
    fields.push({ path: `${base}.title`, text: group.title })
    group.steps.forEach((step, stepIndex) => {
      fields.push({ path: `${base}.steps.${stepIndex}.text`, text: step.text })
    })
  })

  return fields
}

/** A translation's texts, in the order `textFields` lists the fields */
function translatedTexts(content: TranslatedContent) {
  return [
    ...content.ingredientGroups.flatMap((group) => [
      group.title,
      ...group.items.flatMap((item) => [item.name, item.note]),
    ]),
    ...content.instructionGroups.flatMap((group) => [group.title, ...group.steps]),
  ]
}

/** The form's texts in `from`, in the shape the translation takes */
function toTranslatable(content: Content, from: ContentLang) {
  return {
    ingredientGroups: content.ingredientGroups.map((group) => ({
      title: group.title[from].trim(),
      items: group.items.map((row) => ({
        quantity: formatQuantity(parseAmount(row.amount), row.unit || undefined, from) || undefined,
        name: row.name[from].trim(),
        note: row.note[from].trim(),
      })),
    })),
    instructionGroups: content.instructionGroups.map((group) => ({
      title: group.title[from].trim(),
      steps: group.steps.map((step) => step.text[from].trim()),
    })),
  }
}

type Props = {
  lang: ContentLang
  onLangChange: (lang: ContentLang) => void
}

/**
 * Above the ingredients and steps: which language is being edited, and buttons that translate one
 * language into the other. Translating fills only the target fields that are still empty, unless
 * "re-translate everything" is ticked. Nothing is saved until the recipe is.
 */
export function LanguageBar({ lang, onLangChange }: Props) {
  const {
    getValues,
    setValue,
    trigger,
    formState: { errors, isSubmitted },
  } = useFormContext<RecipeFormValues>()

  const [overwrite, setOverwrite] = useState(false)
  const [message, setMessage] = useState<{ text: string; isError: boolean }>()
  const [pending, setPending] = useState<ContentLang>()

  const englishMissing =
    lang !== 'en' &&
    (hasEnglishErrors(errors.ingredientGroups as FieldErrors) ||
      hasEnglishErrors(errors.instructionGroups as FieldErrors))

  /** Whether the pair's `to` text should be filled from its `from` text */
  const needsTranslation = (text: TextPair, from: ContentLang, to: ContentLang) =>
    !!text[from].trim() && (overwrite || !text[to].trim())

  const translate = async (from: ContentLang, to: ContentLang) => {
    const content = getValues(['ingredientGroups', 'instructionGroups'])
    const snapshot: Content = { ingredientGroups: content[0], instructionGroups: content[1] }
    const count = textFields(snapshot).filter(({ text }) => needsTranslation(text, from, to)).length

    if (count === 0) {
      setMessage({
        text: overwrite
          ? `No ${LANG_NAMES[from]} text to translate.`
          : `Nothing to translate: every field with ${LANG_NAMES[from]} text already has ${LANG_NAMES[to]}.`,
        isError: false,
      })
      return
    }

    setMessage(undefined)
    setPending(to)
    let result: TranslateRecipeResult
    try {
      result = await translateRecipeContent(toTranslatable(snapshot, from), from, to)
    } catch {
      result = { success: false, error: 'Could not reach the server. Try again.' }
    } finally {
      setPending(undefined)
    }

    if (!result.success) {
      setMessage({ text: result.error, isError: true })
      return
    }

    // Read again: rows typed into while waiting count, rows added or removed don't fit
    const latest = getValues(['ingredientGroups', 'instructionGroups'])
    const current: Content = { ingredientGroups: latest[0], instructionGroups: latest[1] }
    if (shapeOf(current) !== shapeOf(snapshot)) {
      setMessage({
        text: 'Rows were added or removed while translating. Translate again.',
        isError: true,
      })
      return
    }

    const translated = translatedTexts(result.content)

    let filled = 0
    textFields(current).forEach(({ path, text }, index) => {
      const value = translated[index].trim()
      if (!value || !needsTranslation(text, from, to)) return

      setValue(`${path}.${to}` as `ingredientGroups.${number}.title.en`, value, {
        shouldDirty: true,
      })
      filled++
    })

    if (isSubmitted) await trigger(['ingredientGroups', 'instructionGroups'])

    onLangChange(to)
    setMessage({
      text: `Filled ${filled} ${filled === 1 ? 'field' : 'fields'} in ${LANG_NAMES[to]}. Check them before saving.`,
      isError: false,
    })
  }

  const buttonClass =
    'border-blue-gray hover:bg-blue-gray flex cursor-pointer items-center gap-1.5 rounded-sm border px-3 py-1.5 text-sm disabled:cursor-not-allowed disabled:opacity-50'

  return (
    <div className="bg-blue-gray-dark space-y-2 rounded-sm p-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-gray-light text-sm">Editing</span>
          <div role="group" aria-label="Language being edited" className="flex">
            {CONTENT_LANGS.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => onLangChange(option)}
                aria-pressed={lang === option}
                title={LANG_NAMES[option]}
                className={clsx(
                  'border-blue-gray relative cursor-pointer border px-3 py-1 text-sm font-semibold first:rounded-l-sm last:rounded-r-sm',
                  lang === option ? 'bg-orange text-off-black border-orange' : 'hover:bg-blue-gray'
                )}
              >
                {option.toUpperCase()}
                {option === 'en' && englishMissing && (
                  <span
                    className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-red-400"
                    aria-label="(missing text)"
                  />
                )}
              </button>
            ))}
          </div>
          {lang === 'en' && <span className="text-gray-light text-sm">required</span>}
          {lang === 'pl' && <span className="text-gray-light text-sm">optional</span>}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['pl', 'en'] as const).map((from) => {
            const to = from === 'pl' ? 'en' : 'pl'
            return (
              <button
                key={from}
                type="button"
                onClick={() => translate(from, to)}
                disabled={!!pending}
                className={buttonClass}
              >
                {pending === to ? <Spinner /> : <LanguageIcon className="h-4 w-4" aria-hidden />}
                Translate {from.toUpperCase()} → {to.toUpperCase()}
              </button>
            )
          })}
          <label className="text-gray-light flex cursor-pointer items-center gap-1.5 text-sm">
            <input
              type="checkbox"
              checked={overwrite}
              onChange={(event) => setOverwrite(event.target.checked)}
              className="accent-orange h-4 w-4"
            />
            Re-translate everything
          </label>
        </div>
      </div>

      {englishMissing && (
        <p role="alert" className="text-sm text-red-300">
          Some English text is missing: switch to EN, or translate from Polish.
        </p>
      )}
      {message && (
        <p
          role={message.isError ? 'alert' : 'status'}
          className={clsx('text-sm', message.isError ? 'text-red-300' : 'text-gray-light')}
        >
          {message.text}
        </p>
      )}
      {overwrite && (
        <p className="text-yellow text-sm">
          Translating will overwrite text already in the other language.
        </p>
      )}
    </div>
  )
}
