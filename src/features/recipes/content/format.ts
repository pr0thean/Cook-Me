import type { IngredientGroup, InstructionGroup } from './schema'
import { isWordUnit, unitLabel, type ContentLang, type UnitCode } from './units'

const amountFormats: Record<ContentLang, Intl.NumberFormat> = {
  en: new Intl.NumberFormat('en', { maximumFractionDigits: 1, useGrouping: false }),
  pl: new Intl.NumberFormat('pl', { maximumFractionDigits: 1, useGrouping: false }),
}

/**
 * An amount as shown: at most 1 decimal place, no trailing zeros, never `0` for a non-zero amount
 * (anything smaller shows as 0.1). Polish uses a decimal comma.
 */
export function roundAmount(amount: number) {
  const rounded = Math.round(amount * 10) / 10
  return amount > 0 && rounded < 0.1 ? 0.1 : rounded
}

/** `roundAmount` as text, e.g. 1.5 → "1.5" (en) / "1,5" (pl) */
export function formatAmount(amount: number, lang: ContentLang) {
  return amountFormats[lang].format(roundAmount(amount))
}

/**
 * "1,5 łyżki", "200 g", "3 cups of" — the amount and unit in front of an ingredient's name, either
 * may be missing
 */
export function formatQuantity(
  amount: number | undefined,
  unit: UnitCode | undefined,
  lang: ContentLang
) {
  const shown = amount === undefined ? undefined : roundAmount(amount)
  const parts = [
    shown === undefined ? undefined : amountFormats[lang].format(shown),
    unit && unitLabel(unit, shown, lang),
  ]

  // English word units read with "of": "2 bunches of asparagus", but "200 g asparagus"
  const of = lang === 'en' && unit && isWordUnit(unit) ? 'of' : undefined

  return [...parts, of].filter(Boolean).join(' ')
}

const POLISH_LETTERS = /[ąćęłńóśźż]/i

/**
 * Which language the content is written in, judged by Polish letters. Unit labels follow it, so a
 * Polish recipe says "2 łyżki" and an English one "2 tbsp".
 */
export function guessContentLang(
  ingredientGroups: IngredientGroup[],
  instructionGroups: InstructionGroup[]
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
