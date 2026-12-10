/**
 * Converts the old Tiptap recipe documents into structured groups. Used only by
 * `2026-12-01-migrate-recipe-content.ts`; delete both once the migration is done.
 */
import {
  cleanStep,
  parseIngredientLine,
  STEP_LABEL_PATTERN,
} from '../../src/features/recipes/content/parse'
import type {
  LegacyIngredientGroup as IngredientGroup,
  LegacyInstructionGroup as InstructionGroup,
} from '../../src/features/recipes/content/legacy'

/** The part of a Tiptap/ProseMirror JSON node this conversion reads */
export type TiptapNode = {
  type: string
  text?: string
  content?: TiptapNode[]
}

/** Plain text of a node; hard breaks become newlines */
function textOf(node: TiptapNode): string {
  if (node.type === 'text') return node.text ?? ''
  if (node.type === 'hardBreak') return '\n'
  return (node.content ?? []).map(textOf).join('')
}

/** Text of each list item, nested lists flattened into their own entries */
function listItems(list: TiptapNode): string[] {
  return (list.content ?? []).flatMap((item) => {
    const own = (item.content ?? [])
      .filter((child) => !isList(child))
      .map(textOf)
      .join('\n')
    const nested = (item.content ?? []).filter(isList).flatMap(listItems)
    return [own, ...nested]
  })
}

const isList = (node: TiptapNode) => node.type === 'bulletList' || node.type === 'orderedList'

/** A short paragraph ending with ":" (e.g. "Ciasto:") reads as a group title */
function asTitle(text: string) {
  const trimmed = text.trim()
  return trimmed.length <= 60 && /:$/.test(trimmed) && !trimmed.includes('\n')
    ? trimmed.slice(0, -1).trim()
    : undefined
}

/**
 * A paragraph's text split into separate entries: at blank lines (two hard breaks) and before
 * numbered lines ("2. …"), so steps typed into one paragraph with line breaks come apart
 */
function splitParagraph(text: string) {
  const pieces: string[][] = []

  for (const chunk of text.split(/\n\s*\n/)) {
    let current: string[] = []
    pieces.push(current)

    for (const line of chunk.split('\n')) {
      if (/^\s*\d+\s*[.)]\s/.test(line) && current.length) {
        current = []
        pieces.push(current)
      }
      current.push(line)
    }
  }

  return pieces.map((lines) => lines.join('\n').trim()).filter(Boolean)
}

/** A run of lines, a group title, or a "Step 2" label that starts a new step */
type Block = { title: string } | { lines: string[] } | { stepLabel: true }

/** The document as a flat list of group titles and runs of lines */
function blocks(doc: unknown): { blocks: Block[]; warnings: string[] } {
  const warnings: string[] = []
  const nodes = (doc as TiptapNode | null)?.content ?? []

  const result = nodes.flatMap((node): Block[] => {
    const ownText = textOf(node).trim()
    if (
      (node.type === 'heading' || node.type === 'paragraph') &&
      STEP_LABEL_PATTERN.test(ownText)
    ) {
      return [{ stepLabel: true }]
    }
    if (node.type === 'heading') return [{ title: ownText }]
    if (isList(node)) return [{ lines: listItems(node) }]

    if (node.type === 'paragraph') {
      const text = textOf(node)
      const title = asTitle(text)
      if (title) {
        warnings.push(`Paragraph "${text.trim()}" taken as a group title`)
        return [{ title }]
      }
      return [{ lines: splitParagraph(text) }]
    }

    const text = textOf(node).trim()
    if (text) warnings.push(`Unexpected "${node.type}" block read as text: "${text}"`)
    return [{ lines: [text] }]
  })

  return { blocks: result, warnings }
}

/** Groups blocks under their titles; text before the first title goes in an untitled group */
function grouped<T>(input: Block[], toItems: (lines: string[]) => T[]) {
  const groups: { title?: string; items: T[] }[] = []
  const warnings: string[] = []

  for (const block of input) {
    if ('stepLabel' in block) continue
    if ('title' in block) {
      const last = groups.at(-1)
      if (last && last.items.length === 0 && !last.title) last.title = block.title || undefined
      else groups.push({ title: block.title || undefined, items: [] })
      continue
    }

    const items = toItems(block.lines.map((line) => line.trim()).filter(Boolean))
    if (!items.length) continue
    if (!groups.length) groups.push({ items: [] })
    groups.at(-1)!.items.push(...items)
  }

  for (const group of groups) {
    if (!group.items.length) warnings.push(`Heading "${group.title}" has nothing under it: dropped`)
  }

  return { groups: groups.filter((group) => group.items.length > 0), warnings }
}

/** Old ingredients document → ingredient groups. Every line goes through the paste parser. */
export function convertIngredients(doc: unknown) {
  const read = blocks(doc)
  const lines = (input: string[]) => input.flatMap((line) => line.split('\n'))
  const { groups, warnings } = grouped(read.blocks, (input) =>
    lines(input)
      .map((line) => line.trim())
      .filter(Boolean)
      .map(parseIngredientLine)
  )

  const ingredientGroups: IngredientGroup[] = groups.map((group) => ({
    title: group.title,
    items: group.items,
  }))

  return { ingredientGroups, warnings: [...read.warnings, ...warnings] }
}

/**
 * Everything between a "Step N" label and the next label or title becomes one step, its paragraphs
 * kept as lines. Without labels nothing changes.
 */
function mergeLabelledSteps(input: Block[]) {
  const result: Block[] = []
  const labelled = new Set<Block>()
  let current: string[] | undefined

  for (const block of input) {
    if ('stepLabel' in block) {
      current = []
      const merged = { lines: current }
      labelled.add(merged)
      result.push(merged)
    } else if ('title' in block) {
      current = undefined
      result.push(block)
    } else if (current) {
      current.push(...block.lines)
    } else {
      result.push(block)
    }
  }

  return result.map((block) =>
    labelled.has(block) && 'lines' in block
      ? { lines: block.lines.length ? [block.lines.join('\n')] : [] }
      : block
  )
}

/**
 * Old instruction document → instruction groups: each paragraph or list item is one step, or
 * everything under a "Step N" heading when the recipe uses those
 */
export function convertInstructions(doc: unknown) {
  const read = blocks(doc)
  const steps = (input: string[]) => input.map(cleanStep).filter(Boolean)
  const { groups, warnings } = grouped(mergeLabelledSteps(read.blocks), steps)

  // A short first line over more text ("Rady/porady ⏎ …") is likely a heading or tips, not a step
  for (const group of groups) {
    for (const step of group.items) {
      const [first, ...more] = step.split('\n')
      if (more.length && first.length <= 40 && !/[.!?:,;]$/.test(first)) {
        warnings.push(`Step starting "${first}" looks like a heading or tips: check it`)
      }
    }
  }

  const instructionGroups: InstructionGroup[] = groups.map((group) => ({
    title: group.title,
    steps: group.items,
  }))

  return { instructionGroups, warnings: [...read.warnings, ...warnings] }
}
