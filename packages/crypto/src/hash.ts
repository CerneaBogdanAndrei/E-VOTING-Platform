// SHA-256, HMAC-SHA256 și Fiat-Shamir. Totul sincron, prin @noble/hashes,
// ca să ruleze identic în Node, browser și Hermes (React Native).

import { hmac } from '@noble/hashes/hmac.js'
import { sha256, sha512 } from '@noble/hashes/sha2.js'
import { bytesToHex, canonicalJson, hexToBytes, utf8ToBytes } from './encoding.js'
import { scalarFromWideBytes } from './group.js'

export function sha256Hex(data: string | Uint8Array): string {
  return bytesToHex(sha256(typeof data === 'string' ? utf8ToBytes(data) : data))
}

/** Hash-ul JSON-ului canonic al unui obiect. */
export const hashObject = (value: unknown): string => sha256Hex(canonicalJson(value))

export function hmacSha256Hex(key: Uint8Array, message: string): string {
  return bytesToHex(hmac(sha256, key, utf8ToBytes(message)))
}

/**
 * Părțile unui mesaj, fiecare precedată de lungimea ei în octeți (4 octeți, big-endian), în UTF-8. Așa,
 * împărțirea în părți nu e ambiguă („ab|c” și „a|bc” dau octeți diferiți) și se reface ușor în orice limbaj.
 * Codificarea hash-urilor din versiunea 2 a protocolului (docs/SPECIFICATIE.md).
 */
export function lengthPrefixed(parts: readonly string[]): Uint8Array {
  const encoded = parts.map((p) => utf8ToBytes(p))
  const out = new Uint8Array(encoded.reduce((n, b) => n + 4 + b.length, 0))
  const view = new DataView(out.buffer)
  let at = 0
  for (const b of encoded) {
    view.setUint32(at, b.length, false)
    out.set(b, at + 4)
    at += 4 + b.length
  }
  return out
}

/** SHA-256 (hex) peste părțile codificate cu `lengthPrefixed`. */
export const hashParts = (parts: readonly string[]): string => sha256Hex(lengthPrefixed(parts))

/**
 * Amprenta CNP-ului păstrată de server la scrutinele vechi (protocolul 1): HMAC-SHA256(k, CNP). Fără cheia k,
 * cele câteva milioane de CNP-uri posibile nu se pot încerca pe rând. Aceeași persoană are însă aceeași
 * amprentă la toate scrutinele; de la protocolul 2 se folosește `cnpPseudonym`.
 */
export function cnpHmac(keyHex: string, cnp: string): string {
  return hmacSha256Hex(hexToBytes(keyHex), cnp)
}

export const CNP_PSEUDONYM_DOMAIN = 'evoting/v2/cnp-pseudonym'

/**
 * Pseudonimul CNP-ului la un scrutin (protocolul 2): HMAC-SHA256(k, „evoting/v2/cnp-pseudonym” ‖ ID scrutin ‖ CNP),
 * cu părțile codificate cu `lengthPrefixed`. Două scrutine dau pseudonime fără nicio legătură între ele pentru
 * aceeași persoană, deci cine vede baza nu poate urmări pe cineva de la un scrutin la altul.
 */
export function cnpPseudonym(keyHex: string, electionId: string, cnp: string): string {
  return bytesToHex(hmac(sha256, hexToBytes(keyHex), lengthPrefixed([CNP_PSEUDONYM_DOMAIN, electionId, cnp])))
}

/** Amprenta CNP-ului după versiunea protocolului scrutinului. */
export const cnpFingerprint = (keyHex: string, election: { id: string; protocolVersion: number }, cnp: string) =>
  election.protocolVersion >= 2 ? cnpPseudonym(keyHex, election.id, cnp) : cnpHmac(keyHex, cnp)

/**
 * Provocarea Fiat-Shamir: un scalar derivat din eticheta dovezii și din toate
 * elementele publice. Fiecare parte e prefixată cu lungimea, ca împărțirea în
 * părți să nu fie ambiguă.
 */
export function hashToScalar(domain: string, parts: readonly string[]): bigint {
  const encoded = [domain, ...parts].map((p) => `${p.length}:${p}`).join('|')
  return scalarFromWideBytes(sha512(utf8ToBytes(encoded)))
}
