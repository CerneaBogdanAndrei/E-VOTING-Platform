// Încărcarea datelor într-un ecran (site și aplicație): același hook, scris o singură dată.
// Pachetul nu importă React: site-ul și aplicația au fiecare versiunea lui (două copii de React în
// aceeași pagină strică hook-urile), deci fiecare îl construiește cu React-ul propriu:
//   export const useAsync = createUseAsync(React)

export interface AsyncState<T> {
  data: T | undefined
  error: Error | undefined
  loading: boolean
  reload: () => void
}

/** Ce folosește hook-ul din React (doar tipurile, ca pachetul să nu depindă de react). */
export interface ReactHooks {
  useState<S>(initial: S | (() => S)): [S, (next: S | ((previous: S) => S)) => void]
  useEffect(effect: () => void | (() => void), deps?: readonly unknown[]): void
  useCallback<F extends (...args: never[]) => unknown>(fn: F, deps: readonly unknown[]): F
}

/** `useAsync(load, deps)`: încarcă la montare și când se schimbă `deps`; `reload` reîncarcă la cerere. */
export function createUseAsync(react: ReactHooks) {
  return function useAsync<T>(load: () => Promise<T>, deps: unknown[]): AsyncState<T> {
    const [data, setData] = react.useState<T | undefined>(undefined)
    const [error, setError] = react.useState<Error | undefined>(undefined)
    const [loading, setLoading] = react.useState(true)
    const [tick, setTick] = react.useState(0)

    react.useEffect(() => {
      let cancelled = false
      setLoading(true)
      load()
        .then((value) => {
          if (cancelled) return
          setData(value)
          setError(undefined)
        })
        .catch((err: unknown) => {
          if (!cancelled) setError(err instanceof Error ? err : new Error(String(err)))
        })
        .finally(() => {
          if (!cancelled) setLoading(false)
        })
      return () => {
        cancelled = true
      }
      // dependențele sunt cele date de ecran, plus reîncărcarea cerută
    }, [...deps, tick])

    const reload = react.useCallback(() => setTick((t) => t + 1), [])
    return { data, error, loading, reload }
  }
}
