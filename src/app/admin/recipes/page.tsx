import Form from 'next/form'
import Image from 'next/image'
import Link from 'next/link'
import { MagnifyingGlassIcon, PencilSquareIcon, PlusIcon } from '@heroicons/react/24/outline'
import { DeleteRecipeButton } from '@/features/admin/components/DeleteRecipeButton'
import { requireAdmin } from '@/lib/auth'
import { getAdminRecipeRows } from '@/lib/data/recipes'
import type { SearchParams } from '@/types/page-params'

export default async function AdminRecipesPage({ searchParams }: { searchParams: SearchParams }) {
  const { q } = await searchParams
  const search = q?.trim() || undefined

  await requireAdmin(search ? `/admin/recipes?q=${encodeURIComponent(search)}` : '/admin/recipes')

  const recipes = await getAdminRecipeRows(search)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Form action="/admin/recipes" className="relative w-full max-w-sm">
          <MagnifyingGlassIcon className="text-gray absolute top-2.5 left-3 h-5 w-5" aria-hidden />
          <input
            type="search"
            name="q"
            defaultValue={search}
            placeholder="Search recipes…"
            aria-label="Search recipes"
            className="border-blue-gray bg-blue-gray-dark w-full rounded-sm border py-2 pr-3 pl-10 outline-none focus:border-white"
          />
        </Form>

        <Link
          href="/admin/recipes/new"
          className="bg-orange hover:bg-orange-dark text-off-black flex items-center gap-2 rounded-sm px-4 py-2 font-semibold"
        >
          <PlusIcon className="h-5 w-5" strokeWidth={2} aria-hidden />
          New recipe
        </Link>
      </div>

      {recipes.length === 0 ? (
        <p className="text-gray-light py-6">
          {search ? `No recipes match "${search}".` : 'No recipes yet.'}
        </p>
      ) : (
        // Row links don't prefetch: with ~30 rows that's ~60 requests every time the list renders
        <ul className="divide-blue-gray bg-blue-gray-dark divide-y rounded">
          {recipes.map((recipe) => (
            <li key={recipe.id} className="flex items-center gap-3 px-3 py-2">
              <div className="bg-blue-gray relative h-12 w-12 shrink-0 overflow-hidden rounded-sm">
                {recipe.imageUrl && (
                  <Image src={recipe.imageUrl} alt="" fill sizes="48px" className="object-cover" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <Link
                  href={`/recipes/${recipe.slug}`}
                  prefetch={false}
                  className="block truncate font-semibold hover:underline"
                >
                  {recipe.title}
                </Link>
                <div className="text-gray-light truncate text-sm">
                  {recipe.categories.map((category) => category.name).join(', ') || 'No category'}
                </div>
              </div>

              <div
                className={`w-24 shrink-0 text-right text-sm tabular-nums ${recipe.servings ? 'text-gray-light' : 'text-yellow'}`}
                title={recipe.servings ? undefined : 'Migrated recipe: set servings when editing'}
              >
                {recipe.servings
                  ? `${recipe.servings} ${recipe.servings === 1 ? 'serving' : 'servings'}`
                  : 'No servings'}
              </div>

              <div
                className={`w-16 shrink-0 text-right text-sm ${recipe.languages.en ? 'text-gray-light' : 'text-yellow'}`}
                title={
                  recipe.languages.en
                    ? undefined
                    : 'Migrated recipe: translate it to English when editing'
                }
              >
                {recipe.languages.en ? (recipe.languages.pl ? 'PL ✓' : '') : 'No EN'}
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <Link
                  href={`/admin/recipes/${recipe.id}/edit`}
                  prefetch={false}
                  aria-label={`Edit ${recipe.title}`}
                  title="Edit"
                  className="hover:bg-blue-gray rounded-sm p-1.5"
                >
                  <PencilSquareIcon className="h-5 w-5" />
                </Link>

                <DeleteRecipeButton
                  recipeId={recipe.id}
                  title={recipe.title}
                  postCount={recipe._count.posts}
                  photoCount={recipe._count.postImages}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
