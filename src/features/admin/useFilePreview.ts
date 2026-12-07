'use client'

import { useState } from 'react'

/**
 * Object URLs for previewing picked files. Call `createPreview` when a file is picked; `getPreview`
 * returns its URL only while that same file is still the current value, so resetting the file
 * (e.g. "Undo") falls back to the saved image without any effect.
 */
export function useFilePreview() {
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null)

  const createPreview = (file: File | null) => {
    setPreview((previous) => {
      if (previous) URL.revokeObjectURL(previous.url)
      return file ? { file, url: URL.createObjectURL(file) } : null
    })
  }

  const getPreview = (file: File | null) => (file && preview?.file === file ? preview.url : null)

  return { createPreview, getPreview }
}
