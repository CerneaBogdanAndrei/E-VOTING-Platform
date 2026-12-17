import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { currentServerKey, type BallotReceipt, type Registration, type VoterCredential } from '../api'
import { sessionIndexKey, sessionKey } from './keys'
import { secure } from './storage'

// Starea alegătorului pe acest telefon, per scrutin: credentialul, înregistrarea și chitanța, niciodată
// opțiunea aleasă. Se păstrează criptat (SecureStore, cu o cheie din Android Keystore), separat pentru
// fiecare server: datele de pe serverul integrat nu se amestecă cu cele de pe un server real.
export interface VoterSession {
  credential?: VoterCredential
  registration?: Registration
  receipt?: BallotReceipt
  /** Când a verificat ultima oară că votul e în registrul public, nemodificat. */
  verifiedAt?: string
}

const INDEX_KEY = sessionIndexKey(currentServerKey)
const keyFor = (electionId: string) => sessionKey(currentServerKey, electionId)

interface SessionContextValue {
  sessions: Record<string, VoterSession>
  loaded: boolean
  update: (electionId: string, patch: Partial<VoterSession>) => void
  /** Șterge tot ce s-a păstrat pentru serverul curent (la ștergerea profilului sau resetarea datelor). */
  clearAll: () => Promise<void>
}

const SessionContext = createContext<SessionContextValue | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [sessions, setSessions] = useState<Record<string, VoterSession>>({})
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const ids: string[] = JSON.parse((await secure.get(INDEX_KEY)) ?? '[]')
      const restored: Record<string, VoterSession> = {}
      for (const id of ids) {
        const raw = await secure.get(keyFor(id))
        if (raw) restored[id] = JSON.parse(raw)
      }
      if (!cancelled) {
        setSessions((prev) => ({ ...restored, ...prev }))
        setLoaded(true)
      }
    })().catch(() => setLoaded(true))
    return () => {
      cancelled = true
    }
  }, [])

  const update = useCallback((electionId: string, patch: Partial<VoterSession>) => {
    setSessions((prev) => {
      const next = { ...prev, [electionId]: { ...prev[electionId], ...patch } }
      void secure.set(keyFor(electionId), JSON.stringify(next[electionId]))
      void secure.set(INDEX_KEY, JSON.stringify(Object.keys(next)))
      return next
    })
  }, [])

  const clearAll = useCallback(async () => {
    const ids = Object.keys(sessions)
    for (const id of ids) await secure.remove(keyFor(id))
    await secure.remove(INDEX_KEY)
    setSessions({})
  }, [sessions])

  const value = useMemo(() => ({ sessions, loaded, update, clearAll }), [sessions, loaded, update, clearAll])
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

function useSessionContext() {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error('Sesiunile se folosesc doar în interiorul SessionProvider')
  return ctx
}

export function useSession(electionId: string) {
  const ctx = useSessionContext()
  const session = ctx.sessions[electionId] ?? {}
  // stabil cât timp scrutinul e același (ctx.update nu se schimbă), ca să poată sta în dependențele efectelor
  const updateAll = ctx.update
  const update = useCallback((patch: Partial<VoterSession>) => updateAll(electionId, patch), [updateAll, electionId])
  return { session, update, loaded: ctx.loaded }
}

export function useAllSessions() {
  return useSessionContext().sessions
}

export function useClearSessions() {
  return useSessionContext().clearAll
}
