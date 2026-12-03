// Buletinul de vot: câte un criptotext 0/1 per candidat, dovezile că fiecare
// e 0 sau 1 și că suma e 1, plus semnătura credentialului peste tot ansamblul.
// Cu mai multe scrutine pe același buletin (Consiliu și Senat, de exemplu), opțiunile
// stau una după alta, scrutin după scrutin, iar suma e 1 în fiecare scrutin, separat.

import { authMessage, signMessage, verifySignature } from './credential.js'
import { addCiphertexts, decodeCiphertext, encodeCiphertext, encryptPoints, preparePublicKey, type CiphertextPoints } from './elgamal.js'
import { G, modQ, randomNonZeroScalar, scalarFromHex, scalarToHex } from './group.js'
import { hashObject } from './hash.js'
import { DOMAIN, proveEqualLogs, proveZeroOne, verifyEqualLogs, verifyZeroOne } from './proofs.js'
import type { Ballot, BallotProofs, Ciphertext, ElectionParams } from './types.js'

export { authMessage }

/**
 * Câte opțiuni are fiecare scrutin de pe buletin; un singur scrutin dacă `contests` lipsește.
 * Aruncă dacă împărțirea nu acoperă exact toate opțiunile.
 */
export function contestLayout(params: Pick<ElectionParams, 'candidateCount' | 'contests'>): number[] {
  const sizes = params.contests && params.contests.length > 0 ? params.contests : [params.candidateCount]
  if (!sizes.every((k) => Number.isInteger(k) && k >= 1) || sizes.reduce((a, b) => a + b, 0) !== params.candidateCount) {
    throw new Error(`Împărțirea pe scrutine (${sizes.join(' + ')}) nu acoperă cele ${params.candidateCount} opțiuni`)
  }
  return sizes
}

/** Pozițiile [început, sfârșit) ale fiecărui scrutin pe buletin. */
export function contestRanges(params: Pick<ElectionParams, 'candidateCount' | 'contests'>): [number, number][] {
  let start = 0
  return contestLayout(params).map((k) => {
    const range: [number, number] = [start, start + k]
    start += k
    return range
  })
}

/**
 * Contextul Fiat-Shamir al unui buletin: scrutinul, cheia lui și credentialul alegătorului. Cu mai multe
 * scrutine pe buletin intră și împărțirea lor, ca o dovadă să nu se poată muta între împărțiri diferite;
 * cu unul singur, contextul rămâne exact cel de până acum (buletinele vechi trec verificarea).
 */
function ballotContext(params: ElectionParams, credentialPubkey: string) {
  const sizes = contestLayout(params)
  const base = [params.electionId, params.publicKey, String(params.candidateCount), credentialPubkey]
  return sizes.length > 1 ? [...base, `contests:${sizes.join(',')}`] : base
}

/** Ce semnează credentialul: totul în afară de semnătura însăși. */
export function ballotDigest(ballot: Omit<Ballot, 'signature'>): string {
  return hashObject({
    electionId: ballot.electionId,
    credentialPubkey: ballot.credentialPubkey,
    ciphertexts: ballot.ciphertexts,
    proofs: ballot.proofs,
  })
}

export const ballotSignatureMessage = (digest: string) => `evoting/v1/ballot|${digest}`

/** Hash-ul buletinului semnat, care intră în intrarea de pe board. */
export const ballotHash = (ballot: Ballot) =>
  hashObject({
    electionId: ballot.electionId,
    credentialPubkey: ballot.credentialPubkey,
    ciphertexts: ballot.ciphertexts,
    proofs: ballot.proofs,
    signature: ballot.signature,
  })

/** Secretele unui buletin, păstrate doar pentru provocarea Benaloh. */
export interface BallotSecrets {
  /** Poziția aleasă (la mai multe scrutine, cea din primul). */
  choice: number
  /** La mai multe scrutine pe buletin: poziția aleasă în fiecare, în ordinea scrutinelor. */
  choices?: number[]
  randomness: string[]
}

export interface EncryptedBallot {
  ballot: Ballot
  secrets: BallotSecrets
}

/** Contextul dovezii de sumă a scrutinului k (doar când sunt mai multe scrutine pe buletin). */
const sumContext = (context: readonly string[], k: number) => [...context, `contest:${k}`]

/**
 * Criptează alegerea: o poziție (un singur scrutin) sau câte o poziție în fiecare scrutin de pe buletin,
 * în ordinea lor (pozițiile sunt cele de pe buletin, nu din interiorul scrutinului).
 */
export function encryptBallot(
  params: ElectionParams,
  choice: number | readonly number[],
  credentialSecretKey: string,
  credentialPubkey: string,
): EncryptedBallot {
  const n = params.candidateCount
  const ranges = contestRanges(params)
  const picks = typeof choice === 'number' ? [choice] : [...choice]
  if (picks.length !== ranges.length) throw new Error(`Se așteaptă câte o opțiune pentru fiecare din cele ${ranges.length} scrutine de pe buletin`)
  picks.forEach((p, k) => {
    if (!Number.isInteger(p) || p < ranges[k][0] || p >= ranges[k][1]) {
      throw new Error(ranges.length > 1 ? `Opțiunea din scrutinul ${k + 1} nu e în lista lui` : 'Opțiune în afara listei de candidați')
    }
  })
  const y = preparePublicKey(params.publicKey)
  const context = ballotContext(params, credentialPubkey)

  const randomness: bigint[] = []
  const points: CiphertextPoints[] = []
  const choices = []
  for (let j = 0; j < n; j++) {
    const m = picks.includes(j) ? 1 : 0
    const r = randomNonZeroScalar()
    const ct = encryptPoints(y, m, r)
    randomness.push(r)
    points.push(ct)
    choices.push(proveZeroOne([...context, String(j)], y, ct.a, ct.b, m, r))
  }

  // dovada sumei: pe tot buletinul (un scrutin) sau pe fiecare scrutin în parte
  const sumProof = ([from, to]: [number, number], ctx: readonly string[]) => {
    const sum = addCiphertexts(points.slice(from, to))
    const rSum = modQ(randomness.slice(from, to).reduce((acc, r) => acc + r, 0n))
    return proveEqualLogs(DOMAIN.sum, ctx, y, sum.a, sum.b.subtract(G), rSum)
  }
  const proofs: BallotProofs =
    ranges.length === 1 ? { choices, sum: sumProof(ranges[0], context) } : { choices, sums: ranges.map((range, k) => sumProof(range, sumContext(context, k))) }

  const unsigned = { electionId: params.electionId, credentialPubkey, ciphertexts: points.map(encodeCiphertext), proofs }
  const signature = signMessage(credentialSecretKey, ballotSignatureMessage(ballotDigest(unsigned)))
  const secrets: BallotSecrets = { choice: picks[0], randomness: randomness.map(scalarToHex) }
  if (ranges.length > 1) secrets.choices = picks
  return { ballot: { ...unsigned, signature }, secrets }
}

export type BallotCheck = { ok: true } | { ok: false; reason: string; candidate?: number }

function checkShape(params: ElectionParams, ballot: Ballot): BallotCheck {
  if (!ballot || typeof ballot !== 'object') return { ok: false, reason: 'Buletinul lipsește' }
  if (ballot.electionId !== params.electionId) return { ok: false, reason: 'Buletinul aparține altui scrutin' }
  const n = params.candidateCount
  if (!Array.isArray(ballot.ciphertexts) || ballot.ciphertexts.length !== n) {
    return { ok: false, reason: `Se așteaptă ${n} criptotexte` }
  }
  const proofs = ballot.proofs
  if (!proofs || !Array.isArray(proofs.choices) || proofs.choices.length !== n) return { ok: false, reason: 'Dovezile sunt incomplete' }
  let contests: number
  try {
    contests = contestLayout(params).length
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) }
  }
  // exact una dintre forme: `sum` pentru un scrutin, `sums` (câte una per scrutin) pentru mai multe
  const ok = contests === 1 ? !!proofs.sum && proofs.sums === undefined : !proofs.sum && Array.isArray(proofs.sums) && proofs.sums.length === contests
  if (!ok)
    return { ok: false, reason: contests === 1 ? 'Dovezile sunt incomplete' : `Se așteaptă câte o dovadă a sumei pentru fiecare din cele ${contests} scrutine` }
  return { ok: true }
}

export function verifyBallotSignature(ballot: Ballot): boolean {
  return verifySignature(ballot.credentialPubkey, ballotSignatureMessage(ballotDigest(ballot)), ballot.signature)
}

/** Dovezile ZK: fiecare criptotext e 0 sau 1, iar suma e 1. */
export function verifyBallotProofs(params: ElectionParams, ballot: Ballot): BallotCheck {
  try {
    const shape = checkShape(params, ballot)
    if (!shape.ok) return shape
    const n = params.candidateCount
    const y = preparePublicKey(params.publicKey)
    const context = ballotContext(params, ballot.credentialPubkey)
    const points = ballot.ciphertexts.map((ct, j) => decodeCiphertext(ct, `criptotextul ${j + 1}`))
    for (let j = 0; j < n; j++) {
      if (!verifyZeroOne([...context, String(j)], y, points[j].a, points[j].b, ballot.proofs.choices[j])) {
        return { ok: false, reason: `Dovada „0 sau 1” pică la candidatul de pe poziția ${j + 1}`, candidate: j }
      }
    }
    const ranges = contestRanges(params)
    if (ranges.length === 1) {
      const sum = addCiphertexts(points)
      if (!verifyEqualLogs(DOMAIN.sum, context, y, sum.a, sum.b.subtract(G), ballot.proofs.sum!)) {
        return { ok: false, reason: 'Dovada că suma voturilor e 1 pică' }
      }
    } else {
      for (const [k, [from, to]] of ranges.entries()) {
        const sum = addCiphertexts(points.slice(from, to))
        if (!verifyEqualLogs(DOMAIN.sum, sumContext(context, k), y, sum.a, sum.b.subtract(G), ballot.proofs.sums![k])) {
          return { ok: false, reason: `Dovada că suma voturilor e 1 pică în scrutinul ${k + 1} de pe buletin` }
        }
      }
    }
    return { ok: true }
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) }
  }
}

/** Verifică forma, semnătura și dovezile unui buletin. Nu verifică eligibilitatea credentialului. */
export function verifyBallot(params: ElectionParams, ballot: Ballot): BallotCheck {
  const shape = checkShape(params, ballot)
  if (!shape.ok) return shape
  if (!verifyBallotSignature(ballot)) return { ok: false, reason: 'Semnătura credentialului nu e validă' }
  return verifyBallotProofs(params, ballot)
}

/**
 * Rezultatul auditului. `malformed` înseamnă că datele nu au forma exportată de aplicație
 * (fișier greșit, text tăiat): nu e o dovadă că aplicația a trișat, doar că nu se poate verifica.
 */
export type AuditCheck = { ok: true; choice: number; choices: number[] } | { ok: false; reason: string; malformed?: boolean }

const malformed = (reason: string): AuditCheck => ({ ok: false, reason: `Datele de audit sunt incomplete: ${reason}`, malformed: true })

/**
 * Provocarea Benaloh: cu r-urile dezvăluite, oricine recriptează opțiunea
 * declarată și compară cu buletinul. Un buletin auditat nu se mai trimite.
 */
export function auditBallot(params: ElectionParams, ciphertexts: readonly Ciphertext[], secrets: BallotSecrets): AuditCheck {
  const n = params.candidateCount
  if (!Array.isArray(ciphertexts)) return malformed('lipsesc criptotextele')
  if (!secrets || typeof secrets !== 'object' || !Array.isArray(secrets.randomness)) return malformed('lipsesc numerele aleatoare r')
  let ranges: [number, number][]
  try {
    ranges = contestRanges(params)
  } catch (err) {
    return malformed(err instanceof Error ? err.message : String(err))
  }
  const picks = ranges.length > 1 ? secrets.choices : [secrets.choice]
  if (!Array.isArray(picks) || picks.length !== ranges.length)
    return malformed(`se așteaptă câte o opțiune declarată pentru fiecare din cele ${ranges.length} scrutine`)
  if (!picks.every((p, k) => Number.isInteger(p) && p >= ranges[k][0] && p < ranges[k][1])) return malformed('opțiunea declarată nu e o poziție din listă')
  if (ciphertexts.length !== n || secrets.randomness.length !== n) return malformed(`se așteaptă câte ${n} criptotexte și ${n} valori r (câte una per opțiune)`)
  const rs: bigint[] = []
  for (let j = 0; j < n; j++) {
    const ct = ciphertexts[j]
    if (!ct || typeof ct !== 'object' || typeof ct.a !== 'string' || typeof ct.b !== 'string') return malformed(`criptotextul ${j + 1} nu are forma (A, B)`)
    try {
      rs.push(scalarFromHex(secrets.randomness[j], `r${j + 1}`))
    } catch (err) {
      return malformed(err instanceof Error ? err.message : String(err))
    }
  }
  try {
    const y = preparePublicKey(params.publicKey)
    for (let j = 0; j < n; j++) {
      const expected = encodeCiphertext(encryptPoints(y, picks.includes(j) ? 1 : 0, rs[j]))
      if (expected.a !== ciphertexts[j].a || expected.b !== ciphertexts[j].b) {
        return { ok: false, reason: `Criptotextul ${j + 1} nu corespunde opțiunii declarate` }
      }
    }
    return { ok: true, choice: picks[0], choices: picks }
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) }
  }
}
