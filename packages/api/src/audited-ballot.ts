// Buletinele auditate (provocarea Benaloh, ca în Helios): când alegătorul alege să-și auditeze buletinul, aplicația
// îl publică, cu numerele aleatoare r, sub un cod scurt; pe alt dispozitiv (de obicei un calculator), pagina „Audit
// buletin” a site-ului ia buletinul după cod și reface criptarea, independent de telefon. Buletinul auditat nu se
// mai trimite la vot, deci dezvăluirea lui nu strică secretul votului; nu e legat de credential sau de identitate.

import type { BallotSecrets, Ciphertext } from '@evoting/crypto'
import { isHex } from '@evoting/crypto'
import { ApiError } from './contract/errors.js'

/** Litere și cifre fără cele care se confundă (0/O, 1/I/L, U/V): 30 de simboluri, 8 poziții ≈ 6,6·10¹¹ coduri. */
export const AUDIT_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ'
export const AUDIT_CODE_LENGTH = 8

export interface AuditedBallotInput {
  ciphertexts: Ciphertext[]
  secrets: BallotSecrets
}

export interface AuditedBallot extends AuditedBallotInput {
  code: string
  electionId: string
  createdAt: string
}

/** Un cod nou, din numere aleatoare criptografice. */
export function newAuditCode(): string {
  const out: string[] = []
  while (out.length < AUDIT_CODE_LENGTH) {
    for (const b of globalThis.crypto.getRandomValues(new Uint8Array(16))) {
      // fără deplasare statistică: se păstrează doar octeții sub cel mai mare multiplu al alfabetului
      if (b < 256 - (256 % AUDIT_CODE_ALPHABET.length) && out.length < AUDIT_CODE_LENGTH) out.push(AUDIT_CODE_ALPHABET[b % AUDIT_CODE_ALPHABET.length])
    }
  }
  return out.join('')
}

/** Codul tastat de om: fără spații și cratime, cu litere mari; null dacă nu poate fi un cod. */
export function normalizeAuditCode(input: string): string | null {
  const code = input.toUpperCase().replace(/[\s-]/g, '')
  if (code.length !== AUDIT_CODE_LENGTH) return null
  return [...code].every((ch) => AUDIT_CODE_ALPHABET.includes(ch)) ? code : null
}

/** „ABCD-EFGH”, mai ușor de citit și de tastat. */
export const formatAuditCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`

/**
 * Forma unui buletin auditat primit de server: câte un criptotext (A, B) și câte un r pentru fiecare opțiune,
 * opțiunile declarate ca numere. Corectitudinea criptării NU se cere: dacă aplicația a mințit, buletinul trebuie
 * păstrat tocmai ca să se vadă pe celălalt dispozitiv.
 */
export function parseAuditedBallot(body: unknown, candidateCount: number, contestCount: number): AuditedBallotInput {
  const o = body as Partial<AuditedBallotInput> | null
  const bad = (m: string) => new ApiError(400, `Buletin auditat invalid: ${m}`)
  if (!o || typeof o !== 'object') throw bad('lipsește')
  const cts = o.ciphertexts
  if (!Array.isArray(cts) || cts.length !== candidateCount) throw bad(`se așteaptă ${candidateCount} criptotexte`)
  const ciphertexts = cts.map((c, j) => {
    if (!c || !isHex(c.a, 32) || !isHex(c.b, 32)) throw bad(`criptotextul ${j + 1} nu are forma (A, B)`)
    return { a: c.a, b: c.b }
  })
  const s = o.secrets
  if (!s || typeof s !== 'object' || !Array.isArray(s.randomness) || s.randomness.length !== candidateCount) throw bad(`se așteaptă ${candidateCount} valori r`)
  if (!s.randomness.every((r) => isHex(r, 32))) throw bad('valorile r sunt scalari de 32 de octeți, în hex')
  if (!Number.isInteger(s.choice)) throw bad('lipsește opțiunea declarată')
  const choices = s.choices
  if (contestCount > 1 && (!Array.isArray(choices) || choices.length !== contestCount || !choices.every(Number.isInteger))) {
    throw bad(`se așteaptă câte o opțiune declarată pentru fiecare din cele ${contestCount} scrutine`)
  }
  return { ciphertexts, secrets: { choice: s.choice, ...(contestCount > 1 ? { choices: [...choices!] } : {}), randomness: [...s.randomness] } }
}
