import { createHttpClient, createMockBackend, type ApiClient, type MockStorage, type MockTools } from '@evoting/api'
import { getAdminToken } from './admin'
import { API_URL } from './config'

/** Serverul: cel instalat (VITE_API_URL) sau cel integrat, care rulează în browser. */
export const server = API_URL ? ({ kind: 'remote', url: API_URL } as const) : ({ kind: 'local' } as const)

const STORAGE_KEY = 'evoting.server-integrat'

/** Datele serverului integrat rămân în acest browser (localStorage) și după reîncărcarea paginii. */
const browserStorage: MockStorage = {
  load: () => {
    try {
      return localStorage.getItem(STORAGE_KEY)
    } catch {
      return null
    }
  },
  save: (json) => {
    try {
      localStorage.setItem(STORAGE_KEY, json)
    } catch {
      // stocare plină sau blocată: datele rămân doar până la reîncărcare
    }
  },
}

/** Reîncepe demonstrația: scrutinele de demonstrație se generează din nou, cu datele de azi. */
export function resetDemo() {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // nimic de șters
  }
  location.reload()
}

// în testele automate (Vitest, modul „test”), fără latență și fără stocare: fiecare rulare pornește de la zero
const test = import.meta.env.MODE === 'test'
// intrarea în panoul comisiei se verifică și aici, cu token-ul din sessionStorage, ca pe serverul real
const local = server.kind === 'local' ? createMockBackend({ latency: !test, storage: test ? undefined : browserStorage, getAdminToken }) : null

export const api: ApiClient = local ? local.client : createHttpClient(API_URL!, { getAdminToken })

/** Uneltele demonstrative (trustees și alegători de test), doar pe serverul integrat. */
export const demoTools: MockTools | null = local ? local.tools : null

export * from '@evoting/api'
