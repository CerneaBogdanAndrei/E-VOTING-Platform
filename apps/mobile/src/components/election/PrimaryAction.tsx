import type { Election } from '../../api'
import { formatDateTime } from '../../lib/format'
import type { VoterSession } from '../../lib/session'
import type { Tone } from '../ui'

export type VoterAction = 'vote' | 'revote' | 'register' | 'verify' | 'chip'

export interface ActionPlan {
  /** Mesajul de stare de deasupra butoanelor (dacă e cazul). */
  notice?: { tone: Tone; text: string }
  /** Butoanele de jos, primul e acțiunea principală. */
  buttons: { title: string; action: VoterAction; variant?: 'primary' | 'secondary' }[]
}

/**
 * Ce poate face alegătorul acum la un scrutin, după starea scrutinului și ce a făcut deja de pe acest
 * telefon. `needsChip`: scrutinul cere cartea electronică, iar profilul nu are datele de pe cip.
 * `aaBlocked`: scrutinul cere Active Authentication, iar cipul din profil nu o are (DG15 lipsește).
 */
export function actionPlan(e: Election, session: VoterSession, needsChip: boolean, aaBlocked = false): ActionPlan {
  const verify = { title: 'Verifică votul', action: 'verify' as const }
  const chip = (title: string) => ({ title, action: 'chip' as const })
  const chipNotice = {
    tone: 'accent' as const,
    text: 'La acest scrutin comisia acceptă doar cartea electronică de identitate: datele de pe cip sunt semnate de stat. Citește cipul o singură dată și se păstrează în profil.',
  }
  const aaNotice = {
    tone: 'warn' as const,
    text: 'La acest scrutin, cipul buletinului trebuie să semneze un cod al serverului (Active Authentication), iar buletinul tău nu are această funcție (DG15 lipsește de pe cip). Te poți înscrie doar la secția de votare.',
  }

  if (e.cancellation) {
    return {
      notice: { tone: 'bad', text: `Scrutinul a fost anulat de comisie. Motivul: ${e.cancellation.reason}. Nu se publică rezultat.` },
      buttons: session.receipt ? [{ ...verify, variant: 'secondary' }] : [],
    }
  }

  if (e.status === 'open') {
    if (session.receipt) {
      return {
        notice: e.allowRevote
          ? { tone: 'ok', text: 'Ai votat. Până la închidere poți vota din nou; se numără doar ultimul tău vot.' }
          : { tone: 'ok', text: 'Ai votat. Votul tău e în registrul public.' },
        buttons: e.allowRevote ? [verify, { title: 'Votează din nou', action: 'revote', variant: 'secondary' }] : [verify],
      }
    }
    if (needsChip && !session.registration) return { notice: chipNotice, buttons: [chip('Citește cipul buletinului')] }
    if (aaBlocked && !session.registration) return { notice: aaNotice, buttons: [] }
    return { buttons: [{ title: 'Votează', action: 'vote' }] }
  }

  if (e.status === 'draft') {
    if (session.registration) return { notice: { tone: 'ok', text: `Ești înscris. Votul se deschide pe ${formatDateTime(e.opensAt)}.` }, buttons: [] }
    if (needsChip) return { notice: chipNotice, buttons: [chip('Citește cipul buletinului')] }
    if (aaBlocked) return { notice: aaNotice, buttons: [] }
    return {
      notice: { tone: 'neutral', text: `Votul se deschide pe ${formatDateTime(e.opensAt)}. Te poți înscrie de acum, ca la deschidere să votezi direct.` },
      buttons: [{ title: 'Înscrie-te de acum', action: 'register', variant: 'secondary' }],
    }
  }

  if (e.status === 'tallied') {
    return {
      notice: session.receipt
        ? { tone: 'ok', text: 'Votul tău a intrat la numărare. Rezultatul de mai jos îl poate recalcula oricine din registrul public.' }
        : undefined,
      buttons: session.receipt ? [{ ...verify, variant: 'secondary' }] : [],
    }
  }

  // închis, în așteptarea numărării
  return {
    notice: { tone: 'neutral', text: 'Votul s-a încheiat. Rezultatul apare după ce trustees decriptează împreună totalul voturilor.' },
    buttons: session.receipt ? [{ ...verify, variant: 'secondary' }] : [],
  }
}
