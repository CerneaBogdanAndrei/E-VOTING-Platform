// Toate cheile sub care aplicația păstrează date în SecureStore (criptat, cu o cheie din Android Keystore), într-un
// singur loc: așa, „Șterge profilul” (wipe.ts) știe sigur tot ce are de șters.

import { safeKey } from './storage'

/** Buletinul din profil (cu CNP-ul și, la citirea cipului, datele de pe cip și CAN-ul). */
export const PROFILE_KEY = 'evoting.profile'
/** Blocarea aplicației cu amprenta, fața sau PIN-ul. */
export const LOCK_KEY = 'evoting.lock'
/** Serverul ales (`local` sau adresa). */
export const SERVER_CHOICE_KEY = 'evoting.server'
/** Serverele folosite vreodată pe acest telefon (cheile lor, ca în `serverKey`), ca ștergerea să le prindă pe toate. */
export const SERVERS_KEY = 'evoting.servers'
/** Tema aleasă (automată, zi, noapte). */
export const APPEARANCE_KEY = 'evote.appearance'

/** Lista scrutinelor cu date păstrate, pentru un server. */
export const sessionIndexKey = (server: string) => `evoting.${server}.sessions`
/** Credentialul, înregistrarea și chitanța de la un scrutin, pe un server. */
export const sessionKey = (server: string, electionId: string) => `evoting.${server}.session.${safeKey(electionId)}`
