'use server'

import { revalidatePath } from 'next/cache'
import { Prisma } from '@/generated/prisma/client'
import { requireAdmin } from '@/lib/auth'
import { prismaClient } from '@/lib/prismaClient'
import { deleteImageByUrl, uploadImage } from '@/lib/storage'
import { slugify } from '@/utils/slugify'
import { RECIPE_IMAGE_MAX_BYTES } from '@/features/admin/recipeSchema'

export type TaxonomyResult = { success: true } | { success: false; error: string }

/**
 * Categories show up almost everywhere (home, filters, cards, about stats, their own pages), so any
 * change refreshes the whole site.
 */
function revalidateAll() {
  revalidatePath('/', 'layout')
}

/** The trimmed name, or an error message */
function readName(formData: FormData): { name: string } | { error: string } {
  const name = String(formData.get('name') ?? '').trim()

  if (!name) return { error: 'Name is required' }
  if (!slugify(name)) return { error: 'Name needs at least one letter or digit' }

  return { name }
}

/** The `image` file if one was chosen, null if not, or an error message */
function readImage(formData: FormData): { image: File | null } | { error: string } {
  const file = formData.get('image')
  if (!(file instanceof File) || file.size === 0) return { image: null }

  if (!file.type.startsWith('image/') || file.size > RECIPE_IMAGE_MAX_BYTES) {
    return { error: 'Choose an image up to 3.5 MB' }
  }

  return { image: file }
}

function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}

/** Creates a category from `name` and an optional `image` */
export async function createCategory(formData: FormData): Promise<TaxonomyResult> {
  await requireAdmin()

  const name = readName(formData)
  if ('error' in name) return { success: false, error: name.error }

  const image = readImage(formData)
  if ('error' in image) return { success: false, error: image.error }

  const slug = slugify(name.name)
  let imageUrl: string | undefined

  try {
    if (image.image) imageUrl = (await uploadImage(image.image, slug, 'categories-images')).url

    await prismaClient.category.create({ data: { name: name.name, slug, imageUrl } })
  } catch (error) {
    if (imageUrl) await deleteImageByUrl(imageUrl, 'categories-images')
    if (isUniqueViolation(error)) return { success: false, error: 'This category already exists' }

    console.error('Error creating category:', error)
    return { success: false, error: 'Failed to create the category' }
  }

  revalidateAll()
  return { success: true }
}

/**
 * Renames a category and/or replaces its image. The slug follows the name, so the old
 * `/category/<slug>` URL stops working.
 */
export async function updateCategory(
  categoryId: number,
  formData: FormData
): Promise<TaxonomyResult> {
  await requireAdmin()

  const name = readName(formData)
  if ('error' in name) return { success: false, error: name.error }

  const image = readImage(formData)
  if ('error' in image) return { success: false, error: image.error }

  const slug = slugify(name.name)
  let imageUrl: string | undefined

  try {
    const existing = await prismaClient.category.findUniqueOrThrow({
      where: { id: categoryId },
      select: { imageUrl: true },
    })

    if (image.image) imageUrl = (await uploadImage(image.image, slug, 'categories-images')).url

    await prismaClient.category.update({
      where: { id: categoryId },
      data: { name: name.name, slug, ...(imageUrl && { imageUrl }) },
    })

    if (imageUrl) await deleteImageByUrl(existing.imageUrl, 'categories-images')
  } catch (error) {
    if (imageUrl) await deleteImageByUrl(imageUrl, 'categories-images')
    if (isUniqueViolation(error)) return { success: false, error: 'This category already exists' }

    console.error('Error updating category:', error)
    return { success: false, error: 'Failed to update the category' }
  }

  revalidateAll()
  return { success: true }
}

/** Deletes a category and its image. Its recipes stay; they just lose the category. */
export async function deleteCategory(categoryId: number): Promise<TaxonomyResult> {
  await requireAdmin()

  try {
    const category = await prismaClient.category.delete({
      where: { id: categoryId },
      select: { imageUrl: true },
    })

    await deleteImageByUrl(category.imageUrl, 'categories-images')
  } catch (error) {
    console.error('Error deleting category:', error)
    return { success: false, error: 'Failed to delete the category' }
  }

  revalidateAll()
  return { success: true }
}
