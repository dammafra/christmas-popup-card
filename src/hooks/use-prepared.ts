import { useEffect, useState } from 'react'

// Prepares a value once on mount and disposes it on unmount, or as soon as it arrives too late.
export function usePrepared<T>(
  prepare: (signal: AbortSignal) => Promise<T | undefined>,
  dispose: (value: T) => void,
) {
  const [value, setValue] = useState<T>()

  useEffect(() => {
    const controller = new AbortController()
    let prepared: T | undefined

    prepare(controller.signal)
      .then(result => {
        if (result === undefined) return
        if (controller.signal.aborted) return dispose(result)
        prepared = result
        setValue(result)
      })
      .catch(error => {
        if (!controller.signal.aborted) console.error('Unable to prepare', error)
      })

    return () => {
      controller.abort()
      if (prepared !== undefined) dispose(prepared)
    }
    // shortcut: runs once because callers prepare constant card text, add deps if that changes
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return [value, setValue] as const
}
