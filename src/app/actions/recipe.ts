'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { Prisma } from '@/generated/prisma/client'
import { requireAdmin } from '@/lib/auth'
import { prismaClient } from '@/lib/prismaClient'
import { deleteImageByUrl, uploadImage } from '@/lib/storage'
import { deletePostImageFiles, getPostImagePaths, revalidatePostPages } from '@/lib/posts'
import { slugify } from '@/utils/slugify'
import {
  RECIPE_IMAGE_MAX_BYTES,
  recipeSchema,
  toFieldErrors,
  toStoredContent,
  type SaveRecipeResult,
} from '@/features/admin/recipeSchema'

/** Every cached page that can show a recipe: its own page(s), lists, category pages, home */
function revalidateRecipePages(slugs: string[]) {
  revalidatePostPages(slugs)
  revalidatePath('/recipes')
  revalidatePath('/category/[slug]', 'page')
  revalidatePath('/admin/recipes')
}

/**
 * Creates a recipe (`recipeId` null) or updates one. `formData` carries the form values as JSON in
 * `data` and an optional new `image` file. The image is uploaded before the database write, so a
 * failed upload never leaves a half-saved recipe.
 *
 * On success it redirects to the recipes list: the action's response then carries that page, so
 * saving and showing the updated list take one request.
 */
export async function saveRecipe(
  recipeId: number | null,
  formData: FormData
): Promise<SaveRecipeResult> {
  await requireAdmin()

  let raw: unknown
  try {
    raw = JSON.parse(formData.get('data') as string)
  } catch {
    return { success: false, error: 'Invalid form data' }
  }

  const parsed = recipeSchema.safeParse(raw)
  if (!parsed.success) {
    return { success: false, fieldErrors: toFieldErrors(parsed.error) }
  }

  const values = parsed.data
  const slug = slugify(values.title)

  if (!slug) {
    return { success: false, fieldErrors: { title: 'Title needs at least one letter or digit' } }
  }

  const imageFile = formData.get('image')
  const newImage = imageFile instanceof File && imageFile.size > 0 ? imageFile : null

  if (newImage && (!newImage.type.startsWith('image/') || newImage.size > RECIPE_IMAGE_MAX_BYTES)) {
    return { success: false, fieldErrors: { image: 'Choose an image up to 3.5 MB' } }
  }

  const existing = recipeId
    ? await prismaClient.recipe.findUnique({
        where: { id: recipeId },
        select: { slug: true, imageUrl: true },
      })
    : null

  if (recipeId && !existing) {
    return { success: false, error: 'This recipe no longer exists' }
  }

  // Titles and slugs are both unique; two different titles can still produce the same slug
  const conflict = await prismaClient.recipe.findFirst({
    where: {
      OR: [{ title: values.title }, { slug }],
      ...(recipeId && { NOT: { id: recipeId } }),
    },
    select: { id: true },
  })

  if (conflict) {
    return { success: false, fieldErrors: { title: 'Another recipe already has this title' } }
  }

  let imageUrl: string | undefined
  if (newImage) {
    try {
      imageUrl = (await uploadImage(newImage, slug, 'recipes-images')).url
    } catch (error) {
      console.error('Error uploading recipe image:', error)
      return { success: false, fieldErrors: { image: 'Uploading the image failed' } }
    }
  }

  const { ingredientGroups, instructionGroups } = toStoredContent(values)

  const data = {
    title: values.title,
    slug,
    description: values.description || null,
    ingredientGroups,
    instructionGroups,
    servings: Number(values.servings),
    difficulty: values.difficulty,
    time: values.time ? Number(values.time) : null,
    ...(imageUrl && { imageUrl }),
  }

  try {
    if (recipeId) {
      await prismaClient.recipe.update({
        where: { id: recipeId },
        data: {
          ...data,
          categories: { set: values.categoryIds.map((id) => ({ id })) },
          tags: { set: values.tagIds.map((id) => ({ id })) },
        },
      })
    } else {
      await prismaClient.recipe.create({
        data: {
          ...data,
          categories: { connect: values.categoryIds.map((id) => ({ id })) },
          tags: { connect: values.tagIds.map((id) => ({ id })) },
        },
      })
    }
  } catch (error) {
    // Don't leave the uploaded file behind when the recipe wasn't saved
    if (imageUrl) await deleteImageByUrl(imageUrl, 'recipes-images')

    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return { success: false, fieldErrors: { title: 'Another recipe already has this title' } }
    }

    console.error('Error saving recipe:', error)
    return { success: false, error: 'Failed to save the recipe' }
  }

  // The new image is live: the replaced one can go
  if (imageUrl && existing?.imageUrl) {
    await deleteImageByUrl(existing.imageUrl, 'recipes-images')
  }

  revalidateRecipePages(existing ? [existing.slug, slug] : [slug])

  redirect('/admin/recipes')
}

/** Deletes a recipe with its posts, post photos and image */
export async function deleteRecipe(recipeId: number) {
  await requireAdmin()

  try {
    // Read before the cascade removes the rows
    const postImagePaths = await getPostImagePaths({ recipeId })

    const recipe = await prismaClient.recipe.delete({
      where: { id: recipeId },
      select: { slug: true, imageUrl: true },
    })

    await Promise.all([
      deletePostImageFiles(postImagePaths),
      deleteImageByUrl(recipe.imageUrl, 'recipes-images'),
    ])

    revalidateRecipePages([recipe.slug])

    return { success: true }
  } catch (error) {
    console.error('Error deleting recipe:', error)
    return { success: false, error: 'Failed to delete the recipe' }
  }
}
