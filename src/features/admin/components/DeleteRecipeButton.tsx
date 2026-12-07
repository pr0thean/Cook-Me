'use client'

import { TrashIcon } from '@heroicons/react/24/outline'
import { useState } from 'react'
import { deleteRecipe } from '@/app/actions/recipe'
import { ConfirmDialog } from './ConfirmDialog'

type Props = {
  recipeId: number
  title: string
  postCount: number
  photoCount: number
}

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

/** Trash button for a row of the admin recipes table, with a confirmation dialog */
export function DeleteRecipeButton({ recipeId, title, postCount, photoCount }: Props) {
  const [open, setOpen] = useState(false)

  const lost =
    postCount > 0
      ? ` Its ${plural(postCount, 'comment')} and ${plural(photoCount, 'photo')} will be deleted too.`
      : ''

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Delete ${title}`}
        title="Delete"
        className="cursor-pointer rounded-sm p-1.5 text-red-400 hover:bg-red-700 hover:text-white"
      >
        <TrashIcon className="h-5 w-5" />
      </button>

      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Delete recipe?"
        description={`"${title}" will be permanently deleted.${lost} This cannot be undone.`}
        confirmLabel="Delete recipe"
        onConfirm={() => deleteRecipe(recipeId)}
      />
    </>
  )
}
