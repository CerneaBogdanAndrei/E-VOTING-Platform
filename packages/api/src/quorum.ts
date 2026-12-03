// Cvorumul: câți alegători trebuie să voteze, după setarea scrutinului (o fracție din eligibili, plus unu).

import { ApiError, type Election, type Quorum } from './contract/index.js'

/** Ca până la setarea per scrutin: o treime din eligibili + 1. */
export const DEFAULT_QUORUM: Quorum = { numerator: 1, denominator: 3 }

/** Variantele din formular; serverul acceptă orice fracție subunitară cu numitorul până la 100. */
export const QUORUM_PRESETS: readonly { quorum: Quorum; label: string }[] = [
  { quorum: { numerator: 0, denominator: 1 }, label: 'Fără cvorum' },
  { quorum: { numerator: 1, denominator: 3 }, label: 'O treime din eligibili + 1' },
  { quorum: { numerator: 1, denominator: 2 }, label: 'Jumătate din eligibili + 1' },
  { quorum: { numerator: 2, denominator: 3 }, label: 'Două treimi din eligibili + 1' },
]

export const sameQuorum = (a: Quorum, b: Quorum) => a.numerator * b.denominator === b.numerator * a.denominator

/** Câți alegători trebuie să voteze; 0 = fără cvorum. */
export function quorumRequired(q: Quorum, eligible: number): number {
  if (q.numerator === 0) return 0
  return Math.floor((eligible * q.numerator) / q.denominator) + 1
}

/** Cvorumul unui scrutin acum: câți trebuie, câți au votat, câți mai lipsesc. */
export function quorumState(e: Pick<Election, 'quorum' | 'stats'>): { required: number; voters: number; reached: boolean; missing: number } {
  const required = quorumRequired(e.quorum, e.stats.eligible)
  const voters = e.stats.voters
  return { required, voters, reached: voters >= required, missing: Math.max(0, required - voters) }
}

/** „1/3 + 1”, „fără cvorum”. */
export const quorumLabel = (q: Quorum) => (q.numerator === 0 ? 'fără cvorum' : `${q.numerator}/${q.denominator} + 1`)

/** Validarea setării primite de la comisie (aceleași reguli ca în baza de date). */
export function parseQuorum(value: unknown): Quorum {
  const q = value as Partial<Quorum> | null
  const ok =
    !!q &&
    typeof q === 'object' &&
    Number.isInteger(q.numerator) &&
    Number.isInteger(q.denominator) &&
    q.denominator! >= 1 &&
    q.denominator! <= 100 &&
    q.numerator! >= 0 &&
    q.numerator! < q.denominator!
  if (!ok) throw new ApiError(400, 'Cvorumul e o fracție subunitară din eligibili: numărător ≥ 0, mai mic decât numitorul (1–100)')
  return { numerator: q.numerator!, denominator: q.denominator! }
}
