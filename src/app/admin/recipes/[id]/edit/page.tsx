import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeftIcon } from '@heroicons/react/24/outline'
import { RecipeForm } from '@/features/admin/components/RecipeForm'
import { requireAdmin } from '@/lib/auth'
import { getAdminCategories } from '@/lib/data/categories'
import { getRecipeForEdit } from '@/lib/data/recipes'
import { getAdminTags } from '@/lib/data/tags'

export default async function EditRecipePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  await requireAdmin(`/admin/recipes/${id}/edit`)

  const recipeId = Number(id)
  if (!Number.isInteger(recipeId)) notFound()

  const [recipe, categories, tags] = await Promise.all([
    getRecipeForEdit(recipeId),
    getAdminCategories(),
    getAdminTags(),
  ])

  if (!recipe) notFound()

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link
          href="/admin/recipes"
          className="text-gray-light flex w-fit items-center gap-1 text-sm hover:text-white"
        >
          <ArrowLeftIcon className="h-4 w-4" aria-hidden /> All recipes
        </Link>
        <h2 className="text-xl font-semibold">
          Edit{' '}
          <Link href={`/recipes/${recipe.slug}`} className="hover:underline">
            {recipe.title}
          </Link>
        </h2>
      </div>

      {/* Keyed so saving and coming back starts from the saved values */}
      <RecipeForm key={recipe.id} categories={categories} tags={tags} recipe={recipe} />
    </div>
  )
}
