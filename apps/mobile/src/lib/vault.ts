// Seiful cheilor de vot: cu blocarea aplicației pornită, cheia secretă a fiecărui scrutin se păstrează criptată cu o
// cheie din Android Keystore care se poate folosi doar la scurt timp după deblocarea telefonului (amprentă puternică sau
// PIN/model). Fără deblocare, cheia de vot nu poate fi citită nici de cineva care ajunge la datele aplicației.
// Pe web și în teste modulul nativ lipsește: funcțiile nu fac nimic, iar cheia rămâne doar în SecureStore, ca înainte.

import type { VoterCredential } from '../api'
import { securityModule } from './native'

/** Cât timp după deblocare se poate deschide cheia de vot (secunde). */
export const VAULT_VALIDITY_SECONDS = 120

/** Credentialul păstrat: cheia secretă în clar (fără seif) sau sigilată (`sealed`, cu `secretKey` gol). */
export type StoredCredential = VoterCredential & { sealed?: string }

/** Deblocarea a fost anulată sau nu a reușit: cheia de vot rămâne închisă. */
export class VaultLockedError extends Error {
  constructor() {
    super('Cheia de vot se deschide doar după ce deblochezi telefonul (amprentă sau PIN). Încearcă din nou.')
  }
}

/** Android a invalidat seiful (blocarea ecranului a fost scoasă sau schimbată): cheile sigilate nu mai pot fi deschise. */
export class VaultInvalidatedError extends Error {
  constructor() {
    super(
      'Cheia de vot de pe acest telefon nu mai poate fi deschisă: blocarea ecranului telefonului a fost scoasă sau schimbată, iar Android a invalidat-o. Dacă n-ai votat încă la acest scrutin, înscrie-te din nou: înscrierea nouă înlocuiește cheia veche.',
    )
  }
}

/** Telefonul poate ține seiful (are modulul nativ și blocarea ecranului pusă). */
export function vaultSupported(): boolean {
  try {
    return !!securityModule?.vaultSupported()
  } catch {
    return false
  }
}

/** Seiful există: cheile noi se sigilează. */
export function vaultActive(): boolean {
  try {
    return !!securityModule?.vaultHasKey()
  } catch {
    return false
  }
}

/** O pereche nouă în Keystore (la pornirea blocării). */
export function createVault(): boolean {
  if (!vaultSupported()) return false
  securityModule!.vaultCreateKey(VAULT_VALIDITY_SECONDS)
  return true
}

/** Seiful dispare (la oprirea blocării, după ce cheile au fost deschise, și la ștergerea profilului). */
export function deleteVault() {
  try {
    securityModule?.vaultDeleteKey()
  } catch {
    // nimic de șters
  }
}

/** Sigilează cheia secretă (fără deblocare: se folosește cheia publică). Fără seif, credentialul rămâne cum e. */
export function seal(c: StoredCredential): StoredCredential {
  if (c.sealed || !vaultActive()) return c
  return { publicKey: c.publicKey, secretKey: '', sealed: securityModule!.vaultSeal(c.secretKey) }
}

const codeOf = (err: unknown) => (typeof err === 'object' && err !== null ? (err as { code?: unknown }).code : undefined)

/**
 * Deschide cheia secretă. Dacă deblocarea a trecut de prea mult (sau a fost cu o metodă slabă, de exemplu fața pe unele
 * telefoane), cere-o o dată prin `authenticateStrong` (amprentă puternică sau PIN), apoi încearcă din nou.
 */
export async function unseal(c: StoredCredential, authenticateStrong: () => Promise<boolean>): Promise<VoterCredential> {
  if (!c.sealed) return { publicKey: c.publicKey, secretKey: c.secretKey }
  const module = securityModule
  if (!module) throw new VaultInvalidatedError()
  const open = async () => ({ publicKey: c.publicKey, secretKey: await module.vaultUnseal(c.sealed!) })
  const invalid = (err: unknown) => codeOf(err) === 'KEY_INVALIDATED' || codeOf(err) === 'NO_KEY'
  try {
    return await open()
  } catch (err) {
    if (invalid(err)) throw new VaultInvalidatedError()
    if (codeOf(err) !== 'AUTH_REQUIRED') throw err
  }
  if (!(await authenticateStrong())) throw new VaultLockedError()
  try {
    return await open()
  } catch (err) {
    if (invalid(err)) throw new VaultInvalidatedError()
    if (codeOf(err) === 'AUTH_REQUIRED') throw new VaultLockedError()
    throw err
  }
}
