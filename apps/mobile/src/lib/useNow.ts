import { useEffect, useState } from 'react'

/** Ora curentă, actualizată la `everyMs` (pentru „se închide peste …”, care trebuie să scadă singur). */
export function useNow(everyMs = 30_000): number {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs)
    return () => clearInterval(timer)
  }, [everyMs])
  return now
}
