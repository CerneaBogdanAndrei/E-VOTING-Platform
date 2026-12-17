// Serverul integrat: backend-ul care rulează în aplicație (pe telefon sau în browser), cu aceleași reguli
// ca serverul real, ca interfața să poată fi folosită fără server. Criptografia e cea reală
// (@evoting/crypto): buletinele au dovezi verificate, iar rezultatul vine din decriptarea parțială a
// agregatului. Cu `storage`, starea se păstrează între porniri (fișier pe telefon, localStorage în browser).
//
//   state.ts   starea (ce ar fi în tabelele serverului), salvarea și reluarea ei
//   rules.ts   regulile serverului: scrutin, chei, înregistrare, vot, numărare
//   seed.ts    scrutinele de demonstrație
//   client.ts  implementarea ApiClient, rută cu rută
//   tools.ts   uneltele demonstrative (țin locul CLI-ului de trustee și al alegătorilor)

import type { ApiClient } from '../contract/index.js'
import { createMockClient, type Run } from './client.js'
import { delay } from './random.js'
import { autoClose } from './rules.js'
import { seedDemoElections, type SeedVoters } from './seed.js'
import { createMockContext, isSavedState, type MockContext } from './state.js'
import { createMockTools, type MockTools } from './tools.js'

export type { MockTools } from './tools.js'
export type { SavedState } from './state.js'

/** Unde își păstrează serverul integrat datele: un singur text JSON. */
export interface MockStorage {
  load(): string | null | Promise<string | null>
  save(json: string): void | Promise<void>
}

export interface MockOptions {
  /** Câți alegători votează în scrutinele de demonstrație. Pe telefon, mai puțini (criptarea e mai lentă). */
  seedVoters?: SeedVoters
  latency?: boolean
  /** Confirmarea dublă (doi membri) pentru închidere, anulare și ștergerea datelor; implicit oprită în demonstrație. */
  dualControl?: boolean
  /** Fără el, datele se pierd la închiderea aplicației; cu el, se reiau la următoarea pornire. */
  storage?: MockStorage
  /** Orice buletin valid devine eligibil la înregistrare (modul demonstrativ; pe serverul real lista o importă comisia). */
  openEnrollment?: boolean
  /** Token-ul comisiei (site-ul): intrarea în panou se verifică, ca pe serverul real. */
  getAdminToken?: () => string | null
}

/** Starea salvată, dacă există și are formatul curent; altfel null (datele de demonstrație se generează din nou). */
async function loadSaved(ctx: MockContext, storage: MockStorage | undefined): Promise<boolean> {
  if (!storage) return false
  try {
    const raw = await storage.load()
    if (!raw) return false
    const saved: unknown = JSON.parse(raw)
    if (!isSavedState(saved)) return false
    ctx.restore(saved)
    return true
  } catch {
    // un fișier stricat nu trebuie să blocheze aplicația: se pornește de la zero
    return false
  }
}

export function createMockBackend(options: MockOptions = {}): { client: ApiClient; tools: MockTools } {
  const ctx = createMockContext()
  const seedVoters = options.seedVoters ?? { open: 6, tallied: 12 }
  const { storage } = options

  // salvările se fac pe rând, și doar când starea s-a schimbat față de ultima salvare
  let lastSaved = ''
  let saving: Promise<void> = Promise.resolve()
  const persist = () => {
    if (!storage) return
    saving = saving
      .then(async () => {
        const { savedAt: _s, ...rest } = ctx.dump()
        const fingerprint = JSON.stringify(rest)
        if (fingerprint === lastSaved) return
        lastSaved = fingerprint
        await storage.save(JSON.stringify({ ...rest, savedAt: new Date().toISOString() }))
      })
      .catch(() => undefined)
  }

  let ready: Promise<void> | null = null
  const run: Run = async (fn) => {
    // Datele se citesc (sau se generează) la prima cerere, nu la importul modulului.
    ready ??= delay(0).then(async () => {
      if (!(await loadSaved(ctx, storage))) seedDemoElections(ctx, seedVoters)
      persist()
    })
    await ready
    if (options.latency !== false) await delay()
    // ce face serverul real periodic: închide scrutinele a căror dată de închidere a trecut
    autoClose(ctx)
    try {
      return await fn()
    } finally {
      persist()
    }
  }

  const client = createMockClient(ctx, run, { openEnrollment: options.openEnrollment, getAdminToken: options.getAdminToken, dualControl: options.dualControl })
  const tools = createMockTools(ctx, client, run)
  return { client, tools }
}
