// Cum se prezintă un scrutin alegătorului: textul despre timp și gruparea pe ecranul principal.

import type { Election } from '../api'
import { formatDateTime, formatDuration, intervalPhase } from './format'
import type { VoterSession } from './session'

/** „Se închide peste 4 zile”, „Începe pe 8 dec., 08:00”, „Încheiat”. */
export function timingText(e: Pick<Election, 'status' | 'opensAt' | 'closesAt'>, now = Date.now()): string {
  if (e.status === 'cancelled') return 'Anulat de comisie'
  if (e.status === 'tallied') return 'Rezultatul e publicat'
  if (e.status === 'closed') return 'Votul s-a încheiat; se numără voturile'
  const { phase, remainingMs } = intervalPhase(e.opensAt, e.closesAt, now)
  if (phase === 'before') return `Începe pe ${formatDateTime(e.opensAt)} (peste ${formatDuration(remainingMs)})`
  if (phase === 'during') return e.status === 'open' ? `Se închide peste ${formatDuration(remainingMs)}` : 'Așteaptă deschiderea de către comisie'
  return 'Intervalul de vot s-a încheiat'
}

export interface ElectionGroups {
  /** Deschise, la care alegătorul n-a votat încă. */
  toVote: Election[]
  /** Deschise, la care a votat. */
  voted: Election[]
  upcoming: Election[]
  finished: Election[]
}

export function groupElections(elections: Election[], sessions: Record<string, VoterSession>): ElectionGroups {
  const byClose = (a: Election, b: Election) => Date.parse(a.closesAt) - Date.parse(b.closesAt)
  const open = elections.filter((e) => e.status === 'open').sort(byClose)
  return {
    toVote: open.filter((e) => !sessions[e.id]?.receipt),
    voted: open.filter((e) => !!sessions[e.id]?.receipt),
    upcoming: elections.filter((e) => e.status === 'draft').sort((a, b) => Date.parse(a.opensAt) - Date.parse(b.opensAt)),
    finished: elections.filter((e) => e.status === 'closed' || e.status === 'tallied' || e.status === 'cancelled').sort((a, b) => -byClose(a, b)),
  }
}
