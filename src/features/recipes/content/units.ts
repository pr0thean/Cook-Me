/** Languages ingredient text can be shown in */
export type ContentLang = 'en' | 'pl'

/** A label for every plural category the language uses (`Intl.PluralRules`) */
type PluralLabels = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string }

type UnitDefinition = {
  /** Plural forms. English uses `one`/`other`; Polish `one`/`few`/`many`/`other` (fractions) */
  labels: Record<ContentLang, PluralLabels>
  /** Extra spellings the paste parser recognises, lowercase, without a trailing dot */
  aliases: string[]
}

/** A label that never changes with the amount, e.g. "g" */
const same = (label: string): PluralLabels => ({ other: label })

/**
 * The fixed list of units. Adding one means adding an entry here; the code is what gets stored, so
 * an existing code must never be renamed or removed while recipes use it.
 */
export const UNITS = {
  g: {
    labels: { en: same('g'), pl: same('g') },
    aliases: ['gr', 'gram', 'grams', 'gramy', 'gramów'],
  },
  dag: {
    labels: { en: same('dag'), pl: same('dag') },
    aliases: ['dkg'],
  },
  kg: {
    labels: { en: same('kg'), pl: same('kg') },
    aliases: ['kilogram', 'kilograms', 'kilogramy', 'kilogramów'],
  },
  ml: {
    labels: { en: same('ml'), pl: same('ml') },
    aliases: ['milliliter', 'milliliters', 'millilitre', 'millilitres', 'mililitr', 'mililitrów'],
  },
  l: {
    labels: { en: same('l'), pl: same('l') },
    aliases: ['liter', 'liters', 'litre', 'litres', 'litr', 'litry', 'litra', 'litrów'],
  },
  tsp: {
    labels: {
      en: same('tsp'),
      pl: { one: 'łyżeczka', few: 'łyżeczki', many: 'łyżeczek', other: 'łyżeczki' },
    },
    aliases: ['teaspoon', 'teaspoons', 'łyżeczka', 'łyżeczki', 'łyżeczek', 'łyżeczkę'],
  },
  tbsp: {
    labels: {
      en: same('tbsp'),
      pl: { one: 'łyżka', few: 'łyżki', many: 'łyżek', other: 'łyżki' },
    },
    aliases: ['tablespoon', 'tablespoons', 'spoon', 'spoons', 'łyżka', 'łyżki', 'łyżek', 'łyżkę'],
  },
  cup: {
    labels: {
      en: { one: 'cup', other: 'cups' },
      pl: { one: 'szklanka', few: 'szklanki', many: 'szklanek', other: 'szklanki' },
    },
    aliases: ['cups', 'szklanka', 'szklanki', 'szklanek', 'szklankę', 'szkl'],
  },
  pcs: {
    labels: { en: same('pcs'), pl: same('szt.') },
    aliases: ['pc', 'piece', 'pieces', 'szt', 'sztuka', 'sztuki', 'sztuk', 'sztukę'],
  },
  pinch: {
    labels: {
      en: { one: 'pinch', other: 'pinches' },
      pl: { one: 'szczypta', few: 'szczypty', many: 'szczypt', other: 'szczypty' },
    },
    aliases: ['pinches', 'szczypta', 'szczypty', 'szczypt', 'szczyptę'],
  },
  clove: {
    labels: {
      en: { one: 'clove', other: 'cloves' },
      pl: { one: 'ząbek', few: 'ząbki', many: 'ząbków', other: 'ząbka' },
    },
    aliases: ['cloves', 'ząbek', 'ząbki', 'ząbków', 'ząbka'],
  },
  slice: {
    labels: {
      en: { one: 'slice', other: 'slices' },
      pl: { one: 'plaster', few: 'plastry', many: 'plastrów', other: 'plastra' },
    },
    aliases: ['slices', 'plaster', 'plastry', 'plastrów', 'plasterek', 'plasterki', 'plasterków'],
  },
  can: {
    labels: {
      en: { one: 'can', other: 'cans' },
      pl: { one: 'puszka', few: 'puszki', many: 'puszek', other: 'puszki' },
    },
    aliases: ['cans', 'puszka', 'puszki', 'puszek', 'puszkę'],
  },
  pack: {
    labels: {
      en: { one: 'pack', other: 'packs' },
      pl: { one: 'opakowanie', few: 'opakowania', many: 'opakowań', other: 'opakowania' },
    },
    aliases: ['packs', 'package', 'packages', 'opakowanie', 'opakowania', 'opakowań', 'op'],
  },
  bunch: {
    labels: {
      en: { one: 'bunch', other: 'bunches' },
      pl: { one: 'pęczek', few: 'pęczki', many: 'pęczków', other: 'pęczka' },
    },
    aliases: ['bunches', 'pęczek', 'pęczki', 'pęczków', 'pęczka'],
  },
  handful: {
    labels: {
      en: { one: 'handful', other: 'handfuls' },
      pl: { one: 'garść', few: 'garście', many: 'garści', other: 'garści' },
    },
    aliases: ['handfuls', 'garść', 'garście', 'garści'],
  },
} satisfies Record<string, UnitDefinition>

export type UnitCode = keyof typeof UNITS

export const UNIT_CODES = Object.keys(UNITS) as [UnitCode, ...UnitCode[]]

/** Every spelling (code, labels, aliases) → unit code, for the paste parser */
export const UNIT_LOOKUP: ReadonlyMap<string, UnitCode> = (() => {
  const lookup = new Map<string, UnitCode>()

  for (const code of UNIT_CODES) {
    const unit: UnitDefinition = UNITS[code]
    const labels = [...Object.values(unit.labels.en), ...Object.values(unit.labels.pl)]

    for (const spelling of [code, ...labels, ...unit.aliases]) {
      const key = spelling.toLowerCase().replace(/\.$/, '')
      if (!lookup.has(key)) lookup.set(key, code)
    }
  }

  return lookup
})()

const pluralRules: Record<ContentLang, Intl.PluralRules> = {
  en: new Intl.PluralRules('en'),
  pl: new Intl.PluralRules('pl'),
}

/**
 * The unit's label for a shown amount, e.g. 1 → "łyżka", 2 → "łyżki", 5 → "łyżek", 1.5 → "łyżki".
 * Pass the amount as displayed (already rounded), so the form matches the number next to it.
 * Without an amount it uses the singular.
 */
export function unitLabel(code: UnitCode, amount: number | undefined, lang: ContentLang) {
  const labels: PluralLabels = UNITS[code].labels[lang]
  // Without a number it reads as one: "szczypta soli", "pinch of salt"
  if (amount === undefined) return labels.one ?? labels.other

  return labels[pluralRules[lang].select(amount)] ?? labels.other
}

/** A unit written as a word in English ("cup", "clove"), not an abbreviation ("g", "tbsp") */
export function isWordUnit(code: UnitCode) {
  const labels: PluralLabels = UNITS[code].labels.en
  return labels.one !== undefined
}
