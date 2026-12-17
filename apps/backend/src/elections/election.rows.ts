// Rândurile din PostgreSQL și transformarea lor în obiectele din contractul API.

import type {
  ActiveAuthenticationPolicy,
  BoardEntry,
  Candidate,
  CandidateKind,
  ElectionResult,
  ElectionStatus,
  PublicRegistration,
  TallyInfo,
} from '@evoting/api'
import type { AuditChainEntry, PartialDecryption } from '@evoting/crypto'

export interface ElectionRow {
  id: string
  title: string
  status: ElectionStatus
  opens_at: Date
  closes_at: Date
  public_key: string | null
  require_nfc: boolean
  active_auth: ActiveAuthenticationPolicy
  quorum_numerator: number
  quorum_denominator: number
  cancelled_at: Date | null
  cancel_reason: string | null
  allow_revote: boolean
  threshold: number | null
  registrar_pubkey: string | null
  protocol_version: number
  purged_at: Date | null
  published_at: Date | null
  aggregate: TallyInfo['aggregate']
  eligible: string
  registered: string
  ballots: string
  voters: string
}

export interface CandidateRow {
  id: string
  election_id: string
  name: string
  description: string
  position: number
  kind: CandidateKind
  contest: number
}

export interface BallotRow {
  seq: number
  credential_pubkey: string
  ciphertexts: BoardEntry['ciphertexts']
  proofs: BoardEntry['proofs']
  signature: string
  ballot_hash: string
  prev_hash: string
  hash: string
  received_at: string
}

export interface RegistrationRow {
  credential_pubkey: string
  method: 'ocr' | 'nfc'
  trust_level: 'optic' | 'criptografic'
  registered_at: Date
  registrar_signature: string | null
}

export interface PartialRow {
  trustee_id: string
  shares: string[]
  proofs: PartialDecryption['proofs']
}

/** O intrare din lanțul jurnalului de audit (coloanele scrise de trigger-ul din migrarea 013). */
export interface AuditRow {
  seq: string
  actor: string
  action: string
  payload_text: string
  created_text: string
  prev_hash: string
  entry_hash: string
}

export const AUDIT_CHAIN_SQL = 'SELECT seq, actor, action, payload_text, created_text, prev_hash, entry_hash FROM audit_log WHERE election_id = $1 ORDER BY seq'

/** Exact câmpurile care intră în hash-ul intrării, în pachetul de audit public. */
export const toAuditEntry = (r: AuditRow): AuditChainEntry => ({
  seq: Number(r.seq),
  actor: r.actor,
  action: r.action,
  payload: r.payload_text,
  createdAt: r.created_text,
  prevHash: r.prev_hash,
  hash: r.entry_hash,
})

export interface ResultRow {
  counts: ElectionResult['counts']
  total_ballots: number
  published_at: Date
}

/** Scrutinul cu statisticile lui, calculate în aceeași interogare. */
export const ELECTION_SELECT = `
  SELECT e.id, e.title, e.status, e.opens_at, e.closes_at, e.public_key, e.require_nfc, e.active_auth, e.aggregate,
    e.quorum_numerator, e.quorum_denominator, e.cancelled_at, e.cancel_reason, e.allow_revote, e.threshold, e.registrar_pubkey, e.protocol_version, e.purged_at,
    (SELECT published_at FROM results r WHERE r.election_id = e.id) AS published_at,
    -- după ștergerea datelor de identitate, numărul eligibililor de dinainte (participarea și cvorumul rămân)
    coalesce(e.purged_eligible, (SELECT count(*) FROM eligible_voters v WHERE v.election_id = e.id)) AS eligible,
    (SELECT count(*) FROM registrations r WHERE r.election_id = e.id) AS registered,
    (SELECT count(*) FROM ballots b WHERE b.election_id = e.id) AS ballots,
    (SELECT count(DISTINCT b.credential_pubkey) FROM ballots b WHERE b.election_id = e.id) AS voters
  FROM elections e`

export const toCandidate = (c: CandidateRow): Candidate => ({
  id: c.id,
  name: c.name,
  description: c.description,
  position: c.position,
  kind: c.kind,
  contest: c.contest,
})

export const toEntry = (r: BallotRow): BoardEntry => ({
  seq: r.seq,
  hash: r.hash,
  prevHash: r.prev_hash,
  ballotHash: r.ballot_hash,
  credentialPubkey: r.credential_pubkey,
  ciphertexts: r.ciphertexts,
  proofs: r.proofs,
  signature: r.signature,
  receivedAt: r.received_at,
})

export const toRegistration = (r: RegistrationRow): PublicRegistration => ({
  credentialPubkey: r.credential_pubkey,
  method: r.method,
  trustLevel: r.trust_level,
  registeredAt: r.registered_at.toISOString(),
  registrarSignature: r.registrar_signature,
})

export const toPartial = (p: PartialRow): PartialDecryption => ({ trusteeId: p.trustee_id, shares: p.shares, proofs: p.proofs })

export const toResult = (electionId: string, r: ResultRow): ElectionResult => ({
  electionId,
  counts: r.counts,
  totalBallots: r.total_ballots,
  publishedAt: r.published_at.toISOString(),
})

/** ID-ul scrutinului pornește de la titlu: fără diacritice, doar litere, cifre și cratime. */
export function slug(title: string) {
  return (
    title
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'scrutin'
  )
}
