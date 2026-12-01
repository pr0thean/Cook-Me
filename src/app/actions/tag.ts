'use server'

import { revalidatePath } from 'next/cache'
import { Prisma, type Tag } from '@/generated/prisma/client'
import { requireAdmin } from '@/lib/auth'
import { prismaClient } from '@/lib/prismaClient'

type Result<T = object> = ({ success: true } & T) | { success: false; error: string }

/** Tags show up on cards, filters and recipe pages, so any change refreshes the whole site */
function revalidateAll() {
  revalidatePath('/', 'layout')
}

function cleanName(name: string) {
  return name.trim().replace(/\s+/g, ' ')
}

function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}

/** Creates a tag and returns it, so the recipe form can select it right away */
export async function createTag(rawName: string): Promise<Result<{ tag: Tag }>> {
  await requireAdmin()

  const name = cleanName(rawName)
  if (!name) return { success: false, error: 'Name is required' }

  try {
    const tag = await prismaClient.tag.create({ data: { name } })

    revalidateAll()
    return { success: true, tag }
  } catch (error) {
    if (isUniqueViolation(error)) return { success: false, error: 'This tag already exists' }

    console.error('Error creating tag:', error)
    return { success: false, error: 'Failed to create the tag' }
  }
}

export async function renameTag(tagId: number, rawName: string): Promise<Result> {
  await requireAdmin()

  const name = cleanName(rawName)
  if (!name) return { success: false, error: 'Name is required' }

  try {
    await prismaClient.tag.update({ where: { id: tagId }, data: { name } })
  } catch (error) {
    if (isUniqueViolation(error)) return { success: false, error: 'This tag already exists' }

    console.error('Error renaming tag:', error)
    return { success: false, error: 'Failed to rename the tag' }
  }

  revalidateAll()
  return { success: true }
}

/** Deletes a tag. Its recipes stay; they just lose the tag. */
export async function deleteTag(tagId: number): Promise<Result> {
  await requireAdmin()

  try {
    await prismaClient.tag.delete({ where: { id: tagId } })
  } catch (error) {
    console.error('Error deleting tag:', error)
    return { success: false, error: 'Failed to delete the tag' }
  }

  revalidateAll()
  return { success: true }
}
