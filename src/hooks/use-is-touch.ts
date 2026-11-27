import { useSyncExternalStore } from 'react'

const touchQuery = '(pointer: coarse)'

function subscribe(onChange: () => void) {
  const mediaQuery = window.matchMedia(touchQuery)
  mediaQuery.addEventListener('change', onChange)
  return () => mediaQuery.removeEventListener('change', onChange)
}

export function useIsTouch() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(touchQuery).matches,
    () => false,
  )
}
