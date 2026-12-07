'use client'

import { PencilSquareIcon, PhotoIcon, TrashIcon } from '@heroicons/react/24/outline'
import Image from 'next/image'
import { useId, useState, useTransition } from 'react'
import { createCategory, deleteCategory, updateCategory } from '@/app/actions/category'
import type { AdminCategory } from '@/lib/data/categories'
import { RECIPE_IMAGE_MAX_BYTES } from '../recipeSchema'
import { useFilePreview } from '../useFilePreview'
import { ConfirmDialog } from './ConfirmDialog'

type EditorProps = {
  /** Edits this category; creates a new one when omitted */
  category?: AdminCategory
  onDone?: () => void
}

/** Name + image fields with Save (and Cancel when editing). Used for both create and edit. */
function CategoryEditor({ category, onDone }: EditorProps) {
  const fileInputId = useId()
  const [name, setName] = useState(category?.name ?? '')
  const [image, setImage] = useState<File | null>(null)
  const { createPreview, getPreview } = useFilePreview()
  const [error, setError] = useState<string>()
  const [isPending, startTransition] = useTransition()

  const shownImage = getPreview(image) ?? category?.imageUrl

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const formData = new FormData()
    formData.set('name', name)
    if (image) formData.set('image', image)

    setError(undefined)
    startTransition(async () => {
      const result = category
        ? await updateCategory(category.id, formData)
        : await createCategory(formData)

      if (!result.success) {
        setError(result.error)
        return
      }

      if (!category) {
        setName('')
        setImage(null)
      }
      onDone?.()
    })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-1">
      <div className="flex items-center gap-2">
        <input
          type="file"
          id={fileInputId}
          accept="image/*"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0] ?? null
            event.target.value = ''
            if (!file) return // The picker was cancelled: keep the current choice

            if (file.size > RECIPE_IMAGE_MAX_BYTES) {
              setError('Choose an image up to 3.5 MB')
              return
            }

            setError(undefined)
            createPreview(file)
            setImage(file)
          }}
        />
        <label
          htmlFor={fileInputId}
          title={shownImage ? 'Replace image' : 'Choose image'}
          className="bg-blue-gray border-blue-gray relative flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-sm border hover:border-white"
        >
          {shownImage ? (
            // A local blob URL can't go through next/image
            // eslint-disable-next-line @next/next/no-img-element
            <img src={shownImage} alt="" className="h-full w-full object-cover" />
          ) : (
            <PhotoIcon className="h-5 w-5" aria-hidden />
          )}
          <span className="sr-only">{shownImage ? 'Replace image' : 'Choose image'}</span>
        </label>

        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={category ? 'Name' : 'New category name'}
          aria-label="Category name"
          autoFocus={!!category}
          className="border-blue-gray bg-blue-gray-dark min-w-0 flex-1 rounded-sm border px-3 py-2 outline-none focus:border-white"
        />

        <button
          type="submit"
          disabled={isPending || !name.trim()}
          className="bg-orange hover:bg-orange-dark text-off-black cursor-pointer rounded-sm px-4 py-2 font-semibold disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isPending ? 'Saving…' : category ? 'Save' : 'Add'}
        </button>

        {category && (
          <button
            type="button"
            onClick={onDone}
            disabled={isPending}
            className="bg-blue-gray-dark hover:bg-blue-gray cursor-pointer rounded-sm px-3 py-2"
          >
            Cancel
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}
    </form>
  )
}

function CategoryRow({ category }: { category: AdminCategory }) {
  const [isEditing, setIsEditing] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)

  if (isEditing) {
    return (
      <li className="px-3 py-2">
        <CategoryEditor category={category} onDone={() => setIsEditing(false)} />
        <p className="text-gray-light mt-1 text-xs">
          Renaming changes the address: /category/{category.slug} will stop working.
        </p>
      </li>
    )
  }

  const recipeCount = category._count.recipes

  return (
    <li className="flex items-center gap-3 px-3 py-2">
      <div className="bg-blue-gray relative h-10 w-10 shrink-0 overflow-hidden rounded-sm">
        {category.imageUrl && (
          <Image src={category.imageUrl} alt="" fill sizes="40px" className="object-cover" />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="truncate font-semibold">{category.name}</div>
        <div className="text-gray-light text-sm">
          {recipeCount} recipe{recipeCount === 1 ? '' : 's'}
        </div>
      </div>

      <button
        type="button"
        onClick={() => setIsEditing(true)}
        aria-label={`Edit ${category.name}`}
        title="Edit"
        className="hover:bg-blue-gray cursor-pointer rounded-sm p-1.5"
      >
        <PencilSquareIcon className="h-5 w-5" />
      </button>
      <button
        type="button"
        onClick={() => setIsDeleteOpen(true)}
        aria-label={`Delete ${category.name}`}
        title="Delete"
        className="cursor-pointer rounded-sm p-1.5 text-red-400 hover:bg-red-700 hover:text-white"
      >
        <TrashIcon className="h-5 w-5" />
      </button>

      <ConfirmDialog
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        title="Delete category?"
        description={`"${category.name}" will be deleted${
          recipeCount > 0
            ? `. Its ${recipeCount} recipe${recipeCount === 1 ? '' : 's'} will stay, just without this category`
            : ''
        }.`}
        confirmLabel="Delete category"
        onConfirm={() => deleteCategory(category.id)}
      />
    </li>
  )
}

/** Admin list of categories: add, rename, change image, delete */
export function CategoryList({ categories }: { categories: AdminCategory[] }) {
  return (
    <div className="space-y-3">
      <CategoryEditor />

      {categories.length === 0 ? (
        <p className="text-gray-light py-2">No categories yet.</p>
      ) : (
        <ul className="divide-blue-gray bg-blue-gray-dark divide-y rounded">
          {categories.map((category) => (
            <CategoryRow key={category.id} category={category} />
          ))}
        </ul>
      )}
    </div>
  )
}
