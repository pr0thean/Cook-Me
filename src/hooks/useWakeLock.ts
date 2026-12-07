'use client'

import { useEffect } from 'react'

/**
 * Keeps the screen on while the component is mounted (Screen Wake Lock API). The browser drops the
 * lock whenever the tab is hidden, so it's requested again when the tab is visible. Does nothing
 * where the API isn't supported or the request is refused (e.g. battery saver).
 */
export function useWakeLock() {
  useEffect(() => {
    if (!('wakeLock' in navigator)) return

    let sentinel: WakeLockSentinel | null = null
    let unmounted = false

    const request = async () => {
      if (document.visibilityState !== 'visible' || (sentinel && !sentinel.released)) return

      try {
        const lock = await navigator.wakeLock.request('screen')
        if (unmounted) await lock.release()
        else sentinel = lock
      } catch {
        // Refused or unavailable: the screen just follows its usual timeout
      }
    }

    request()
    document.addEventListener('visibilitychange', request)

    return () => {
      unmounted = true
      document.removeEventListener('visibilitychange', request)
      sentinel?.release().catch(() => {})
    }
  }, [])
}
