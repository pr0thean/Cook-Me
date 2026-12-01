import Link from 'next/link'
import { ArrowLeftIcon } from '@heroicons/react/24/outline'
import { RecipeForm } from '@/features/admin/components/RecipeForm'
import { requireAdmin } from '@/lib/auth'
import { getAdminCategories } from '@/lib/data/categories'
import { getAdminTags } from '@/lib/data/tags'

export default async function NewRecipePage() {
  await requireAdmin('/admin/recipes/new')

  const [categories, tags] = await Promise.all([getAdminCategories(), getAdminTags()])

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link
          href="/admin/recipes"
          className="text-gray-light flex w-fit items-center gap-1 text-sm hover:text-white"
        >
          <ArrowLeftIcon className="h-4 w-4" aria-hidden /> All recipes
        </Link>
        <h2 className="text-xl font-semibold">New recipe</h2>
      </div>

      <RecipeForm categories={categories} tags={tags} />
    </div>
  )
}
