// Pașii alegătorului din aplicație, comuni pentru mobil, simulator și teste:
// autentificare cu credentialul, criptarea buletinului, trimiterea și verificarea.

import {
  authMessage,
  checkOwnEntry,
  encryptBallot,
  entryToBallot,
  signMessage,
  verifyBallotSignature,
  type BoardEntry,
  type ElectionParams,
  type EncryptedBallot,
} from '@evoting/crypto'
import { contestSizes } from './contests.js'
import type { ApiClient, BallotReceipt, Election } from './contract/index.js'

export interface VoterCredential {
  secretKey: string
  publicKey: string
}

export function electionParams(election: Election): ElectionParams {
  if (!election.publicKey) throw new Error('Cheia scrutinului nu e încă publicată')
  const sizes = contestSizes(election)
  return {
    electionId: election.id,
    publicKey: election.publicKey,
    candidateCount: election.candidates.length,
    ...(sizes.length > 1 ? { contests: sizes } : {}),
  }
}

/** Pasul 1 al votului: serverul trimite un nonce, aplicația îl semnează cu cheia de credential. */
export async function authenticate(api: ApiClient, electionId: string, credential: VoterCredential): Promise<string> {
  const challenge = await api.authChallenge(electionId, credential.publicKey)
  const signature = signMessage(credential.secretKey, authMessage(electionId, credential.publicKey, challenge.nonce))
  const session = await api.authVerify(challenge.challengeId, signature)
  return session.token
}

/**
 * Criptează opțiunea (poziția candidatului pe buletin) și generează dovezile și semnătura. Cu mai multe
 * scrutine pe buletin, câte o poziție pentru fiecare, în ordinea scrutinelor.
 */
export function prepareBallot(election: Election, credential: VoterCredential, position: number | readonly number[]): EncryptedBallot {
  return encryptBallot(electionParams(election), position, credential.secretKey, credential.publicKey)
}

export async function submitBallot(api: ApiClient, election: Election, credential: VoterCredential, prepared: EncryptedBallot): Promise<BallotReceipt> {
  const token = await authenticate(api, election.id, credential)
  return api.castBallot(election.id, prepared.ballot, token)
}

/**
 * Chitanța unui vot care e deja pe board, deși telefonul n-a primit răspunsul (rețeaua a căzut după ce
 * serverul a primit buletinul, iar o nouă încercare primește „a votat deja”). Intrarea se caută după
 * credential, apoi telefonul verifică local lanțul ei și semnătura: doar el are cheia secretă a
 * credentialului, deci buletinul semnat e al lui. null dacă acest credential n-a votat.
 */
export async function recoverReceipt(api: ApiClient, electionId: string, credentialPubkey: string): Promise<BallotReceipt | null> {
  let entry: BoardEntry
  try {
    entry = await api.findBallotByCredential(electionId, credentialPubkey)
  } catch (err) {
    if ((err as { status?: number }).status === 404) return null
    throw err
  }
  if (entry.credentialPubkey !== credentialPubkey.toLowerCase()) throw new Error('Serverul a întors buletinul altui credential')
  const check = checkOwnEntry(electionId, entry, { trackingCode: entry.hash })
  if (!check.ok) throw new Error(check.reason)
  if (!verifyBallotSignature(entryToBallot(electionId, entry))) throw new Error('Buletinul găsit nu e semnat cu cheia acestui telefon')
  return { seq: entry.seq, trackingCode: entry.hash, ballotHash: entry.ballotHash, receivedAt: entry.receivedAt }
}

/** `supersededBy`: la revot, poziția votului ulterior al aceluiași credential, care îl înlocuiește pe acesta la numărare. */
export type OwnBallotCheck = { status: 'ok'; seq: number; supersededBy?: number } | { status: 'missing' } | { status: 'modified'; reason: string }

/** Caută buletinul pe board după cod și verifică local că e exact cel trimis (și dacă a fost înlocuit de un vot ulterior). */
export async function verifyOwnBallot(
  api: ApiClient,
  electionId: string,
  receipt: Pick<BallotReceipt, 'trackingCode' | 'ballotHash'>,
): Promise<OwnBallotCheck> {
  let entry
  try {
    entry = await api.findBallot(electionId, receipt.trackingCode)
  } catch (err) {
    if ((err as { status?: number }).status === 404) return { status: 'missing' }
    throw err
  }
  const check = checkOwnEntry(electionId, entry, receipt)
  if (!check.ok) return { status: 'modified', reason: check.reason }
  // ultimul vot al credentialului; diferă doar dacă scrutinul permite revotul și s-a votat din nou
  const latest = await api.findBallotByCredential(electionId, entry.credentialPubkey).catch(() => entry)
  return latest.seq > entry.seq ? { status: 'ok', seq: entry.seq, supersededBy: latest.seq } : { status: 'ok', seq: entry.seq }
}
