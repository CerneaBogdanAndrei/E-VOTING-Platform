// Tab-ul ales stă în adresă (?tab=rezultat): un link duce direct la el, iar „Înapoi” din browser revine la cel de dinainte.

import { useSearchParams } from 'react-router'

export function useTabParam<T extends string>(keys: readonly T[], fallback: T): [T, (next: T) => void] {
  const [params, setParams] = useSearchParams()
  const raw = params.get('tab')
  const current = keys.includes(raw as T) ? (raw as T) : fallback
  const set = (next: T) =>
    setParams(
      (p) => {
        const copy = new URLSearchParams(p)
        if (next === fallback) copy.delete('tab')
        else copy.set('tab', next)
        return copy
      },
      { preventScrollReset: true },
    )
  return [current, set]
}
