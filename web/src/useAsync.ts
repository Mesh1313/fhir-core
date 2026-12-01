import { useCallback, useEffect, useState } from 'react'

type Result<T> = { fn: () => Promise<T>; attempt: number; data?: T; error?: Error }

/** Run an async function and track its state. `fn` must be stable (module-level or useCallback). */
export function useAsync<T>(fn: () => Promise<T>) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<Result<T>>()

  useEffect(() => {
    let stale = false
    fn().then(
      (data) => !stale && setResult({ fn, attempt, data }),
      (error: Error) => !stale && setResult({ fn, attempt, error }),
    )
    return () => {
      stale = true
    }
  }, [fn, attempt])

  const reload = useCallback(() => setAttempt((a) => a + 1), [])
  // A result for an earlier fn or attempt counts as still loading.
  const current = result?.fn === fn && result.attempt === attempt ? result : undefined

  return { data: current?.data, error: current?.error, loading: !current, reload }
}
