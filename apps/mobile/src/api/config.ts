// Serverul cu care vorbește aplicația. Implicit, serverul integrat: același backend (reguli, criptografie)
// rulează în aplicație, cu datele păstrate pe telefon, ca aplicația să meargă singură, fără internet.
// Din Profil → Server se poate pune adresa unui server instalat (instituția care organizează votul);
// alegerea se păstrează în SecureStore și se aplică la repornirea aplicației.
// La construirea APK-ului, EXPO_PUBLIC_API_URL dă serverul implicit (necompletat = cel integrat).

import { SERVER_CHOICE_KEY, SERVERS_KEY } from '../lib/keys'
import { safeKey, secure } from '../lib/storage'

export type ServerChoice = { kind: 'local' } | { kind: 'remote'; url: string }

const KEY = SERVER_CHOICE_KEY
const BUILD_URL: string | undefined = process.env.EXPO_PUBLIC_API_URL || undefined

/** Adresele din rețeaua locală, singurele acceptate fără HTTPS (un server pe calculatorul din aceeași rețea Wi-Fi). */
export function isPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (h === 'localhost' || h.endsWith('.local') || h === '::1') return true
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h)
  if (!m) return false
  const [a, b] = [Number(m[1]), Number(m[2])]
  return a === 10 || a === 127 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31)
}

/**
 * Adresa unui server, verificată: HTTPS, sau HTTP doar în rețeaua locală (votul e criptat oricum, dar
 * sesiunea alegătorului ar circula în clar). Întoarce adresa curățată sau motivul refuzului.
 */
export function checkServerUrl(input: string): { ok: true; url: string } | { ok: false; reason: string } {
  const raw = input.trim()
  if (!raw) return { ok: false, reason: 'Scrie adresa serverului.' }
  let url: URL
  try {
    url = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : `https://${raw}`)
  } catch {
    return { ok: false, reason: 'Adresa nu e validă (exemplu: https://vot.universitate.ro).' }
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return { ok: false, reason: 'Adresa trebuie să înceapă cu https://.' }
  if (url.protocol === 'http:' && !isPrivateHost(url.hostname)) {
    return { ok: false, reason: 'Fără HTTPS se acceptă doar un server din rețeaua locală (192.168.…, 10.…). Pe internet, folosește https://.' }
  }
  return { ok: true, url: `${url.origin}${url.pathname}`.replace(/\/+$/, '') }
}

/** Serverul ales (citit sincron, la pornire). */
export function loadServerChoice(): ServerChoice {
  const saved = secure.getSync(KEY)
  if (saved === 'local') return { kind: 'local' }
  if (saved) {
    const checked = checkServerUrl(saved)
    if (checked.ok) return { kind: 'remote', url: checked.url }
  }
  if (BUILD_URL) {
    const checked = checkServerUrl(BUILD_URL)
    if (checked.ok) return { kind: 'remote', url: checked.url }
  }
  return { kind: 'local' }
}

export function saveServerChoice(choice: ServerChoice) {
  secure.setSync(KEY, choice.kind === 'local' ? 'local' : choice.url)
}

/** Datele alegătorului (înregistrări, chitanțe) se țin separat pentru fiecare server. */
export const serverKey = (choice: ServerChoice) => (choice.kind === 'local' ? 'local' : safeKey(choice.url.replace(/^https?:\/\//, '')))

/** Serverul din build (EXPO_PUBLIC_API_URL), dacă e unul valid. */
export function buildServerKey(): string | null {
  if (!BUILD_URL) return null
  const checked = checkServerUrl(BUILD_URL)
  return checked.ok ? serverKey({ kind: 'remote', url: checked.url }) : null
}

/** Serverele folosite vreodată pe telefon (registrul din SecureStore). */
export function usedServers(): string[] {
  try {
    const list: unknown = JSON.parse(secure.getSync(SERVERS_KEY) ?? '[]')
    return Array.isArray(list) ? list.filter((s): s is string => typeof s === 'string') : []
  } catch {
    return []
  }
}

/** Notează serverul în registru (la pornire, pentru serverul curent), ca „Șterge profilul” să-i găsească datele. */
export function rememberServer(key: string) {
  const list = usedServers()
  if (!list.includes(key)) secure.setSync(SERVERS_KEY, JSON.stringify([...list, key]))
}

/** Toate serverele ale căror date pot exista pe telefon: cele din registru, cel integrat, cel din build și cel curent. */
export function knownServers(current: string): string[] {
  return [...new Set(['local', current, ...(buildServerKey() ? [buildServerKey()!] : []), ...usedServers()])]
}

/**
 * Starea unui server: `/health` răspunde și baza de date răspunde. Folosit la „Testează conexiunea”.
 * Primul răspuns poate întârzia (un server gratuit care „doarme” pornește în câteva zeci de secunde).
 */
export async function checkServerHealth(url: string, timeoutMs = 20_000): Promise<{ ok: boolean; text: string }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const started = Date.now()
  try {
    const res = await fetch(`${url}/health`, { signal: controller.signal })
    const ms = Date.now() - started
    if (res.ok) return { ok: true, text: `Conectat. Serverul și baza de date răspund (${ms} ms).` }
    if (res.status === 503) return { ok: false, text: 'Serverul răspunde, dar baza lui de date nu.' }
    return { ok: false, text: `Serverul a răspuns cu eroarea ${res.status}. Verifică adresa.` }
  } catch {
    return {
      ok: false,
      text: controller.signal.aborted
        ? 'Serverul nu a răspuns în 20 de secunde.'
        : 'Serverul nu poate fi contactat. Verifică adresa și conexiunea la internet.',
    }
  } finally {
    clearTimeout(timer)
  }
}
