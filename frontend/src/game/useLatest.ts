import { useEffect, useRef } from 'react'

/** Keeps the latest value readable from inside a long-lived animation loop. */
export function useLatest<T>(value: T) {
  const ref = useRef(value)
  useEffect(() => {
    ref.current = value
  })
  return ref
}
