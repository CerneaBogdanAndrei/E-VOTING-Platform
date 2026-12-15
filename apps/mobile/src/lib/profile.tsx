// Profilul alegătorului: buletinul lui, citit o singură dată (cip NFC, cameră sau de mână) și păstrat
// criptat pe telefon. Nu există cont pe server și nicio parolă: „contul” e buletinul, iar cu el aplicația
// face înregistrarea la fiecare scrutin dintr-o atingere. Cheia de vot se generează pe telefon, separat
// pentru fiecare scrutin, și nu pleacă niciodată de pe el.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { generateCredential } from '@evoting/crypto'
import { cnpBirthDate, type ApiClient, type ChipEvidence, type Election, type MrzData, type Registration, type VoterCredential } from '../api'
import { secure } from './storage'

export type IdentitySource = 'nfc' | 'camera' | 'mrz' | 'manual'

export interface Identity {
  surname: string
  givenNames: string
  cnp: string
  documentNumber: string | null
  /** AAAA-LL-ZZ */
  birthDate: string | null
  /** AAAA-LL-ZZ */
  expiryDate: string | null
  /** Cum a fost citit buletinul. */
  source: IdentitySource
  /**
   * Datele de pe cip (base64), doar la citirea NFC: serverul verifică pe ele semnătura statului.
   * `evidence`: ce a aflat telefonul despre originalitatea cipului (lipsește la profilurile mai vechi).
   */
  chip: { dg1: string; sod: string; evidence?: ChipEvidence } | null
  createdAt: string
}

const PROFILE_KEY = 'evoting.profile'
const LOCK_KEY = 'evoting.lock'

export function identityFromMrz(mrz: MrzData, source: IdentitySource, chip: Identity['chip'] = null): Identity {
  if (!mrz.cnp) throw new Error('Din acest document nu s-a putut reconstitui CNP-ul.')
  return {
    surname: mrz.surname,
    givenNames: mrz.givenNames,
    cnp: mrz.cnp,
    documentNumber: mrz.documentNumber || null,
    birthDate: mrz.birthDate || null,
    expiryDate: mrz.expiryDate || null,
    source,
    chip,
    createdAt: new Date().toISOString(),
  }
}

export function manualIdentity(surname: string, givenNames: string, cnp: string): Identity {
  return {
    surname: surname.trim().toUpperCase(),
    givenNames: givenNames.trim().toUpperCase(),
    cnp,
    documentNumber: null,
    birthDate: cnpBirthDate(cnp),
    expiryDate: null,
    source: 'manual',
    chip: null,
    createdAt: new Date().toISOString(),
  }
}

/** „POPESCU” → „Popescu”, „ANA-MARIA” → „Ana-Maria”. */
const titleCase = (s: string) =>
  s
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.replace(/(^|-)(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toUpperCase()))
    .join(' ')

export const firstName = (id: Identity) => titleCase(id.givenNames.split(/\s+/)[0] ?? '')
export const fullName = (id: Identity) => `${titleCase(id.givenNames)} ${titleCase(id.surname)}`.trim()

/** CNP-ul ascuns pe ecran: prima și ultimele patru cifre. */
export const maskCnp = (cnp: string) => `${cnp[0]}${'•'.repeat(Math.max(0, cnp.length - 5))}${cnp.slice(-4)}`

export const sourceLabel: Record<IdentitySource, string> = {
  nfc: 'Verificat cu cipul (NFC)',
  camera: 'Citit cu camera',
  mrz: 'Introdus din zona MRZ',
  manual: 'Introdus de mână',
}

/** Scrutinul cere cartea electronică, iar profilul a fost citit doar optic sau de mână. */
export class NeedsChipError extends Error {
  constructor() {
    super('Acest scrutin acceptă doar cartea electronică de identitate, citită prin NFC.')
  }
}

/**
 * Înregistrarea la un scrutin cu buletinul din profil: o pereche de chei nouă (doar pentru acest scrutin),
 * iar serverul leagă cheia publică de persoană. Cu cip, serverul verifică semnătura statului pe date.
 */
export async function registerWithProfile(
  api: ApiClient,
  election: Pick<Election, 'id' | 'requireNfc'>,
  identity: Identity,
): Promise<{ credential: VoterCredential; registration: Registration }> {
  if (election.requireNfc && !identity.chip) throw new NeedsChipError()
  const credential = generateCredential()
  const registration = identity.chip
    ? await api.registerNfc(election.id, {
        dg1: identity.chip.dg1,
        sod: identity.chip.sod,
        chip: identity.chip.evidence,
        credentialPubkey: credential.publicKey,
      })
    : await api.registerOcr(election.id, { cnp: identity.cnp, credentialPubkey: credential.publicKey })
  return { credential, registration }
}

interface ProfileContextValue {
  identity: Identity | null
  loaded: boolean
  saveIdentity: (identity: Identity) => Promise<void>
  removeIdentity: () => Promise<void>
  lockEnabled: boolean
  setLockEnabled: (on: boolean) => Promise<void>
}

const ProfileContext = createContext<ProfileContextValue | null>(null)

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [identity, setIdentity] = useState<Identity | null>(null)
  const [loaded, setLoaded] = useState(false)
  // citită sincron, ca aplicația să pornească direct blocată (fără să arate datele o clipă)
  const [lockEnabled, setLock] = useState(() => secure.getSync(LOCK_KEY) === 'on')

  useEffect(() => {
    let cancelled = false
    secure
      .get(PROFILE_KEY)
      .then((raw) => {
        if (!cancelled && raw) setIdentity(JSON.parse(raw) as Identity)
      })
      .catch(() => undefined)
      .finally(() => !cancelled && setLoaded(true))
    return () => {
      cancelled = true
    }
  }, [])

  const saveIdentity = useCallback(async (id: Identity) => {
    await secure.set(PROFILE_KEY, JSON.stringify(id))
    setIdentity(id)
  }, [])

  const removeIdentity = useCallback(async () => {
    await secure.remove(PROFILE_KEY)
    await secure.remove(LOCK_KEY)
    setIdentity(null)
    setLock(false)
  }, [])

  const setLockEnabled = useCallback(async (on: boolean) => {
    await secure.set(LOCK_KEY, on ? 'on' : 'off')
    setLock(on)
  }, [])

  const value = useMemo(
    () => ({ identity, loaded, saveIdentity, removeIdentity, lockEnabled, setLockEnabled }),
    [identity, loaded, saveIdentity, removeIdentity, lockEnabled, setLockEnabled],
  )
  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>
}

export function useProfile() {
  const ctx = useContext(ProfileContext)
  if (!ctx) throw new Error('Profilul se folosește doar în interiorul ProfileProvider')
  return ctx
}
