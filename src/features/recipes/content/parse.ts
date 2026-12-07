import { UNIT_LOOKUP, type UnitCode } from './units'

const UNICODE_FRACTIONS: Record<string, string> = {
  '½': '1/2',
  '⅓': '1/3',
  '⅔': '2/3',
  '¼': '1/4',
  '¾': '3/4',
  '⅕': '1/5',
  '⅖': '2/5',
  '⅗': '3/5',
  '⅘': '4/5',
  '⅙': '1/6',
  '⅚': '5/6',
  '⅛': '1/8',
  '⅜': '3/8',
  '⅝': '5/8',
  '⅞': '7/8',
}

const UNICODE_FRACTION_PATTERN = new RegExp(`[${Object.keys(UNICODE_FRACTIONS).join('')}]`, 'g')

/** "1½" → "1 1/2", "⅔" → "2/3", "2⁄3" → "2/3" */
function normalizeFractions(text: string) {
  return text
    .replace(/⁄/g, '/')
    .replace(UNICODE_FRACTION_PATTERN, (fraction) => ` ${UNICODE_FRACTIONS[fraction]}`)
    .replace(/^\s+/, '')
}

/** "1,5", "1.5", "2/3", "1 1/2" at the very start of the text */
const AMOUNT_PATTERN = /^(?:(\d+)\s+(\d+)\/(\d+)|(\d+)\/(\d+)|(\d+(?:[.,]\d+)?))/

/** Stored precision: 2/3 → 0.667 */
const round3 = (value: number) => Math.round(value * 1000) / 1000

/** Reads an `AMOUNT_PATTERN` match as a number */
function amountFromMatch(match: RegExpMatchArray) {
  const [, whole, mixedTop, mixedBottom, top, bottom, decimal] = match

  if (whole) return Number(whole) + Number(mixedTop) / Number(mixedBottom)
  if (top) return Number(top) / Number(bottom)
  return Number(decimal.replace(',', '.'))
}

/**
 * Parses an amount typed or pasted by hand: "1,5", "1.5", "⅔", "2/3", "1 1/2", "1½". Returns
 * `undefined` for anything else, including a zero denominator.
 */
export function parseAmount(text: string) {
  const normalized = normalizeFractions(text.trim()).replace(/\s+/g, ' ')
  const match = normalized.match(AMOUNT_PATTERN)
  if (!match || match[0] !== normalized) return undefined

  const amount = amountFromMatch(match)
  return Number.isFinite(amount) ? round3(amount) : undefined
}

/**
 * An amount as an editable string. Thirds come back as fractions ("2/3"), since 0.667 is just how
 * they're stored; everything else as a decimal.
 */
export function amountToInput(amount: number | undefined) {
  if (amount === undefined) return ''

  const whole = Math.floor(amount)
  const rest = round3(amount - whole)
  const third = rest === 0.333 ? '1/3' : rest === 0.667 ? '2/3' : undefined

  if (third) return whole ? `${whole} ${third}` : third
  return String(amount)
}

export type ParsedIngredient = {
  amount?: number
  unit?: UnitCode
  name: string
  note?: string
}

const BULLET_PATTERN = /^[-*•·–—]\s*/

/**
 * Parses one pasted ingredient line, e.g. "1,5 kg kwaśnych jabłek, jak Golden Delicious" →
 * 1.5 / kg / "kwaśnych jabłek" / note "jak Golden Delicious". A trailing "(…)" also becomes the
 * note. "Tagliatelle - 400 g" reads the quantity after the dash. "3 szklanki (400 g) mąki" becomes 400 g of "mąki" (one unit per line). Ranges
 * ("2-3 jabłka") are not supported, so such lines keep everything in the name.
 */
export function parseIngredientLine(line: string): ParsedIngredient {
  const original = line.trim().replace(BULLET_PATTERN, '').trim()
  let rest = normalizeFractions(original)

  let amount: number | undefined
  const amountMatch = rest.match(AMOUNT_PATTERN)
  const afterAmount = amountMatch ? rest.slice(amountMatch[0].length) : ''

  if (amountMatch && !/^\s*[-–—]\s*\d/.test(afterAmount)) {
    const value = amountFromMatch(amountMatch)
    if (Number.isFinite(value) && value > 0) {
      amount = round3(value)
      rest = afterAmount.trim()
    }
  } else if (amountMatch) {
    // A range: keep the line as written
    return { name: original }
  }

  let unit: UnitCode | undefined
  const unitMatch = rest.match(/^([^\s\d(),]+)(?=\s|$)/)
  const unitCode = unitMatch && UNIT_LOOKUP.get(unitMatch[1].toLowerCase().replace(/\.$/, ''))

  if (unitCode) {
    unit = unitCode
    // "2 bunches of asparagus": the "of" is added back when shown (see `formatQuantity`)
    rest = rest
      .slice(unitMatch[0].length)
      .trim()
      .replace(/^of\s+/i, '')
  }

  // "3 szklanki (400 g) mąki" is stored as 400 g: the measured amount in brackets wins
  const measured = rest.match(/^\(\s*([^()]*?\d[^()]*?)\s*([^\s\d().,]+)\.?\s*\)\s*/)
  const measuredAmount = measured ? parseAmount(measured[1]) : undefined
  const measuredUnit = measured ? UNIT_LOOKUP.get(measured[2].toLowerCase()) : undefined

  if (measured && measuredAmount && measuredUnit) {
    amount = measuredAmount
    unit = measuredUnit
    rest = rest.slice(measured[0].length)

    // "1 (240 ml) szklanki śmietany": drop the unit the bracket replaces
    const leftover = rest.match(/^([^\s\d(),]+)(?=\s|$)/)
    if (leftover && UNIT_LOOKUP.has(leftover[1].toLowerCase().replace(/\.$/, ''))) {
      rest = rest.slice(leftover[0].length).trim()
    }
  }

  let name = rest
  let note: string | undefined

  // "Tagliatelle pasta - 400 g", "eggs - 2": the quantity after a dash
  const trailing = name.match(/\s+[-–—]\s+([^-–—]+)$/)
  const trailingQuantity = trailing && parseQuantity(trailing[1])

  if (amount === undefined && !unit && trailing?.index && trailingQuantity) {
    amount = trailingQuantity.amount
    unit = trailingQuantity.unit
    name = name.slice(0, trailing.index).trim()
  }

  const commaIndex = name.indexOf(',')
  const parenMatch = name.match(/\s*\(([^()]*)\)\s*$/)
  const dashMatch = name.match(/\s+[-–—]\s+(.+)$/)

  if ((amount !== undefined || unit) && commaIndex > 0) {
    note = name.slice(commaIndex + 1).trim() || undefined
    name = name.slice(0, commaIndex).trim()
  } else if (parenMatch && parenMatch.index) {
    note = parenMatch[1].trim() || undefined
    name = name.slice(0, parenMatch.index).trim()
  } else if (dashMatch && dashMatch.index) {
    // "Parmesan for sprinkling - optional"
    note = dashMatch[1].trim()
    name = name.slice(0, dashMatch.index).trim()
  }

  // Nothing left for the name (e.g. "200 g"): keep the line whole for review
  if (!name) return { name: original }

  return { amount, unit, name, note }
}

/** Text that is only a quantity: "400 g", "50g", "2", "1 pc.", "3 tbsp." */
function parseQuantity(text: string) {
  const normalized = normalizeFractions(text.trim())
  const match = normalized.match(AMOUNT_PATTERN)
  if (!match) return undefined

  const amount = amountFromMatch(match)
  if (!Number.isFinite(amount) || amount <= 0) return undefined

  const rest = normalized.slice(match[0].length).trim().toLowerCase().replace(/\.$/, '')
  const unit = rest ? UNIT_LOOKUP.get(rest) : undefined
  if (rest && !unit) return undefined

  return { amount: round3(amount), unit }
}

/** One ingredient per non-empty line */
export function parseIngredientLines(text: string) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map(parseIngredientLine)
}

/** "1.", "2)", "Krok 3:", "Step 4 -" and bullets in front of a step */
const STEP_PREFIX_PATTERN = /^(?:(?:krok|step)\s*\d+\s*[:.)-]?|\d+\s*[.)]|[-*•·–—])\s*/i

/** Text that is nothing but a step label, e.g. a "Step 2" or "Krok 2:" heading */
export const STEP_LABEL_PATTERN = /^(?:krok|step)\s*\d+\s*[:.)-]?$/i

/** One step's text: lines trimmed (line breaks kept), numbering/bullet in front removed */
export function cleanStep(text: string) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n')
    .replace(STEP_PREFIX_PATTERN, '')
    .trim()
}

/**
 * Splits pasted instructions into steps: one step per paragraph (blank-line separated). Text
 * without blank lines is taken one step per line.
 */
export function parseSteps(text: string) {
  const normalized = text.replace(/\r\n?/g, '\n').trim()
  if (!normalized) return []

  const chunks = /\n\s*\n/.test(normalized) ? normalized.split(/\n\s*\n/) : normalized.split('\n')

  return chunks
    .map((chunk) =>
      chunk
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .join(' ')
        .replace(STEP_PREFIX_PATTERN, '')
        .trim()
    )
    .filter(Boolean)
}
