// Verificarea finală automată: când un scrutin la care s-a votat de pe telefon devine `tallied`, aplicația verifică
// singură chitanța în registrul închis și rulează verificatorul public pe tot scrutinul (fără marca de timp, verificată
// pe site și în CLI). Rezultatul („Votul tău a fost numărat”) se păstrează în sesiunea scrutinului. Rulează la pornire,
// la reîmprospătarea listei și când aplicația revine în prim-plan; o eroare de rețea se reîncearcă data viitoare.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AppState } from 'react-native'
import { api, finalCheck, type ApiClient } from '../api'
import { useSessionContextForChecks, type VoterSession } from './session'

/** Ce scrutine mai au de verificat: au chitanță și nu au încă un rezultat definitiv al verificării finale. */
export function pendingChecks(sessions: Record<string, VoterSession>): string[] {
  return Object.entries(sessions)
    .filter(([, s]) => s.receipt && (!s.finalCheck || s.finalCheck.status === 'not-tallied'))
    .map(([id]) => id)
}

/**
 * Verifică scrutinele numărate, unul după altul. `checkOne` întoarce rezultatul de păstrat sau null (scrutinul nu e
 * încă numărat, ori serverul nu răspunde: se încearcă din nou data viitoare).
 */
export async function runFinalChecks(
  client: ApiClient,
  sessions: Record<string, VoterSession>,
  save: (electionId: string, patch: Partial<VoterSession>) => void,
): Promise<number> {
  let done = 0
  for (const id of pendingChecks(sessions)) {
    try {
      const election = await client.getElection(id)
      if (election.status !== 'tallied') continue
      const result = await finalCheck(client, id, sessions[id].receipt!, { yieldEvery: 8 })
      save(id, { finalCheck: result })
      done++
    } catch {
      // fără rețea sau server indisponibil: rămâne pentru data viitoare
    }
  }
  return done
}

interface FinalChecksValue {
  /** Rulează acum verificările rămase (de exemplu la tragerea listei în jos). */
  run: () => Promise<void>
  running: boolean
}

const FinalChecksContext = createContext<FinalChecksValue>({ run: async () => undefined, running: false })

export function FinalChecksProvider({ children }: { children: ReactNode }) {
  const { sessions, loaded, update } = useSessionContextForChecks()
  const [running, setRunning] = useState(false)
  const busy = useRef(false)
  // sesiunile de acum, citite de `run` fără să-l recreeze la fiecare schimbare
  const latest = useRef(sessions)
  useEffect(() => {
    latest.current = sessions
  }, [sessions])

  const run = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    setRunning(true)
    try {
      await runFinalChecks(api, latest.current, update)
    } finally {
      busy.current = false
      setRunning(false)
    }
  }, [update])

  // la pornire (după ce sesiunile s-au citit) și la fiecare revenire în prim-plan
  useEffect(() => {
    if (!loaded) return
    void run()
    const sub = AppState.addEventListener('change', (state) => state === 'active' && void run())
    return () => sub.remove()
  }, [loaded, run])

  const value = useMemo(() => ({ run, running }), [run, running])
  return <FinalChecksContext.Provider value={value}>{children}</FinalChecksContext.Provider>
}

export const useFinalChecks = () => useContext(FinalChecksContext)
