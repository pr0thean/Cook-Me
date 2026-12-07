'use client'

import { PhotoIcon } from '@heroicons/react/24/outline'
import { useId, useState } from 'react'
import { RECIPE_IMAGE_MAX_BYTES } from '../recipeSchema'
import { useFilePreview } from '../useFilePreview'

type Props = {
  label: string
  /** The image already saved, shown until a new file is picked */
  currentUrl?: string | null
  file: File | null
  onFileChange: (file: File | null) => void
  error?: string
}

/** Image picker with a preview; "Undo" goes back to the saved image */
export function ImageField({ label, currentUrl, file, onFileChange, error }: Props) {
  const id = useId()
  const [localError, setLocalError] = useState<string>()
  const { createPreview, getPreview } = useFilePreview()

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0] ?? null
    event.target.value = '' // Picking the same file again still fires `change`
    if (!picked) return

    if (picked && picked.size > RECIPE_IMAGE_MAX_BYTES) {
      setLocalError('Choose an image up to 3.5 MB')
      return
    }

    setLocalError(undefined)
    createPreview(picked)
    onFileChange(picked)
  }

  const shownUrl = getPreview(file) ?? currentUrl
  const shownError = localError ?? error

  return (
    <div className="space-y-2">
      <span className="text-sm">{label}</span>

      <div className="flex items-center gap-4">
        <div className="bg-blue-gray-dark border-blue-gray flex h-24 w-36 shrink-0 items-center justify-center overflow-hidden rounded border">
          {shownUrl ? (
            // A local blob URL can't go through next/image
            // eslint-disable-next-line @next/next/no-img-element
            <img src={shownUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <PhotoIcon className="text-gray h-8 w-8" aria-hidden />
          )}
        </div>

        <div className="flex flex-col items-start gap-2">
          <input id={id} type="file" accept="image/*" onChange={handleChange} className="sr-only" />
          <label
            htmlFor={id}
            className="bg-blue-gray hover:bg-blue-gray-dark cursor-pointer rounded-sm px-3 py-1.5 text-sm font-semibold"
          >
            {shownUrl ? 'Replace image' : 'Choose image'}
          </label>

          {file && (
            <button
              type="button"
              onClick={() => onFileChange(null)}
              className="text-gray-light cursor-pointer text-sm underline"
            >
              {currentUrl ? 'Undo, keep the saved image' : 'Remove'}
            </button>
          )}
        </div>
      </div>

      {shownError && (
        <p role="alert" className="text-sm text-red-300">
          {shownError}
        </p>
      )}
    </div>
  )
}
