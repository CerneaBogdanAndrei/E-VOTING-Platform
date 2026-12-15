// Protecția împotriva cipurilor clonate (ICAO 9303, partea 11). Passive Authentication (passive-auth.ts)
// arată că datele sunt cele scrise de stat, dar nu și că vin de pe cipul original: DG1 și SOD se pot copia
// pe alt cip. Cipul original are însă o cheie privată care nu se poate citi, și o poate folosi în două feluri:
//
//   Active Authentication (DG15): cipul semnează o provocare de 8 octeți cu cheia lui; semnătura se verifică
//     aici, pe server, cu cheia publică din DG15 (al cărei hash e semnat de stat în SOD). Dovada e transferabilă:
//     serverul nu trebuie să aibă încredere în telefon.
//   Chip Authentication (DG14): telefonul face un schimb de chei Diffie-Hellman cu cheia statică a cipului și
//     continuă cu chei noi; doar cipul original le poate calcula. Dovada rămâne la telefon (protocolul e făcut
//     intenționat nerepudiabil), deci serverul verifică doar că DG14 e cel semnat de stat și notează ce spune
//     aplicația.

import { createHash, createPublicKey, verify as cryptoVerify, type KeyObject } from 'node:crypto'
import * as asn1js from 'asn1js'

/** Algoritmii „ecdsa-plain” (BSI TR-03111) anunțați în DG14 pentru Active Authentication. */
const ECDSA_PLAIN: Record<string, string> = {
  '0.4.0.127.0.7.1.1.4.1.1': 'sha1',
  '0.4.0.127.0.7.1.1.4.1.2': 'sha224',
  '0.4.0.127.0.7.1.1.4.1.3': 'sha256',
  '0.4.0.127.0.7.1.1.4.1.4': 'sha384',
  '0.4.0.127.0.7.1.1.4.1.5': 'sha512',
}
const ID_AA = '2.23.136.1.1.5'

/** ISO/IEC 9796-2: al doilea octet de la coadă (urmat de 0xCC) spune ce hash s-a folosit. */
const ISO_TRAILER_HASH: Record<number, string> = { 0x33: 'sha1', 0x34: 'sha256', 0x35: 'sha512', 0x36: 'sha384', 0x38: 'sha224' }

export type ActiveAuthResult =
  | { ok: true; algorithm: string }
  /** `definitive`: cheia și semnătura au fost înțelese, iar semnătura e greșită (cip clonat sau date inventate). */
  | { ok: false; definitive: boolean; reason: string }

/** Conținutul unui fișier LDS (DG14 = 0x6E, DG15 = 0x6F): eticheta de un octet și lungimea, apoi valoarea. */
export function unwrapLdsFile(file: Uint8Array, tag: number): Uint8Array {
  if (file[0] !== tag) throw new Error(`eticheta fișierului e 0x${file[0]?.toString(16)}, nu 0x${tag.toString(16)}`)
  let at = 1
  let len = file[at++]
  if (len & 0x80) {
    const n = len & 0x7f
    if (n < 1 || n > 3) throw new Error('lungime TLV invalidă')
    len = 0
    for (let i = 0; i < n; i++) len = (len << 8) | file[at++]
  }
  if (at + len > file.length) throw new Error('fișierul e mai scurt decât lungimea anunțată')
  return file.subarray(at, at + len)
}

/** Cheia publică pentru Active Authentication, din DG15 (un SubjectPublicKeyInfo). */
export function dg15PublicKey(dg15: Uint8Array): KeyObject {
  return createPublicKey({ key: Buffer.from(unwrapLdsFile(dg15, 0x6f)), format: 'der', type: 'spki' })
}

const oidOf = (block: asn1js.BaseBlock | undefined) => (block instanceof asn1js.ObjectIdentifier ? block.valueBlock.toString() : null)

/** Ce protocoale anunță DG14: hash-ul pentru Active Authentication (la cheile EC) și dacă are Chip Authentication. */
export function parseDg14(dg14: Uint8Array): { aaHash: string | null; chipAuthentication: boolean } {
  const parsed = asn1js.fromBER(Buffer.from(unwrapLdsFile(dg14, 0x6e)))
  if (parsed.offset === -1 || !(parsed.result instanceof asn1js.Set)) throw new Error('DG14 nu conține un SET de SecurityInfo')
  let aaHash: string | null = null
  let chipAuthentication = false
  for (const info of parsed.result.valueBlock.value) {
    if (!(info instanceof asn1js.Sequence)) continue
    const [protocol, , signatureAlgorithm] = info.valueBlock.value
    const oid = oidOf(protocol)
    if (oid === ID_AA) aaHash = ECDSA_PLAIN[oidOf(signatureAlgorithm) ?? ''] ?? aaHash
    // id-PK-DH / id-PK-ECDH (cheia statică a cipului) sau id-CA-* (0.4.0.127.0.7.2.2.1.x, 0.4.0.127.0.7.2.2.3.x)
    if (oid && /^0\.4\.0\.127\.0\.7\.2\.2\.(1|3)\./.test(oid)) chipAuthentication = true
  }
  return { aaHash, chipAuthentication }
}

const toBigInt = (bytes: Uint8Array) => (bytes.length ? BigInt(`0x${Buffer.from(bytes).toString('hex')}`) : 0n)
const b64urlToBigInt = (s: string) => toBigInt(Buffer.from(s, 'base64url'))

function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
  let result = 1n
  base %= mod
  while (exp > 0n) {
    if (exp & 1n) result = (result * base) % mod
    base = (base * base) % mod
    exp >>= 1n
  }
  return result
}

function toFixedBytes(x: bigint, length: number): Buffer {
  const hex = x.toString(16).padStart(length * 2, '0')
  return Buffer.from(hex.slice(-length * 2), 'hex')
}

/**
 * RSA cu ISO/IEC 9796-2, schema 1, recuperare parțială (ca în ICAO 9303): după operația publică,
 * blocul e 0x6A ‖ M1 ‖ H(M1 ‖ M2) ‖ trailer, unde M2 e provocarea, iar trailer-ul e 0xBC (SHA-1)
 * sau <id hash> 0xCC.
 */
function verifyIso9796(key: KeyObject, challenge: Uint8Array, signature: Uint8Array): ActiveAuthResult {
  const jwk = key.export({ format: 'jwk' }) as { n?: string; e?: string }
  if (!jwk.n || !jwk.e) return { ok: false, definitive: false, reason: 'cheia RSA din DG15 nu are modulul sau exponentul' }
  const n = b64urlToBigInt(jwk.n)
  const e = b64urlToBigInt(jwk.e)
  const k = Math.ceil(n.toString(2).length / 8)
  const s = toBigInt(signature)
  if (signature.length !== k || s >= n) return { ok: false, definitive: true, reason: 'semnătura nu are lungimea modulului RSA' }
  const block = toFixedBytes(modPow(s, e, n), k)
  if ((block[0] & 0xc0) !== 0x40 || (block[k - 1] & 0x0f) !== 0x0c) return { ok: false, definitive: true, reason: 'blocul recuperat nu are forma ISO 9796-2' }
  let trailer: number
  let hash: string | undefined
  if (block[k - 1] === 0xbc) {
    trailer = 1
    hash = 'sha1'
  } else {
    trailer = 2
    hash = ISO_TRAILER_HASH[block[k - 2]]
  }
  if (!hash) return { ok: false, definitive: false, reason: `hash necunoscut în trailer-ul ISO 9796-2 (0x${block[k - 2].toString(16)})` }
  const hashLength = createHash(hash).digest().length
  // M1 începe după octetul de antet (cel cu ultimii patru biți 1010, de regulă chiar primul: 0x6A)
  let start = 0
  while (start < k && (block[start] & 0x0f) !== 0x0a) start++
  start++
  const digestAt = k - trailer - hashLength
  if (start > digestAt) return { ok: false, definitive: true, reason: 'blocul recuperat e prea scurt' }
  const m1 = block.subarray(start, digestAt)
  const expected = createHash(hash).update(m1).update(challenge).digest()
  return expected.equals(block.subarray(digestAt, k - trailer))
    ? { ok: true, algorithm: `RSA ISO 9796-2 (${hash.toUpperCase()})` }
    : { ok: false, definitive: true, reason: 'semnătura RSA nu acoperă provocarea' }
}

/** ECDSA „plain” (r ‖ s, BSI TR-03111): hash-ul din DG14 sau, fără el, cele obișnuite pe rând. */
function verifyEcdsaPlain(key: KeyObject, challenge: Uint8Array, signature: Uint8Array, hash: string | null): ActiveAuthResult {
  if (signature.length === 0 || signature.length % 2 !== 0) return { ok: false, definitive: true, reason: 'semnătura ECDSA nu are forma r ‖ s' }
  for (const h of hash ? [hash] : ['sha256', 'sha384', 'sha512', 'sha224', 'sha1']) {
    try {
      if (cryptoVerify(h, challenge, { key, dsaEncoding: 'ieee-p1363' }, signature)) return { ok: true, algorithm: `ECDSA (${h.toUpperCase()})` }
    } catch {
      // lungime nepotrivită cu curba: semnătura nu e validă pentru niciun hash
      return { ok: false, definitive: true, reason: 'semnătura ECDSA nu are lungimea curbei din DG15' }
    }
  }
  return { ok: false, definitive: true, reason: 'semnătura ECDSA nu acoperă provocarea' }
}

/**
 * Verifică răspunsul cipului la Active Authentication. `dg15` și `dg14` trebuie să fi trecut deja prin
 * Passive Authentication (hash-urile lor sunt în SOD), altfel cheia ar putea fi a oricui.
 */
export function verifyActiveAuthentication(input: { dg15: Uint8Array; dg14?: Uint8Array; challenge: Uint8Array; signature: Uint8Array }): ActiveAuthResult {
  if (input.challenge.length !== 8) return { ok: false, definitive: true, reason: 'provocarea trebuie să aibă 8 octeți' }
  let key: KeyObject
  try {
    key = dg15PublicKey(input.dg15)
  } catch (err) {
    // de exemplu o curbă cu parametri expliciți pe care OpenSSL nu o recunoaște: nu e o dovadă de clonare
    return { ok: false, definitive: false, reason: `cheia din DG15 nu a putut fi citită: ${(err as Error).message}` }
  }
  if (key.asymmetricKeyType === 'rsa') return verifyIso9796(key, input.challenge, input.signature)
  if (key.asymmetricKeyType === 'ec') {
    let hash: string | null = null
    try {
      hash = input.dg14 ? parseDg14(input.dg14).aaHash : null
    } catch {
      hash = null
    }
    return verifyEcdsaPlain(key, input.challenge, input.signature, hash)
  }
  return { ok: false, definitive: false, reason: `tip de cheie nesuportat în DG15 (${key.asymmetricKeyType})` }
}
