import { useSyncExternalStore } from 'react'
import type { ContentLang } from './content/units'

const STORAGE_KEY = 'recipe-content-lang'

/** Components showing the language, told when it changes in this tab */
const listeners = new Set<() => void>()

function subscribe(onChange: () => void) {
  listeners.add(onChange)
  // Another tab changed it
  window.addEventListener('storage', onChange)
  return () => {
    listeners.delete(onChange)
    window.removeEventListener('storage', onChange)
  }
}

function getSnapshot(): ContentLang {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'pl' ? 'pl' : 'en'
  } catch {
    return 'en'
  }
}

/**
 * The language recipe ingredients and steps are shown in, remembered in localStorage. English by
 * default, and always English on the server and during hydration, so the static HTML matches.
 */
export function useContentLang() {
  const lang = useSyncExternalStore(subscribe, getSnapshot, () => 'en' as const)

  const setLang = (next: ContentLang) => {
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Storage unavailable (e.g. blocked): the choice just isn't remembered
    }
    listeners.forEach((listener) => listener())
  }

  return [lang, setLang] as const
}
