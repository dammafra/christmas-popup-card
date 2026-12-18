import { useSyncExternalStore } from 'react'

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

export function useDebug() {
  return useSyncExternalStore(
    subscribe,
    () => import.meta.env.MODE === 'development' || window.location.hash === '#debug',
    () => false,
  )
}
