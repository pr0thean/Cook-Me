import 'server-only'

import { z } from 'zod'
import { LANG_NAMES } from '@/features/recipes/content/localized'
import type { ContentLang } from '@/features/recipes/content/units'

/*
 * Recipe translation. Everything provider-specific (Gemini today) stays in this file, so switching
 * to DeepL or Claude means rewriting `translateRecipe` only.
 */

/**
 * Gemini 3.6 Flash: fast and token-efficient. 3.8 Flash took over a minute per recipe; if this one
 * is still slow, `gemini-3.5-flash-lite` is the lowest-latency option. Check the model list and free-tier limits at
 * https://ai.google.dev/gemini-api/docs/models and https://ai.google.dev/gemini-api/docs/rate-limits
 */
const GEMINI_MODEL = 'gemini-3.6-flash'
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`

/** How long to wait for the model's answer */
const TIMEOUT_MS = 180_000

/** The texts of a recipe in one language. Empty strings are left empty. */
export const translatableContentSchema = z.object({
  ingredientGroups: z
    .array(
      z.object({
        title: z.string().max(200),
        items: z
          .array(
            z.object({
              /** Context only, e.g. "2 łyżki": helps pick the grammatical form of the name */
              quantity: z.string().max(50).optional(),
              name: z.string().max(200),
              note: z.string().max(200),
            })
          )
          .max(100),
      })
    )
    .max(20),
  instructionGroups: z
    .array(
      z.object({
        title: z.string().max(200),
        steps: z.array(z.string().max(2000)).max(100),
      })
    )
    .max(20),
})

export type TranslatableContent = z.infer<typeof translatableContentSchema>

/** What the model returns: the same structure without the quantities */
const translatedContentSchema = z.object({
  ingredientGroups: z.array(
    z.object({
      title: z.string(),
      items: z.array(z.object({ name: z.string(), note: z.string() })),
    })
  ),
  instructionGroups: z.array(z.object({ title: z.string(), steps: z.array(z.string()) })),
})

export type TranslatedContent = z.infer<typeof translatedContentSchema>

/** `translatedContentSchema` as the JSON Schema Gemini's structured output takes */
const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    ingredientGroups: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: { name: { type: 'string' }, note: { type: 'string' } },
              required: ['name', 'note'],
            },
          },
        },
        required: ['title', 'items'],
      },
    },
    instructionGroups: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          steps: { type: 'array', items: { type: 'string' } },
        },
        required: ['title', 'steps'],
      },
    },
  },
  required: ['ingredientGroups', 'instructionGroups'],
}

/** A translation that failed in a way worth showing to the admin as is */
export class TranslationError extends Error {}

/** The instructions sent with the recipe */
function buildPrompt(content: TranslatableContent, from: ContentLang, to: ContentLang) {
  return `Translate this home-cooking recipe's ingredient list and steps from ${LANG_NAMES[from]} to ${LANG_NAMES[to]}.

Rules:
- Write natural cooking language, as a recipe written in ${LANG_NAMES[to]} would.
- Return the same structure: the same number of groups, items and steps, in the same order. Leave out "quantity".
- An empty string stays an empty string. Don't add text that isn't in the original.
- "quantity" is shown in front of the ingredient's "name" (e.g. "2 tbsp" + name). Translate only the name, without the quantity, in the form that reads naturally right after it${to === 'pl' ? ' (in Polish usually the genitive, e.g. "mąki", "jabłek")' : ''}.
- "note" is a short remark shown after the name, e.g. "optional".
- Keep numbers, temperatures and times as written. Don't convert units.
- Group titles are short headings, e.g. "Dough".

Recipe:
${JSON.stringify(content, null, 2)}`
}

/** True when the translation has exactly the source's groups, items and steps */
function hasSameShape(source: TranslatableContent, result: TranslatedContent) {
  return (
    source.ingredientGroups.length === result.ingredientGroups.length &&
    source.ingredientGroups.every(
      (group, index) => group.items.length === result.ingredientGroups[index].items.length
    ) &&
    source.instructionGroups.length === result.instructionGroups.length &&
    source.instructionGroups.every(
      (group, index) => group.steps.length === result.instructionGroups[index].steps.length
    )
  )
}

type GeminiResponse = {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[]
  error?: { message?: string }
}

/**
 * Translates a recipe's texts from one language to another in one request. Returns the same
 * structure with every text translated (empty ones stay empty). Throws `TranslationError` with a
 * message fit for the admin when the provider fails or answers with something unusable.
 */
export async function translateRecipe(
  content: TranslatableContent,
  from: ContentLang,
  to: ContentLang
): Promise<TranslatedContent> {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) throw new TranslationError('Translation is not set up: GEMINI_API_KEY is missing')

  const startedAt = Date.now()
  let response: Response
  try {
    response = await fetch(GEMINI_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [{ parts: [{ text: buildPrompt(content, from, to) }] }],
        generationConfig: {
          responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema: RESPONSE_SCHEMA } },
          thinkingConfig: { thinkingLevel: 'low' },
        },
      }),
      // A whole recipe can take the model well over a minute
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      console.error(`Translation timed out after ${TIMEOUT_MS / 1000} s`)
      throw new TranslationError('The translation took too long. Try again.')
    }
    console.error('Translation request failed:', error)
    throw new TranslationError('Could not reach the translation service. Try again.')
  }

  console.info(`Translation answered in ${((Date.now() - startedAt) / 1000).toFixed(1)} s`)

  const body = (await response.json().catch(() => ({}))) as GeminiResponse

  if (!response.ok) {
    console.error('Translation failed:', response.status, body.error?.message)
    throw new TranslationError(
      response.status === 429
        ? 'Translation limit reached. Wait a minute and try again.'
        : `Translation failed: ${body.error?.message ?? `HTTP ${response.status}`}`
    )
  }

  const text = body.candidates?.[0]?.content?.parts
    ?.filter((part) => !part.thought)
    .map((part) => part.text ?? '')
    .join('')

  let parsed: unknown
  try {
    parsed = JSON.parse(text ?? '')
  } catch {
    console.error('Translation returned no JSON:', text)
    throw new TranslationError('The translation came back empty. Try again.')
  }

  const result = translatedContentSchema.safeParse(parsed)
  if (!result.success || !hasSameShape(content, result.data)) {
    console.error('Translation returned another structure:', text)
    throw new TranslationError("The translation didn't match the recipe. Try again.")
  }

  return result.data
}
