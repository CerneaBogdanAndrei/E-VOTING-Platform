// Numărarea homomorfă: se adună criptotextele fiecărui candidat, trustees
// decriptează parțial doar sumele, iar totalul Tⱼ se află din TⱼG prin
// baby-step giant-step, fiind cel mult numărul de buletine.

import { addCiphertexts, decodeCiphertext, encodeCiphertext } from './elgamal.js'
import { G, mulPublic, pointFromHex, pointToHex, ZERO, type Point } from './group.js'
import type { Ciphertext, PartialDecryption } from './types.js'

/**
 * (Aⱼ, Bⱼ) = (Σₖ Aₖⱼ, Σₖ Bₖⱼ) pentru fiecare candidat j. `offset` e poziția primului buletin
 * pe board, când se adună doar o bucată (verificarea în paralel), ca mesajele de eroare să-l numească exact.
 */
export function computeAggregate(candidateCount: number, ballots: readonly { ciphertexts: readonly Ciphertext[] }[], offset = 0): Ciphertext[] {
  const columns = Array.from({ length: candidateCount }, () => [] as ReturnType<typeof decodeCiphertext>[])
  ballots.forEach((b, i) => {
    const k = offset + i
    if (!Array.isArray(b?.ciphertexts)) throw new Error(`Buletinul ${k + 1} nu are criptotexte`)
    if (b.ciphertexts.length !== candidateCount) throw new Error(`Buletinul ${k + 1} are ${b.ciphertexts.length} criptotexte`)
    b.ciphertexts.forEach((ct, j) => columns[j].push(decodeCiphertext(ct, `buletinul ${k + 1}, criptotextul ${j + 1}`)))
  })
  return columns.map((col) => encodeCiphertext(addCiphertexts(col)))
}

/** Suma unor agregate parțiale (ale unor bucăți din board): același rezultat ca agregatul întregului board. */
export function sumAggregates(candidateCount: number, parts: readonly (readonly Ciphertext[])[]): Ciphertext[] {
  return Array.from({ length: candidateCount }, (_, j) =>
    encodeCiphertext(addCiphertexts(parts.map((p, i) => decodeCiphertext(p[j], `agregatul parțial ${i + 1}, candidatul ${j + 1}`)))),
  )
}

/** Logaritm discret pentru valori mici: găsește t ∈ [0, max] cu tG = target, în O(√max). */
export function babyStepGiantStep(target: Point, max: number): number | null {
  if (max < 0) return null
  const m = Math.max(1, Math.ceil(Math.sqrt(max + 1)))
  const baby = new Map<string, number>()
  let p: Point = ZERO
  for (let j = 0; j < m; j++) {
    baby.set(pointToHex(p), j)
    p = p.add(G)
  }
  const giant = p.negate() // −mG
  let q = target
  for (let i = 0; i <= m; i++) {
    const j = baby.get(pointToHex(q))
    if (j !== undefined) {
      const t = i * m + j
      return t <= max ? t : null
    }
    q = q.add(giant)
  }
  return null
}

/**
 * TⱼG = Bⱼ − Σᵢ Dᵢⱼ, apoi Tⱼ prin baby-step giant-step. La trustees t-din-n, decriptările vin de la o parte
 * din trustees și se combină cu coeficienții Lagrange (`coefficients`, în ordinea lui `partials`): Σ λᵢDᵢⱼ.
 */
export function combinePartialDecryptions(
  aggregate: readonly Ciphertext[],
  partials: readonly PartialDecryption[],
  maxVotes: number,
  coefficients?: readonly bigint[],
): number[] {
  if (coefficients && coefficients.length !== partials.length) throw new Error('Câte un coeficient Lagrange pentru fiecare decriptare parțială')
  return aggregate.map((ct, j) => {
    const { b } = decodeCiphertext(ct, `agregatul ${j + 1}`)
    const sum = partials.reduce<Point>((acc, p, i) => {
      const d = pointFromHex(p.shares[j], `D${j + 1}`)
      return acc.add(coefficients ? mulPublic(d, coefficients[i]) : d)
    }, ZERO)
    const t = babyStepGiantStep(b.subtract(sum), maxVotes)
    if (t === null) throw new Error(`Totalul candidatului de pe poziția ${j + 1} nu e în intervalul [0, ${maxVotes}]`)
    return t
  })
}
