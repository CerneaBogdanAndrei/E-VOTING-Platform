// Profilul alegătorului: buletinul lui, citit o singură dată (cip NFC, cameră sau de mână) și păstrat
// criptat pe telefon. Nu există cont pe server și nicio parolă: „contul” e buletinul, iar cu el aplicația
// face înregistrarea la fiecare scrutin dintr-o atingere. Cheia de vot se generează pe telefon, separat
// pentru fiecare scrutin, și nu pleacă niciodată de pe el.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { generateCredential } from '@evoting/crypto'
import { chipSummary, cnpBirthDate, type ApiClient, type ChipEvidence, type Election, type MrzData, type Registration, type VoterCredential } from '../api'
import type { ChipRead } from './native'
import { LOCK_KEY, PROFILE_KEY } from './keys'
import { secure } from './storage'
import { createVault, deleteVault } from './vault'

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
   * `can`: codul de acces de pe fața buletinului, păstrat (criptat, ca tot profilul) ca cipul să poată fi citit din nou
   * la înscrierea într-un scrutin „doar NFC”, fără să fie cerut iar; lipsește la profilurile mai vechi.
   */
  chip: { dg1: string; sod: string; evidence?: ChipEvidence; can?: string } | null
  createdAt: string
}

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

/** Scrutinul „doar NFC” cere ca cipul să semneze provocarea serverului chiar la înscriere (`registerWithChipChallenge`). */
export class NeedsLiveChipError extends Error {
  constructor() {
    super('La acest scrutin, cipul buletinului confirmă înscrierea chiar acum: apropie buletinul de telefon.')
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
  if (needsLiveChip(election, identity)) throw new NeedsLiveChipError()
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

/**
 * La un scrutin „doar NFC”, cipul trebuie citit din nou la înscriere, ca să semneze provocarea serverului (Active
 * Authentication), dacă are DG15 sau dacă nu se știe (profil citit cu o versiune mai veche). Fără DG15, ajung datele
 * din profil (doar dacă politica scrutinului nu cere Active Authentication; vezi `activeAuthBlocked`).
 */
export function needsLiveChip(election: Pick<Election, 'requireNfc'>, identity: Identity): boolean {
  if (!election.requireNfc || !identity.chip) return false
  return chipSummary(identity.chip.evidence).dg15 !== false
}

/** Scrutinul cere Active Authentication, iar cipul din profil nu o are (DG15 lipsește): înscrierea nu e posibilă din aplicație. */
export function activeAuthBlocked(election: Pick<Election, 'requireNfc' | 'activeAuthentication'>, identity: Identity): boolean {
  return election.requireNfc && election.activeAuthentication === 'required' && !!identity.chip && chipSummary(identity.chip.evidence).dg15 === false
}

/**
 * Înscrierea la un scrutin „doar NFC” cu cipul citit chiar acum: serverul dă o provocare de 8 octeți, cipul o semnează
 * la citire (Active Authentication), iar serverul verifică semnătura cu cheia din DG15. Provocarea e de unică folosință
 * și expiră în câteva minute, deci o copie a datelor sau o semnătură veche nu trec.
 */
export async function registerWithChipChallenge(
  api: ApiClient,
  election: Pick<Election, 'id'>,
  readChip: (challenge: string) => Promise<ChipRead>,
): Promise<{ credential: VoterCredential; registration: Registration; read: ChipRead }> {
  const challenge = await api.requestNfcChallenge(election.id)
  const read = await readChip(challenge.challenge)
  const credential = generateCredential()
  const registration = await api.registerNfc(election.id, {
    dg1: read.dg1,
    sod: read.sod,
    chip: { ...read.chip, aaChallengeId: challenge.id },
    credentialPubkey: credential.publicKey,
  })
  return { credential, registration, read }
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

  // cu blocarea pornită, cheile de vot noi se sigilează în seiful din Keystore (vault.ts); oprită, seiful dispare
  // (cheile existente le deschide înainte `unsealAll`, din ecranul Profil)
  const setLockEnabled = useCallback(async (on: boolean) => {
    if (on) createVault()
    else deleteVault()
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
