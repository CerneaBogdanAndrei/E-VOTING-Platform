import { createHttpClient, createMockBackend, type ApiClient, type MockTools } from '@evoting/api'
import { localServerStorage } from '../lib/local-server'
import { loadServerChoice, rememberServer, serverKey } from './config'

/** Serverul ales la pornire (Profil → Server îl schimbă și repornește aplicația). */
export const server = loadServerChoice()

/** Cheia sub care se păstrează datele alegătorului pentru acest server. */
export const currentServerKey = serverKey(server)
// registrul serverelor folosite: „Șterge profilul” șterge datele de pe toate, nu doar de pe cel curent
rememberServer(currentServerKey)

// Serverul integrat: datele de demonstrație se generează la prima pornire, apoi se păstrează pe telefon.
// Orice buletin valid se poate înregistra (pe un server real, lista alegătorilor o importă comisia).
const local =
  server.kind === 'local'
    ? createMockBackend({ seedVoters: { open: 6, tallied: 10 }, storage: localServerStorage, openEnrollment: true, latency: process.env.NODE_ENV !== 'test' })
    : null

export const api: ApiClient = local ? local.client : createHttpClient(server.kind === 'remote' ? server.url : '')

/** Uneltele demonstrative (închiderea și numărarea la cerere), doar pe serverul integrat. */
export const demoTools: MockTools | null = local ? local.tools : null

export * from '@evoting/api'
