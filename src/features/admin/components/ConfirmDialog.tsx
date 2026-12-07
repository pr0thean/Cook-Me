'use client'

import { useState, useTransition } from 'react'
import { Dialog } from '@/components/molecules/Dialog'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  confirmLabel: string
  /** Closes the dialog on success; shows the error and stays open otherwise */
  onConfirm: () => Promise<{ success: boolean; error?: string }>
}

/** A destructive action's confirmation, e.g. "Delete recipe?" with Cancel / Delete */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  onConfirm,
}: Props) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string>()

  const handleOpenChange = (next: boolean) => {
    if (isPending) return
    if (!next) setError(undefined)
    onOpenChange(next)
  }

  const handleConfirm = () => {
    setError(undefined)
    startTransition(async () => {
      const result = await onConfirm()

      if (result.success) onOpenChange(false)
      else setError(result.error ?? 'Something went wrong.')
    })
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange} title={title} description={description}>
      {error && (
        <p role="alert" className="mb-4 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => handleOpenChange(false)}
          disabled={isPending}
          className="bg-gray-lighter hover:bg-gray-light cursor-pointer rounded-sm px-4 py-2 font-semibold disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleConfirm}
          disabled={isPending}
          className="cursor-pointer rounded-sm bg-red-700 px-4 py-2 font-semibold text-white hover:bg-red-600 disabled:opacity-50"
        >
          {isPending ? 'Deleting…' : confirmLabel}
        </button>
      </div>
    </Dialog>
  )
}
