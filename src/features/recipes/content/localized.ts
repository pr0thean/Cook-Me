import type { IngredientGroup, InstructionGroup, LocalizedText } from './schema'
import type { ContentLang } from './units'

export const CONTENT_LANGS: readonly ContentLang[] = ['en', 'pl']

export const LANG_NAMES: Record<ContentLang, string> = { en: 'English', pl: 'Polish' }

/** The language that isn't `lang` */
export function otherLang(lang: ContentLang): ContentLang {
  return lang === 'en' ? 'pl' : 'en'
}

/** The text in `lang`, or in the other language when it has none in `lang` */
export function pickText(text: LocalizedText | undefined, lang: ContentLang) {
  return text?.[lang] ?? text?.[otherLang(lang)]
}

/** Every localized text in the content: titles, names, notes and steps */
function allTexts(ingredientGroups: IngredientGroup[], instructionGroups: InstructionGroup[]) {
  return [
    ...ingredientGroups.flatMap((group) => [
      group.title,
      ...group.items.flatMap((item) => [item.name, item.note]),
    ]),
    ...instructionGroups.flatMap((group) => [group.title, ...group.steps]),
  ].filter((text): text is LocalizedText => text !== undefined)
}

/** Which languages the content has any text in */
export function contentLanguages(
  ingredientGroups: IngredientGroup[],
  instructionGroups: InstructionGroup[]
): Record<ContentLang, boolean> {
  const texts = allTexts(ingredientGroups, instructionGroups)
  return {
    en: texts.some((text) => text.en !== undefined),
    pl: texts.some((text) => text.pl !== undefined),
  }
}
