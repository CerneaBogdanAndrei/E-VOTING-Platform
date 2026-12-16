// Jurnalul de audit cu lanț de hash-uri (protocolul 2): fiecare intrare conține hash-ul celei anterioare, ca la
// registrul buletinelor. Lanțul îl calculează chiar baza de date, într-un trigger (migrarea 013), deci nicio cale
// din aplicație nu-l poate ocoli; serverul integrat îl calculează la fel, aici. Verificatorul public îl reface.
//
//   genesis(e)   = SHA-256(LP("evoting/v2/audit-genesis", e))
//   hash(intrare) = SHA-256(LP("evoting/v2/audit", e, seq, prevHash, actor, action, payload, createdAt))
//
// LP = părțile codificate cu `lengthPrefixed` (lungimea în octeți pe 4 octeți big-endian, apoi UTF-8). `e` e ID-ul
// scrutinului ("" pentru acțiunile fără scrutin, de exemplu membrii comisiei), `seq` numărul intrării în lanțul
// scrutinului (de la 1, în zecimal), `payload` textul JSON exact, așa cum e publicat ("" dacă lipsește), iar
// `createdAt` ora, ISO 8601 în UTC, cu milisecunde.

import { hashParts } from './hash.js'
import { isHex } from './encoding.js'

export const AUDIT_DOMAIN = 'evoting/v2/audit'
export const AUDIT_GENESIS_DOMAIN = 'evoting/v2/audit-genesis'

/** O intrare a jurnalului, așa cum o publică serverul în pachetul de audit. */
export interface AuditChainEntry {
  seq: number
  actor: string
  action: string
  /** Textul JSON al detaliilor, exact cel din hash ("" dacă nu are). */
  payload: string
  createdAt: string
  prevHash: string
  hash: string
}

export const auditGenesis = (electionId: string | null): string => hashParts([AUDIT_GENESIS_DOMAIN, electionId ?? ''])

export const auditEntryHash = (electionId: string | null, e: Omit<AuditChainEntry, 'hash'>): string =>
  hashParts([AUDIT_DOMAIN, electionId ?? '', String(e.seq), e.prevHash, e.actor, e.action, e.payload, e.createdAt])

/** Intrarea următoare din lanț (serverul integrat; pe serverul real, trigger-ul din baza de date). */
export function appendAuditEntry(
  electionId: string | null,
  previous: AuditChainEntry | undefined,
  entry: { actor: string; action: string; payload: string; createdAt: string },
): AuditChainEntry {
  const seq = (previous?.seq ?? 0) + 1
  const prevHash = previous?.hash ?? auditGenesis(electionId)
  const base = { seq, prevHash, ...entry }
  return { ...base, hash: auditEntryHash(electionId, base) }
}

export interface AuditChainProblem {
  where: string
  message: string
}

/** Reface lanțul: numerotarea, legăturile, hash-urile și ordinea în timp. Întoarce problemele găsite. */
export function checkAuditChain(electionId: string | null, entries: readonly AuditChainEntry[]): AuditChainProblem[] {
  const problems: AuditChainProblem[] = []
  let prev = auditGenesis(electionId)
  let prevTime = -Infinity
  entries.forEach((e, k) => {
    const where = `intrarea #${e?.seq ?? k + 1} din jurnal`
    try {
      if (e.seq !== k + 1) problems.push({ where, message: `Poziție așteptată ${k + 1}, găsită ${e.seq}: lipsesc intrări sau ordinea a fost schimbată` })
      if (e.prevHash !== prev) problems.push({ where, message: 'Hash-ul anterior nu corespunde intrării dinainte' })
      if (typeof e.payload !== 'string' || typeof e.actor !== 'string' || typeof e.action !== 'string') {
        problems.push({ where, message: 'Intrarea nu are forma așteptată' })
      } else if (!isHex(e.hash, 32) || auditEntryHash(electionId, e) !== e.hash) {
        problems.push({ where, message: 'Hash-ul recalculat nu corespunde celui publicat: intrarea a fost modificată' })
      }
      const t = Date.parse(e.createdAt)
      if (Number.isNaN(t)) problems.push({ where, message: 'Ora nu e validă' })
      else if (t < prevTime) problems.push({ where, message: 'Ora e mai veche decât a intrării anterioare' })
      else prevTime = t
    } catch (err) {
      problems.push({ where, message: `Intrare malformată: ${err instanceof Error ? err.message : String(err)}` })
    }
    prev = e?.hash
  })
  return problems
}
