// Trustees t-din-n: generarea distribuită a cheii (Pedersen, cu angajamente Feldman), ca oricare t din cei
// n trustees să poată decripta rezultatul, iar t − 1 să nu poată afla nimic.
//
// Runda 1 (ca la n-din-n): trustee-ul i alege xᵢ și publică Yᵢ = xᵢG cu dovadă Schnorr; Y = ΣYᵢ.
// Runda 2: i alege un polinom fᵢ(z) = xᵢ + aᵢ₁z + … + aᵢ,ₜ₋₁zᵗ⁻¹ și publică angajamentele Cᵢₖ = aᵢₖG
//          (Cᵢ₀ = Yᵢ). Pentru fiecare trustee j (indicele j = 1…n) calculează partea sᵢⱼ = fᵢ(j) și o publică
//          criptată: sᵢⱼ + mască, unde masca vine din cheia comună Diffie-Hellman xᵢYⱼ = xⱼYᵢ, pe care
//          o știu doar i și j. Tot ce se publică e deci public fără să dezvăluie vreo parte.
// Runda 3: j își deschide părțile și verifică fiecare sᵢⱼG = Σₖ Cᵢₖjᵏ. Dacă toate trec, confirmă; dacă
//          una pică, depune o contestație: publică cheia comună cu dovada Chaum-Pedersen că e corectă,
//          ca oricine să poată deschide partea și să vadă că dealer-ul a greșit.
// Rezultatul: j are x'ⱼ = Σᵢ sᵢⱼ = F(j), unde F = Σfᵢ și F(0) = Σxᵢ = x. Cheia lui de verificare
// Y'ⱼ = x'ⱼG = Σᵢ Σₖ Cᵢₖjᵏ se calculează public. La numărare, j publică x'ⱼA cu dovadă față de Y'ⱼ,
// iar oricare t asemenea decriptări se combină cu coeficienții Lagrange în 0: Σ λⱼx'ⱼA = xA.

import { G, modQ, mulPublic, mulSecret, pointFromHex, pointToHex, Q, randomNonZeroScalar, scalarFromHex, scalarToHex, ZERO, type Point } from './group.js'
import { hashToScalar } from './hash.js'
import { proveEqualLogs, verifyEqualLogs } from './proofs.js'
import type { ChaumPedersenProof, Hex } from './types.js'

export const DKG_DOMAIN = {
  share: 'evoting/v1/dkg-share',
  complaint: 'evoting/v1/dkg-complaint',
} as const

/** Un trustee așa cum îl vede protocolul: ID-ul, indicele (1…n, ordinea de pe scrutin) și Yᵢ. */
export interface DkgParticipant {
  trusteeId: string
  index: number
  publicKeyShare: Hex
}

/** Ce publică un trustee în runda 2: angajamentele polinomului și câte o parte criptată pentru fiecare trustee. */
export interface DkgDealing {
  trusteeId: string
  /** Cᵢ₀ … Cᵢ,ₜ₋₁; Cᵢ₀ = Yᵢ. */
  commitments: Hex[]
  /** sᵢⱼ + mască(xᵢYⱼ), pentru fiecare trustee j (inclusiv el însuși). */
  shares: { to: string; value: Hex }[]
}

/** Contestația lui j împotriva lui i: cheia comună K = xⱼYᵢ și dovada că log_G(Yⱼ) = log_Yᵢ(K). */
export interface DkgComplaint {
  against: string
  sharedKey: Hex
  proof: ChaumPedersenProof
}

const shareMask = (electionId: string, from: string, to: string, sharedKey: Point) =>
  hashToScalar(DKG_DOMAIN.share, [electionId, from, to, pointToHex(sharedKey)])

/** f(z) = Σ aₖzᵏ mod q, prin schema lui Horner. */
function evaluate(coefficients: readonly bigint[], z: number): bigint {
  let acc = 0n
  for (let k = coefficients.length - 1; k >= 0; k--) acc = modQ(acc * BigInt(z) + coefficients[k])
  return acc
}

/** Σₖ Cₖ·zᵏ: angajamentul valorii f(z), calculat doar din date publice. */
function commitmentAt(commitments: readonly Point[], z: number): Point {
  let acc = ZERO
  let power = 1n
  for (const c of commitments) {
    acc = acc.add(mulPublic(c, power))
    power = modQ(power * BigInt(z))
  }
  return acc
}

function checkIndices(participants: readonly DkgParticipant[]) {
  const sorted = [...participants].map((p) => p.index).sort((a, b) => a - b)
  if (!sorted.every((x, k) => x === k + 1)) throw new Error('Indicii trustees trebuie să fie 1, 2, …, n')
}

/** Pragul acceptat: 1 ≤ t ≤ n. */
export function checkThreshold(threshold: number, n: number) {
  if (!Number.isInteger(threshold) || threshold < 1 || threshold > n) throw new Error(`Pragul trebuie să fie între 1 și ${n}`)
}

/**
 * Runda 2, la trustee-ul `me`: polinomul cu termenul liber xᵢ (cheia lui din runda 1), angajamentele
 * și părțile criptate pentru toți trustees.
 */
export function dealShares(
  electionId: string,
  me: { trusteeId: string; secretKey: Hex },
  threshold: number,
  participants: readonly DkgParticipant[],
): DkgDealing {
  checkIndices(participants)
  checkThreshold(threshold, participants.length)
  const x = scalarFromHex(me.secretKey, 'cheia secretă')
  const self = participants.find((p) => p.trusteeId === me.trusteeId)
  if (!self) throw new Error('Trustee-ul nu face parte din acest scrutin')
  if (!mulSecret(G, x).equals(pointFromHex(self.publicKeyShare, 'Yᵢ'))) throw new Error('Cheia secretă nu corespunde cheii publice a trustee-ului')
  const coefficients = [x, ...Array.from({ length: threshold - 1 }, () => randomNonZeroScalar())]
  return {
    trusteeId: me.trusteeId,
    commitments: coefficients.map((a) => pointToHex(mulSecret(G, a))),
    shares: participants.map((p) => {
      const sharedKey = mulSecret(pointFromHex(p.publicKeyShare, `Y ${p.trusteeId}`), x)
      const value = modQ(evaluate(coefficients, p.index) + shareMask(electionId, me.trusteeId, p.trusteeId, sharedKey))
      return { to: p.trusteeId, value: scalarToHex(value) }
    }),
  }
}

/** Ce poate verifica oricine la o împărțire publicată: forma, Cᵢ₀ = Yᵢ și câte o parte pentru fiecare trustee. */
export function checkDealing(dealing: DkgDealing, threshold: number, dealer: DkgParticipant, participants: readonly DkgParticipant[]): string | null {
  try {
    if (!dealing || dealing.trusteeId !== dealer.trusteeId) return 'Împărțirea aparține altui trustee'
    if (!Array.isArray(dealing.commitments) || dealing.commitments.length !== threshold) return `Se așteaptă ${threshold} angajamente (pragul)`
    const points = dealing.commitments.map((c, k) => pointFromHex(c, `C${k}`))
    if (!points[0].equals(pointFromHex(dealer.publicKeyShare, 'Yᵢ'))) return 'Primul angajament trebuie să fie chiar cheia publică Yᵢ a trustee-ului'
    if (!Array.isArray(dealing.shares) || dealing.shares.length !== participants.length)
      return `Se așteaptă câte o parte pentru fiecare din cei ${participants.length} trustees`
    const to = new Set(dealing.shares.map((s) => s?.to))
    if (to.size !== participants.length || !participants.every((p) => to.has(p.trusteeId))) return 'Părțile nu corespund exact trustees scrutinului'
    for (const s of dealing.shares) scalarFromHex(s.value, `partea pentru ${s.to}`)
    return null
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

export type OpenedShare = { ok: true; value: bigint } | { ok: false; reason: string }

function openWithKey(electionId: string, dealing: DkgDealing, recipient: DkgParticipant, sharedKey: Point): OpenedShare {
  const enc = dealing.shares.find((s) => s.to === recipient.trusteeId)
  if (!enc) return { ok: false, reason: 'Lipsește partea pentru acest trustee' }
  const value = modQ(scalarFromHex(enc.value, 'partea criptată') - shareMask(electionId, dealing.trusteeId, recipient.trusteeId, sharedKey))
  const commitments = dealing.commitments.map((c, k) => pointFromHex(c, `C${k}`))
  if (!mulSecret(G, value).equals(commitmentAt(commitments, recipient.index))) {
    return { ok: false, reason: `Partea primită de la ${dealing.trusteeId} nu corespunde angajamentelor lui` }
  }
  return { ok: true, value }
}

/** Runda 3, la trustee-ul `me`: deschide partea primită de la un dealer și o verifică față de angajamente. */
export function openShare(
  electionId: string,
  me: { trusteeId: string; secretKey: Hex },
  recipient: DkgParticipant,
  dealer: DkgParticipant,
  dealing: DkgDealing,
): OpenedShare {
  try {
    const x = scalarFromHex(me.secretKey, 'cheia secretă')
    return openWithKey(electionId, dealing, recipient, mulSecret(pointFromHex(dealer.publicKeyShare, 'Yᵢ'), x))
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) }
  }
}

const complaintContext = (electionId: string, from: string, against: string) => [electionId, from, against]

/** Contestația: cheia comună dezvăluită, cu dovada că e xⱼYᵢ (deci nu poate fi inventată). */
export function makeComplaint(electionId: string, me: { trusteeId: string; secretKey: Hex }, dealer: DkgParticipant): DkgComplaint {
  const x = scalarFromHex(me.secretKey, 'cheia secretă')
  const yi = pointFromHex(dealer.publicKeyShare, 'Yᵢ')
  const sharedKey = mulSecret(yi, x)
  return {
    against: dealer.trusteeId,
    sharedKey: pointToHex(sharedKey),
    proof: proveEqualLogs(DKG_DOMAIN.complaint, complaintContext(electionId, me.trusteeId, dealer.trusteeId), yi, mulSecret(G, x), sharedKey, x),
  }
}

/**
 * Verificarea publică a unei contestații. `justified`: cheia dezvăluită e corectă și partea chiar nu
 * corespunde angajamentelor, deci dealer-ul a greșit. Altfel contestația e nefondată (sau falsă).
 */
export function checkComplaint(
  electionId: string,
  complainer: DkgParticipant,
  dealer: DkgParticipant,
  dealing: DkgDealing,
  complaint: DkgComplaint,
): { justified: boolean; reason: string } {
  try {
    if (complaint.against !== dealer.trusteeId) return { justified: false, reason: 'Contestația privește alt trustee' }
    const yi = pointFromHex(dealer.publicKeyShare, 'Yᵢ')
    const yj = pointFromHex(complainer.publicKeyShare, 'Yⱼ')
    const sharedKey = pointFromHex(complaint.sharedKey, 'cheia comună')
    if (!verifyEqualLogs(DKG_DOMAIN.complaint, complaintContext(electionId, complainer.trusteeId, dealer.trusteeId), yi, yj, sharedKey, complaint.proof)) {
      return { justified: false, reason: 'Dovada cheii comune nu e validă: contestația nu poate fi verificată' }
    }
    const opened = openWithKey(electionId, dealing, complainer, sharedKey)
    return opened.ok ? { justified: false, reason: 'Partea corespunde angajamentelor: contestația e nefondată' } : { justified: true, reason: opened.reason }
  } catch (err) {
    return { justified: false, reason: err instanceof Error ? err.message : String(err) }
  }
}

/** Y'ⱼ = Σᵢ Σₖ Cᵢₖjᵏ: cheia de verificare a trustee-ului cu indicele j, din angajamentele tuturor. */
export function verificationKey(dealings: readonly DkgDealing[], index: number): Hex {
  return pointToHex(
    dealings.reduce<Point>(
      (acc, d) =>
        acc.add(
          commitmentAt(
            d.commitments.map((c, k) => pointFromHex(c, `C${k}`)),
            index,
          ),
        ),
      ZERO,
    ),
  )
}

/** x'ⱼ = Σᵢ sᵢⱼ: partea de cheie a trustee-ului `me` pentru decriptarea t-din-n, verificată față de Y'ⱼ. */
export function thresholdKey(
  electionId: string,
  me: { trusteeId: string; secretKey: Hex },
  participants: readonly DkgParticipant[],
  dealings: readonly DkgDealing[],
): { secretKey: Hex; verificationKey: Hex } {
  const self = participants.find((p) => p.trusteeId === me.trusteeId)
  if (!self) throw new Error('Trustee-ul nu face parte din acest scrutin')
  let sum = 0n
  for (const dealer of participants) {
    const dealing = dealings.find((d) => d.trusteeId === dealer.trusteeId)
    if (!dealing) throw new Error(`Lipsește împărțirea lui ${dealer.trusteeId}`)
    const opened = openShare(electionId, me, self, dealer, dealing)
    if (!opened.ok) throw new Error(opened.reason)
    sum = modQ(sum + opened.value)
  }
  const vk = verificationKey(dealings, self.index)
  if (pointToHex(mulSecret(G, sum)) !== vk) throw new Error('Partea de cheie obținută nu corespunde cheii de verificare publice')
  return { secretKey: scalarToHex(sum), verificationKey: vk }
}

function inverse(a: bigint): bigint {
  // q e prim: a⁻¹ = a^(q−2) mod q
  let result = 1n
  let base = modQ(a)
  let e = Q - 2n
  while (e > 0n) {
    if (e & 1n) result = modQ(result * base)
    base = modQ(base * base)
    e >>= 1n
  }
  return result
}

/** Coeficienții Lagrange în 0 pentru indicii dați: λⱼ = Πₘ≠ⱼ m / (m − j) mod q. */
export function lagrangeCoefficients(indices: readonly number[]): bigint[] {
  if (new Set(indices).size !== indices.length || !indices.every((i) => Number.isInteger(i) && i >= 1))
    throw new Error('Indicii trebuie să fie distincți și ≥ 1')
  return indices.map((j) => {
    let num = 1n
    let den = 1n
    for (const m of indices) {
      if (m === j) continue
      num = modQ(num * BigInt(m))
      den = modQ(den * BigInt(m - j))
    }
    return modQ(num * inverse(den))
  })
}
