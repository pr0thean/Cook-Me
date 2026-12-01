import { CategoryList } from '@/features/admin/components/CategoryList'
import { TagList } from '@/features/admin/components/TagList'
import { requireAdmin } from '@/lib/auth'
import { getAdminCategories } from '@/lib/data/categories'
import { getAdminTags } from '@/lib/data/tags'

export default async function AdminCategoriesPage() {
  await requireAdmin('/admin/categories')

  const [categories, tags] = await Promise.all([getAdminCategories(), getAdminTags()])

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Categories</h2>
        <CategoryList categories={categories} />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Tags</h2>
        <TagList tags={tags} />
      </section>
    </div>
  )
}
