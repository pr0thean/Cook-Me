'use client'

import { useEffect } from 'react'

const MESSAGE = 'You have unsaved changes. Leave this page anyway?'

/**
 * Asks before leaving while `enabled`: on reload/close/external navigation (the browser's own
 * prompt) and on clicks on in-app links (client-side navigation never fires `beforeunload`).
 * The browser back button isn't covered: the App Router gives no way to cancel it.
 */
export function useUnsavedChangesWarning(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }

    const handleClick = (event: MouseEvent) => {
      // Let modified clicks open new tabs/windows without asking
      if (event.defaultPrevented || event.button !== 0) return
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return

      const link = (event.target as Element | null)?.closest('a[href]')
      if (!(link instanceof HTMLAnchorElement) || link.target === '_blank') return

      const url = new URL(link.href)
      const isSamePage = url.origin === location.origin && url.pathname === location.pathname
      if (isSamePage && url.search === location.search) return

      if (!window.confirm(MESSAGE)) {
        event.preventDefault()
        event.stopPropagation()
      }
    }

    window.addEventListener('beforeunload', handleBeforeUnload)
    // Capture phase: runs before Next's <Link> handler starts the navigation
    document.addEventListener('click', handleClick, true)

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload)
      document.removeEventListener('click', handleClick, true)
    }
  }, [enabled])
}
