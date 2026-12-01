'use client'

import { PencilSquareIcon, TrashIcon } from '@heroicons/react/24/outline'
import { useState, useTransition } from 'react'
import { createTag, deleteTag, renameTag } from '@/app/actions/tag'
import type { AdminTag } from '@/lib/data/tags'
import { ConfirmDialog } from './ConfirmDialog'

type NameFormProps = {
  initialName?: string
  placeholder: string
  submitLabel: string
  /** Resolves to an error message, or nothing on success */
  onSave: (name: string) => Promise<string | undefined>
  onCancel?: () => void
}

/** A single-field form for a tag name */
function TagNameForm({
  initialName = '',
  placeholder,
  submitLabel,
  onSave,
  onCancel,
}: NameFormProps) {
  const [name, setName] = useState(initialName)
  const [error, setError] = useState<string>()
  const [isPending, startTransition] = useTransition()

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    setError(undefined)
    startTransition(async () => {
      const saveError = await onSave(name)

      if (saveError) setError(saveError)
      else if (!onCancel) setName('') // The create form stays for the next tag
    })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-1">
      <div className="flex items-center gap-2">
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={placeholder}
          aria-label="Tag name"
          autoFocus={!!onCancel}
          className="border-blue-gray bg-blue-gray-dark min-w-0 flex-1 rounded-sm border px-3 py-2 outline-none focus:border-white"
        />
        <button
          type="submit"
          disabled={isPending || !name.trim()}
          className="bg-orange hover:bg-orange-dark text-off-black cursor-pointer rounded-sm px-4 py-2 font-semibold disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isPending ? 'Saving…' : submitLabel}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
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

function TagRow({ tag }: { tag: AdminTag }) {
  const [isEditing, setIsEditing] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const recipeCount = tag._count.recipes

  if (isEditing) {
    return (
      <li className="px-3 py-2">
        <TagNameForm
          initialName={tag.name}
          placeholder="Name"
          submitLabel="Save"
          onSave={async (name) => {
            const result = await renameTag(tag.id, name)
            if (!result.success) return result.error
            setIsEditing(false)
          }}
          onCancel={() => setIsEditing(false)}
        />
      </li>
    )
  }

  return (
    <li className="flex items-center gap-3 px-3 py-2">
      <div className="min-w-0 flex-1">
        <div className="truncate font-semibold">{tag.name}</div>
        <div className="text-gray-light text-sm">
          {recipeCount} recipe{recipeCount === 1 ? '' : 's'}
        </div>
      </div>

      <button
        type="button"
        onClick={() => setIsEditing(true)}
        aria-label={`Rename ${tag.name}`}
        title="Rename"
        className="hover:bg-blue-gray cursor-pointer rounded-sm p-1.5"
      >
        <PencilSquareIcon className="h-5 w-5" />
      </button>
      <button
        type="button"
        onClick={() => setIsDeleteOpen(true)}
        aria-label={`Delete ${tag.name}`}
        title="Delete"
        className="cursor-pointer rounded-sm p-1.5 text-red-400 hover:bg-red-700 hover:text-white"
      >
        <TrashIcon className="h-5 w-5" />
      </button>

      <ConfirmDialog
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        title="Delete tag?"
        description={`"${tag.name}" will be deleted${
          recipeCount > 0
            ? `. Its ${recipeCount} recipe${recipeCount === 1 ? '' : 's'} will stay, just without this tag`
            : ''
        }.`}
        confirmLabel="Delete tag"
        onConfirm={() => deleteTag(tag.id)}
      />
    </li>
  )
}

/** Admin list of tags: add, rename, delete */
export function TagList({ tags }: { tags: AdminTag[] }) {
  return (
    <div className="space-y-3">
      <TagNameForm
        placeholder="New tag name"
        submitLabel="Add"
        onSave={async (name) => {
          const result = await createTag(name)
          if (!result.success) return result.error
        }}
      />

      {tags.length === 0 ? (
        <p className="text-gray-light py-2">No tags yet.</p>
      ) : (
        <ul className="divide-blue-gray bg-blue-gray-dark divide-y rounded">
          {tags.map((tag) => (
            <TagRow key={tag.id} tag={tag} />
          ))}
        </ul>
      )}
    </div>
  )
}
