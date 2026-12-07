import { notFound } from 'next/navigation'
import { getCategoryBySlug } from '@/lib/data/categories'
import { Hero } from '@/components/molecules/Hero'
import { RecipesList } from '@/features/recipes/components/RecipesList'
import { PageParams } from '@/types/page-params'

export const revalidate = 86400 // 24 hours
export const dynamicParams = true

export default async function CategoryPage({ params }: { params: PageParams }) {
  const { slug } = await params
  const category = await getCategoryBySlug(slug)

  if (!category) {
    notFound()
  }

  const recipes = category?.recipes || []

  return (
    <div className="space-y-4 md:space-y-6">
      <Hero heading={category?.name} imageUrl={category?.imageUrl || undefined} />

      {recipes.length === 0 ? (
        <div className="text-yellow text-center">No recipes found</div>
      ) : (
        <RecipesList recipes={recipes} />
      )}
    </div>
  )
}
