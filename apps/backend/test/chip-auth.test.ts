// Protecția anti-clonare (ICAO 9303, partea 11), fără bază de date: Active Authentication cu chei EC
// (ECDSA „plain”) și RSA (ISO/IEC 9796-2, schema 1, ca pe pașapoartele mai vechi), plus citirea DG14.

import assert from 'node:assert/strict'
import { createHash, generateKeyPairSync, randomBytes, type KeyObject } from 'node:crypto'
import { describe, it } from 'node:test'
import { base64ToBytes, buildTd1 } from '@evoting/api'
import { parseDg14, unwrapLdsFile, verifyActiveAuthentication } from '../src/nfc/chip-auth.js'
import { createTestChipWithKeys, createTestPki, ldsFile } from '../src/nfc/test-pki.js'

const bigint = (b: Uint8Array) => BigInt(`0x${Buffer.from(b).toString('hex')}`)
function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
  let r = 1n
  base %= mod
  for (; exp > 0n; exp >>= 1n, base = (base * base) % mod) if (exp & 1n) r = (r * base) % mod
  return r
}

/** Cipul RSA: blocul 0x6A ‖ M1 ‖ H(M1 ‖ provocare) ‖ trailer, ridicat la puterea d (ISO 9796-2, schema 1). */
function iso9796Sign(privateKey: KeyObject, challenge: Uint8Array, hash: 'sha1' | 'sha256'): Uint8Array {
  const jwk = privateKey.export({ format: 'jwk' }) as { n: string; d: string }
  const n = bigint(Buffer.from(jwk.n, 'base64url'))
  const d = bigint(Buffer.from(jwk.d, 'base64url'))
  const k = Buffer.from(jwk.n, 'base64url').length
  const trailer = hash === 'sha1' ? [0xbc] : [0x34, 0xcc]
  const hashLength = hash === 'sha1' ? 20 : 32
  const m1 = randomBytes(k - 1 - hashLength - trailer.length)
  const digest = createHash(hash).update(m1).update(challenge).digest()
  const block = Buffer.concat([Buffer.from([0x6a]), m1, digest, Buffer.from(trailer)])
  return new Uint8Array(
    Buffer.from(
      modPow(bigint(block), d, n)
        .toString(16)
        .padStart(k * 2, '0'),
      'hex',
    ),
  )
}

const MRZ = buildTd1({ surname: 'Ion', givenNames: 'Ana', documentNumber: 'GL1234567', cnp: '6050101400015', sex: 'F', expiry: '330101' })

describe('backend: protecția anti-clonare (Active Authentication, DG14)', () => {
  it('ECDSA: semnătura cipului peste provocare trece; altă provocare sau altă cheie nu', async () => {
    const chip = await createTestChipWithKeys(await createTestPki(), MRZ)
    const dg15 = base64ToBytes(chip.chip.dg15!)
    const dg14 = base64ToBytes(chip.chip.dg14!)
    const challenge = new Uint8Array(randomBytes(8))
    const signature = chip.signChallenge(challenge)
    assert.deepEqual(verifyActiveAuthentication({ dg15, dg14, challenge, signature }), { ok: true, algorithm: 'ECDSA (SHA256)' })
    // fără DG14, hash-ul se găsește încercând pe rând
    assert.equal(verifyActiveAuthentication({ dg15, challenge, signature }).ok, true)

    const other = new Uint8Array(challenge)
    other[0] ^= 1
    const wrong = verifyActiveAuthentication({ dg15, dg14, challenge: other, signature })
    assert.equal(wrong.ok, false)
    assert.equal(!wrong.ok && wrong.definitive, true)

    // o copie a datelor pe alt cip: cheia privată e alta
    const clone = await createTestChipWithKeys(await createTestPki(), MRZ)
    assert.equal(verifyActiveAuthentication({ dg15, dg14, challenge, signature: clone.signChallenge(challenge) }).ok, false)
    assert.equal(verifyActiveAuthentication({ dg15, dg14, challenge: challenge.subarray(0, 7), signature }).ok, false)
  })

  it('RSA cu ISO 9796-2: SHA-1 (trailer 0xBC) și SHA-256 (trailer 0x34CC)', () => {
    const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 1024 })
    const dg15 = ldsFile(0x6f, new Uint8Array(publicKey.export({ format: 'der', type: 'spki' })))
    const challenge = new Uint8Array(randomBytes(8))
    for (const hash of ['sha1', 'sha256'] as const) {
      const signature = iso9796Sign(privateKey, challenge, hash)
      assert.deepEqual(verifyActiveAuthentication({ dg15, challenge, signature }), { ok: true, algorithm: `RSA ISO 9796-2 (${hash.toUpperCase()})` })
      const tampered = new Uint8Array(signature)
      tampered[10] ^= 0x40
      const bad = verifyActiveAuthentication({ dg15, challenge, signature: tampered })
      assert.equal(bad.ok, false)
      assert.equal(!bad.ok && bad.definitive, true)
    }
  })

  it('o cheie pe care serverul n-o poate citi nu e luată drept dovadă de clonare', () => {
    const result = verifyActiveAuthentication({
      dg15: ldsFile(0x6f, new Uint8Array([0x30, 0x03, 0x02, 0x01, 0x00])),
      challenge: new Uint8Array(8),
      signature: new Uint8Array(64),
    })
    assert.equal(result.ok, false)
    assert.equal(!result.ok && result.definitive, false)
  })

  it('DG14: hash-ul pentru Active Authentication și prezența Chip Authentication', async () => {
    const chip = await createTestChipWithKeys(await createTestPki(), MRZ)
    assert.deepEqual(parseDg14(base64ToBytes(chip.chip.dg14!)), { aaHash: 'sha256', chipAuthentication: true })
    assert.throws(() => unwrapLdsFile(new Uint8Array([0x6f, 0x05, 0x00]), 0x6e), /eticheta/)
    assert.throws(() => unwrapLdsFile(new Uint8Array([0x6e, 0x05, 0x00]), 0x6e), /mai scurt/)
  })
})
