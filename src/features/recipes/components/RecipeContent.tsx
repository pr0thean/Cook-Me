'use client'

import { MinusIcon, PlusIcon } from '@heroicons/react/24/outline'
import clsx from 'clsx'
import { useState } from 'react'
import { useWakeLock } from '@/hooks/useWakeLock'
import { formatQuantity } from '../content/format'
import { CONTENT_LANGS, contentLanguages, LANG_NAMES, pickText } from '../content/localized'
import type { IngredientGroup, InstructionGroup } from '../content/schema'
import type { ContentLang } from '../content/units'
import { useContentLang } from '../useContentLang'

type Props = {
  ingredientGroups: IngredientGroup[]
  instructionGroups: InstructionGroup[]
  /** What the amounts are for; no servings stepper when null */
  servings: number | null
}

/**
 * The cooking part of a recipe page: ingredients scaled to the chosen servings, numbered steps, both
 * with checkboxes that cross a line out, in English or Polish (a toggle, remembered). Only the
 * language choice is saved; a reload starts the rest fresh. Keeps the screen on while open.
 */
export function RecipeContent({ ingredientGroups, instructionGroups, servings }: Props) {
  const [chosenServings, setChosenServings] = useState(servings)
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set())
  const [chosenLang, setChosenLang] = useContentLang()

  useWakeLock()

  // A recipe in one language only (e.g. migrated Polish ones) is shown in it, without the toggle.
  // A text missing in the chosen language falls back to the other one (see `pickText`).
  const languages = contentLanguages(ingredientGroups, instructionGroups)
  const isBilingual = languages.en && languages.pl
  const lang: ContentLang = isBilingual ? chosenLang : languages.pl ? 'pl' : 'en'

  const factor = servings && chosenServings ? chosenServings / servings : 1

  const toggle = (key: string) =>
    setTicked((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  return (
    <div lang={lang} className="space-y-6 md:space-y-8">
      {isBilingual && <LanguageToggle value={lang} onChange={setChosenLang} />}

      {ingredientGroups.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl font-semibold" lang="en">
              Ingredients
            </h2>
            {servings && chosenServings && (
              <ServingsStepper
                value={chosenServings}
                original={servings}
                onChange={setChosenServings}
              />
            )}
          </div>

          {ingredientGroups.map((group, groupIndex) => (
            <div key={groupIndex} className="space-y-2">
              {group.title && (
                <h3 className="text-lg font-semibold">{pickText(group.title, lang)}</h3>
              )}
              <ul className="space-y-1">
                {group.items.map((item, itemIndex) => {
                  const key = `i-${groupIndex}-${itemIndex}`
                  const quantity = formatQuantity(
                    item.amount === undefined ? undefined : item.amount * factor,
                    item.unit,
                    lang
                  )

                  return (
                    <li key={key}>
                      <CheckableRow id={key} done={ticked.has(key)} onToggle={() => toggle(key)}>
                        {quantity && <span className="font-semibold">{quantity} </span>}
                        {pickText(item.name, lang)}
                        {item.note && (
                          <span className="text-gray">, {pickText(item.note, lang)}</span>
                        )}
                      </CheckableRow>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </section>
      )}

      {instructionGroups.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-2xl font-semibold" lang="en">
            Instruction
          </h2>

          {instructionGroups.map((group, groupIndex) => (
            <div key={groupIndex} className="space-y-2">
              {group.title && (
                <h3 className="text-lg font-semibold">{pickText(group.title, lang)}</h3>
              )}
              <ol className="space-y-2">
                {group.steps.map((step, stepIndex) => {
                  const key = `s-${groupIndex}-${stepIndex}`

                  return (
                    <li key={key}>
                      <CheckableRow
                        id={key}
                        done={ticked.has(key)}
                        onToggle={() => toggle(key)}
                        marker={
                          <span className="bg-orange text-off-black flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums">
                            {stepIndex + 1}
                          </span>
                        }
                      >
                        <span className="whitespace-pre-line">{pickText(step, lang)}</span>
                      </CheckableRow>
                    </li>
                  )
                })}
              </ol>
            </div>
          ))}
        </section>
      )}
    </div>
  )
}

/** EN / PL switch for the recipe's ingredients and steps */
function LanguageToggle({
  value,
  onChange,
}: {
  value: ContentLang
  onChange: (lang: ContentLang) => void
}) {
  return (
    <div className="flex justify-end">
      <div role="group" aria-label="Recipe language" className="flex" lang="en">
        {CONTENT_LANGS.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => onChange(option)}
            aria-pressed={value === option}
            title={LANG_NAMES[option]}
            className={clsx(
              'border-gray-light cursor-pointer border px-3 py-1 text-sm font-semibold first:rounded-l-full last:rounded-r-full',
              value === option ? 'bg-orange border-orange text-off-black' : 'hover:bg-gray-lighter'
            )}
          >
            {option.toUpperCase()}
          </button>
        ))}
      </div>
    </div>
  )
}

/**
 * A line with a checkbox in front: ticking it crosses the line out. Only the checkbox toggles, so
 * the text stays selectable.
 */
function CheckableRow({
  id,
  done,
  onToggle,
  marker,
  children,
}: {
  id: string
  done: boolean
  onToggle: () => void
  /** Shown between the checkbox and the text, e.g. the step number */
  marker?: React.ReactNode
  children: React.ReactNode
}) {
  const textId = `${id}-text`

  return (
    <div className="flex items-start gap-3 py-1">
      <input
        type="checkbox"
        checked={done}
        onChange={onToggle}
        aria-labelledby={textId}
        className="accent-orange mt-1 h-5 w-5 shrink-0 cursor-pointer"
      />
      {marker}
      <div
        id={textId}
        className={clsx('pt-0.5 transition-opacity', done && 'line-through opacity-40')}
      >
        {children}
      </div>
    </div>
  )
}

/** − / + for the number of servings, with a reset back to the recipe's own */
function ServingsStepper({
  value,
  original,
  onChange,
}: {
  value: number
  original: number
  onChange: (value: number) => void
}) {
  const buttonClass =
    'border-gray-light hover:bg-gray-lighter flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border disabled:cursor-not-allowed disabled:opacity-40'

  return (
    <div className="flex flex-col items-center gap-1" lang="en">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onChange(value - 1)}
          disabled={value <= 1}
          aria-label="Fewer servings"
          className={buttonClass}
        >
          <MinusIcon className="h-4 w-4" strokeWidth={2} />
        </button>
        <span className="min-w-24 text-center font-semibold tabular-nums" aria-live="polite">
          {value} {value === 1 ? 'serving' : 'servings'}
        </span>
        <button
          type="button"
          onClick={() => onChange(value + 1)}
          aria-label="More servings"
          className={buttonClass}
        >
          <PlusIcon className="h-4 w-4" strokeWidth={2} />
        </button>
      </div>
      {/* Space kept when hidden, so the list doesn't jump when it appears */}
      <button
        type="button"
        onClick={() => onChange(original)}
        className={clsx(
          'text-blue-gray cursor-pointer text-sm underline',
          value === original && 'invisible'
        )}
      >
        reset
      </button>
    </div>
  )
}
