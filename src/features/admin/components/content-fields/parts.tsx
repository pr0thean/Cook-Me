'use client'

import { ArrowDownIcon, ArrowUpIcon, TrashIcon } from '@heroicons/react/24/outline'
import clsx from 'clsx'
import { useId, useState } from 'react'
import { ConfirmDialog } from '../ConfirmDialog'

/** Shared look of the inputs inside the ingredient/step editors */
export const fieldClass =
  'border-gray w-full min-w-0 rounded-sm border bg-black/80 px-2 py-1.5 text-white focus:border-white focus:outline-hidden aria-invalid:border-red-300'

/** A small square icon button, e.g. move up or delete */
export function IconButton({
  label,
  onClick,
  disabled,
  children,
  className,
}: {
  label: string
  onClick: () => void
  disabled?: boolean
  children: React.ReactNode
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={clsx(
        'hover:bg-blue-gray cursor-pointer rounded-sm p-1.5 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent',
        className
      )}
    >
      {children}
    </button>
  )
}

type ReorderProps = {
  /** Used in the button labels, e.g. "ingredient 2" */
  label: string
  index: number
  count: number
  onMove: (from: number, to: number) => void
}

/** ↑ / ↓ buttons for one item of a list */
export function ReorderButtons({ label, index, count, onMove }: ReorderProps) {
  return (
    <>
      <IconButton
        label={`Move ${label} up`}
        onClick={() => onMove(index, index - 1)}
        disabled={index === 0}
      >
        <ArrowUpIcon className="h-4 w-4" />
      </IconButton>
      <IconButton
        label={`Move ${label} down`}
        onClick={() => onMove(index, index + 1)}
        disabled={index === count - 1}
      >
        <ArrowDownIcon className="h-4 w-4" />
      </IconButton>
    </>
  )
}

type GroupShellProps = ReorderProps & {
  /** "Ingredient group" / "Step group" */
  kind: string
  titleInput: React.ReactNode
  /** Asks before removing when the group has something in it */
  hasContent: boolean
  onRemove: () => void
  children: React.ReactNode
}

/** A bordered group: optional title, reorder/remove controls, then its rows */
export function GroupShell({
  kind,
  titleInput,
  hasContent,
  onRemove,
  children,
  ...reorder
}: GroupShellProps) {
  const [confirmOpen, setConfirmOpen] = useState(false)
  const single = reorder.count === 1

  return (
    <div className="border-blue-gray space-y-3 rounded-sm border p-3">
      <div className="flex items-start gap-2">
        <div className="flex-1">{titleInput}</div>
        {!single && (
          <div className="flex shrink-0 items-center">
            <ReorderButtons {...reorder} />
            <IconButton
              label={`Remove ${reorder.label}`}
              onClick={() => (hasContent ? setConfirmOpen(true) : onRemove())}
            >
              <TrashIcon className="h-4 w-4" />
            </IconButton>
          </div>
        )}
      </div>

      {children}

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={`Remove ${kind.toLowerCase()}?`}
        description="Everything in this group goes with it. Nothing is saved until you save the recipe."
        confirmLabel="Remove group"
        onConfirm={async () => {
          onRemove()
          return { success: true }
        }}
      />
    </div>
  )
}

type PasteBoxProps = {
  /** What one entry is, e.g. "one ingredient per line" */
  hint: string
  placeholder: string
  /** Returns how many entries were added, so an unparseable paste can say so */
  onAdd: (text: string) => number
}

/** "Paste lines" toggle: a textarea whose text is parsed into rows for review */
export function PasteBox({ hint, placeholder, onAdd }: PasteBoxProps) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [error, setError] = useState<string>()
  const id = useId()

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-gray-light cursor-pointer text-sm underline hover:text-white"
      >
        Paste lines
      </button>
    )
  }

  const close = () => {
    setOpen(false)
    setText('')
    setError(undefined)
  }

  return (
    <div className="bg-blue-gray-dark w-full space-y-2 rounded-sm p-3">
      <label htmlFor={id} className="text-gray-light block text-sm">
        Paste text, {hint}. The rows are added below for you to check.
      </label>
      <textarea
        id={id}
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={6}
        placeholder={placeholder}
        autoFocus
        className={fieldClass}
      />
      {error && (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={close}
          className="hover:bg-blue-gray cursor-pointer rounded-sm px-3 py-1.5 text-sm"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            if (onAdd(text) > 0) close()
            else setError('Nothing to add: the text is empty.')
          }}
          className="bg-orange hover:bg-orange-dark text-off-black cursor-pointer rounded-sm px-3 py-1.5 text-sm font-semibold"
        >
          Add rows
        </button>
      </div>
    </div>
  )
}

/** The message of an error set on an array field itself, wherever the resolver put it */
export function arrayErrorMessage(
  error: { message?: string; root?: { message?: string } } | undefined
) {
  return error?.message ?? error?.root?.message
}
