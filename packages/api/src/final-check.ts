// Verificarea finală a votului, după numărare (aplicația o face singură când scrutinul devine `tallied`): votul de pe
// telefon e în registrul închis, exact cum a plecat, e ultimul vot al alegătorului (la revot), iar verificatorul public
// trece pe tot scrutinul, deci rezultatul publicat include votul. Marca de timp RFC 3161 nu se verifică aici (cere
// certificatele autorității și ASN.1): o verifică site-ul și CLI-ul; pe telefon, pasul ei verifică doar că marca se
// referă la registrul publicat.

import { verifyElection, type VerifyOptions } from '@evoting/crypto'
import type { ApiClient, BallotReceipt } from './contract/index.js'
import { verifyOwnBallot } from './voter.js'

export type FinalCheckStatus = 'counted' | 'replaced' | 'missing' | 'modified' | 'verifier-failed' | 'not-tallied'

export interface FinalCheck {
  /** Când s-a făcut (ISO 8601). */
  at: string
  status: FinalCheckStatus
  /** Votul a fost numărat: totul a trecut. */
  counted: boolean
  /** Poziția votului pe registru. */
  seq?: number
  /** Poziția votului ulterior care l-a înlocuit (revot), dacă e cazul. */
  replacedBy?: number
  /** Pașii verificatorului care au picat. */
  failedSteps?: string[]
  /** Ce s-a aflat, pe înțeles. */
  detail: string
}

export async function finalCheck(
  api: ApiClient,
  electionId: string,
  receipt: Pick<BallotReceipt, 'trackingCode' | 'ballotHash'>,
  options: Pick<VerifyOptions, 'work' | 'yieldEvery'> = {},
  now = new Date(),
): Promise<FinalCheck> {
  const at = now.toISOString()
  const own = await verifyOwnBallot(api, electionId, receipt)
  if (own.status === 'missing') {
    return { at, status: 'missing', counted: false, detail: 'Codul tău de urmărire nu e în registrul închis. Anunță comisia electorală.' }
  }
  if (own.status === 'modified') {
    return { at, status: 'modified', counted: false, detail: `Votul din registru nu e cel trimis de pe telefon: ${own.reason}. Anunță comisia electorală.` }
  }
  if (own.supersededBy) {
    return {
      at,
      status: 'replaced',
      counted: false,
      seq: own.seq,
      replacedBy: own.supersededBy,
      detail: `Ai votat din nou (poziția #${own.supersededBy}): la numărare a contat acel vot, nu acesta.`,
    }
  }
  const bundle = await api.getAuditBundle(electionId)
  if (bundle.election.status !== 'tallied' || !bundle.result) {
    return { at, status: 'not-tallied', counted: false, seq: own.seq, detail: 'Rezultatul nu e publicat încă.' }
  }
  const report = await verifyElection(bundle, options)
  if (!report.ok) {
    const failedSteps = report.steps.filter((s) => s.status === 'fail').map((s) => s.title)
    return {
      at,
      status: 'verifier-failed',
      counted: false,
      seq: own.seq,
      failedSteps,
      detail: `Votul tău e în registru, dar verificarea scrutinului a găsit probleme: ${failedSteps.join(', ')}.`,
    }
  }
  return {
    at,
    status: 'counted',
    counted: true,
    seq: own.seq,
    detail: `Votul tău (poziția #${own.seq}) e în registrul închis, exact cum l-ai trimis, iar rezultatul publicat se reface din registru: verificatorul public trece.`,
  }
}
