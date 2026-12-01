import { CheckIcon } from '@heroicons/react/24/outline'
import clsx from 'clsx'

type Props = {
  label: string
  selected: boolean
  onToggle: () => void
}

/** A pill-shaped on/off button, used to pick categories and tags */
export function ToggleChip({ label, selected, onToggle }: Props) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onToggle}
      className={clsx(
        'flex cursor-pointer items-center gap-1 rounded-full border px-3 py-1 text-sm transition-colors',
        selected
          ? 'border-orange bg-orange text-off-black font-semibold'
          : 'border-blue-gray hover:border-gray-light'
      )}
    >
      {selected && <CheckIcon className="h-4 w-4" strokeWidth={2.5} aria-hidden />}
      {label}
    </button>
  )
}
