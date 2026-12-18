import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { currentServerKey, type BallotReceipt, type FinalCheck, type Registration } from '../api'
import { knownServers } from '../api/config'
import { sessionIndexKey, sessionKey } from './keys'
import { secure } from './storage'
import { seal, unseal, VaultInvalidatedError, type StoredCredential } from './vault'

// Starea alegătorului pe acest telefon, per scrutin: credentialul, înregistrarea și chitanța, niciodată
// opțiunea aleasă. Se păstrează criptat (SecureStore, cu o cheie din Android Keystore), separat pentru
// fiecare server: datele de pe serverul integrat nu se amestecă cu cele de pe un server real. Cu blocarea pornită,
// cheia secretă de vot e în plus sigilată în seiful din Android Keystore (vault.ts), deschis doar după deblocare.
export interface VoterSession {
  credential?: StoredCredential
  registration?: Registration
  receipt?: BallotReceipt
  /** Când a verificat ultima oară că votul e în registrul public, nemodificat. */
  verifiedAt?: string
  /** Verificarea finală, făcută singură după numărare („Votul tău a fost numărat”). */
  finalCheck?: FinalCheck
}

const INDEX_KEY = sessionIndexKey(currentServerKey)
const keyFor = (electionId: string) => sessionKey(currentServerKey, electionId)

interface SessionContextValue {
  sessions: Record<string, VoterSession>
  loaded: boolean
  update: (electionId: string, patch: Partial<VoterSession>) => void
  /** Șterge tot ce s-a păstrat pentru serverul curent (la ștergerea profilului sau resetarea datelor). */
  clearAll: () => Promise<void>
  /** La pornirea blocării: sigilează cheile de vot ale tuturor scrutinelor, de pe toate serverele. */
  sealAll: () => Promise<void>
  /**
   * La oprirea blocării: deschide toate cheile (o singură deblocare). Cheile pe care Android le-a invalidat nu mai pot
   * fi deschise: se șterg (înscrierile rămân, iar o înscriere nouă le înlocuiește dacă alegătorul n-a votat).
   */
  unsealAll: (authenticateStrong: () => Promise<boolean>) => Promise<{ dropped: number }>
}

/** Aplică `change` pe credentialele păstrate ale unui server (altul decât cel curent, deci doar în stocare). */
async function transformStored(server: string, change: (c: StoredCredential) => Promise<StoredCredential | undefined>): Promise<void> {
  const ids: string[] = JSON.parse((await secure.get(sessionIndexKey(server))) ?? '[]')
  for (const id of ids) {
    const raw = await secure.get(sessionKey(server, id))
    if (!raw) continue
    const session = JSON.parse(raw) as VoterSession
    if (!session.credential) continue
    const credential = await change(session.credential)
    await secure.set(sessionKey(server, id), JSON.stringify({ ...session, credential }))
  }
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
    // o cheie nouă (la înscriere) se sigilează înainte să fie păstrată, dacă seiful e pornit
    const sealed = patch.credential ? { ...patch, credential: seal(patch.credential) } : patch
    setSessions((prev) => {
      const next = { ...prev, [electionId]: { ...prev[electionId], ...sealed } }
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

  const save = useCallback((next: Record<string, VoterSession>) => {
    for (const [id, session] of Object.entries(next)) void secure.set(keyFor(id), JSON.stringify(session))
    setSessions(next)
  }, [])

  const sealAll = useCallback(async () => {
    const next: Record<string, VoterSession> = {}
    for (const [id, session] of Object.entries(sessions)) next[id] = session.credential ? { ...session, credential: seal(session.credential) } : session
    save(next)
    for (const server of knownServers(currentServerKey)) {
      if (server !== currentServerKey) await transformStored(server, async (c) => seal(c))
    }
  }, [sessions, save])

  const unsealAll = useCallback(
    async (authenticateStrong: () => Promise<boolean>) => {
      let dropped = 0
      // prima cheie cere deblocarea; celelalte se deschid în aceeași fereastră de timp
      const open = async (c: StoredCredential): Promise<StoredCredential | undefined> => {
        try {
          return await unseal(c, authenticateStrong)
        } catch (err) {
          if (!(err instanceof VaultInvalidatedError)) throw err
          dropped++
          return undefined
        }
      }
      const next: Record<string, VoterSession> = {}
      for (const [id, session] of Object.entries(sessions)) next[id] = session.credential ? { ...session, credential: await open(session.credential) } : session
      for (const server of knownServers(currentServerKey)) {
        if (server !== currentServerKey) await transformStored(server, open)
      }
      save(next)
      return { dropped }
    },
    [sessions, save],
  )

  const value = useMemo(() => ({ sessions, loaded, update, clearAll, sealAll, unsealAll }), [sessions, loaded, update, clearAll, sealAll, unsealAll])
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

/** Pentru verificările finale (final-checks.tsx): toate sesiunile, dacă s-au citit, și scrierea lor. */
export function useSessionContextForChecks() {
  const { sessions, loaded, update } = useSessionContext()
  return { sessions, loaded, update }
}

export function useAllSessions() {
  return useSessionContext().sessions
}

export function useClearSessions() {
  return useSessionContext().clearAll
}

/** Sigilarea și deschiderea tuturor cheilor de vot (la pornirea și oprirea blocării). */
export function useVaultSessions() {
  const { sealAll, unsealAll } = useSessionContext()
  return { sealAll, unsealAll }
}
