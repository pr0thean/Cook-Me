'use server'

import { z } from 'zod'
import { requireAdmin } from '@/lib/auth'
import {
  translatableContentSchema,
  translateRecipe,
  TranslationError,
  type TranslatedContent,
} from '@/lib/translate'

const langSchema = z.enum(['en', 'pl'])

export type TranslateRecipeResult =
  { success: true; content: TranslatedContent } | { success: false; error: string }

/** Translates the recipe form's texts for the "Translate" buttons. Nothing is saved. */
export async function translateRecipeContent(
  content: unknown,
  from: unknown,
  to: unknown
): Promise<TranslateRecipeResult> {
  await requireAdmin()

  const parsed = z
    .object({ content: translatableContentSchema, from: langSchema, to: langSchema })
    .safeParse({ content, from, to })

  if (!parsed.success || parsed.data.from === parsed.data.to) {
    return { success: false, error: 'Nothing to translate' }
  }

  try {
    return {
      success: true,
      content: await translateRecipe(parsed.data.content, parsed.data.from, parsed.data.to),
    }
  } catch (error) {
    if (error instanceof TranslationError) return { success: false, error: error.message }
    console.error('Error translating recipe:', error)
    return { success: false, error: 'Translation failed' }
  }
}
