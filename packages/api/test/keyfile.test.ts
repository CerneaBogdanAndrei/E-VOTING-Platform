// Fișierul de cheie al trustee-ului, versiunea 3 (A5: metadatele legate de criptare ca AAD), citirea fișierelor
// vechi (versiunea 2) și ceremonia automată din panoul comisiei, cap-coadă pe serverul integrat.

import assert from 'node:assert/strict'
import { createCipheriv, randomBytes, scryptSync } from 'node:crypto'
import { describe, it } from 'node:test'
import { generateTrusteeKey, verifyElection } from '@evoting/crypto'
import {
  createMockBackend,
  decryptAsTrustee,
  generateCnp,
  isKeyBundle,
  openKeyFile,
  runKeyCeremony,
  sealKeyFile,
  type CreateElectionInput,
  type KeyFileV2,
  type KeyFileV3,
} from '../src/index.js'

const HOUR = 3600_000
const PASSWORD = 'o-parola-buna'

function sample() {
  const { keyPair, publicKey } = generateTrusteeKey('scrutin-chei', 'scrutin-chei-t1')
  return { keyPair, keyProof: publicKey.proof, api: 'https://vot.example.ro' }
}

describe('fișierul de cheie al trustee-ului', () => {
  it('versiunea 3, criptat: se deschide doar cu parola; cheia, angajamentul și token-ul se păstrează', { timeout: 30_000 }, async () => {
    const input = sample()
    const file = await sealKeyFile({ ...input, token: 'token-secret' }, PASSWORD)
    assert.equal(file.format, 'evoting-trustee-key')
    assert.equal(file.version, 3)
    assert.equal(file.secret, undefined)
    assert.equal(file.encrypted!.cipher, 'aes-256-gcm')
    assert.doesNotMatch(JSON.stringify(file), new RegExp(input.keyPair.secretKey))
    assert.doesNotMatch(JSON.stringify(file), /token-secret/)
    const opened = await openKeyFile(file, PASSWORD)
    assert.deepEqual(opened.keyPair, input.keyPair)
    assert.equal(opened.secret.token, 'token-secret')
    assert.equal(opened.meta.keyCommitment, file.keyCommitment)
    await assert.rejects(openKeyFile(file, 'parola-gresita'), /parola e greșită sau fișierul de cheie a fost modificat/)
    await assert.rejects(openKeyFile(file), /trebuie parola/)
  })

  it('A5: orice schimbare în metadate (scrutin, Yᵢ, server, dată, parametrii criptării) face decriptarea să pice', { timeout: 60_000 }, async () => {
    const file = await sealKeyFile(sample(), PASSWORD)
    const tampered: ((f: KeyFileV3) => void)[] = [
      (f) => (f.api = 'https://server-strain.example'),
      (f) => (f.createdAt = '2020-01-01T00:00:00.000Z'),
      (f) => (f.trusteeId = 'alt-trustee'),
      (f) => (f.electionId = 'alt-scrutin'),
      (f) => (f.publicKeyShare = generateTrusteeKey('scrutin-chei', 'scrutin-chei-t1').keyPair.publicKeyShare),
      (f) => (f.keyCommitment = 'ab'.repeat(32)),
      (f) => (f.encrypted!.N = 2 ** 14),
    ]
    for (const change of tampered) {
      const copy = JSON.parse(JSON.stringify(file)) as KeyFileV3
      change(copy)
      await assert.rejects(openKeyFile(copy, PASSWORD), /parola e greșită sau fișierul de cheie a fost modificat/, change.toString())
    }
  })

  it('fără parolă, secretul stă în clar (ca înainte, cu --encrypt opțional); fișierele versiunii 2 se citesc în continuare', async () => {
    const input = sample()
    const plain = await sealKeyFile(input)
    assert.equal(plain.encrypted, undefined)
    assert.deepEqual((await openKeyFile(plain)).keyPair, input.keyPair)

    // formatul CLI-ului de dinainte de 1.0: scrypt + AES-256-GCM peste cheia secretă, fără date asociate
    const salt = randomBytes(16)
    const iv = randomBytes(12)
    const key = scryptSync(PASSWORD, salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 })
    const cipher = createCipheriv('aes-256-gcm', key, iv)
    const ciphertext = Buffer.concat([cipher.update(input.keyPair.secretKey, 'utf8'), cipher.final()])
    const v2: KeyFileV2 = {
      version: 2,
      trusteeId: input.keyPair.trusteeId,
      electionId: input.keyPair.electionId,
      publicKeyShare: input.keyPair.publicKeyShare,
      api: input.api,
      createdAt: '2026-12-01T10:00:00.000Z',
      encrypted: {
        kdf: 'scrypt',
        salt: salt.toString('base64'),
        N: 2 ** 15,
        r: 8,
        p: 1,
        cipher: 'aes-256-gcm',
        iv: iv.toString('base64'),
        ciphertext: ciphertext.toString('base64'),
        tag: cipher.getAuthTag().toString('base64'),
      },
    }
    const opened = await openKeyFile(v2, PASSWORD)
    assert.equal(opened.version, 2)
    assert.deepEqual(opened.keyPair, input.keyPair)
    await assert.rejects(openKeyFile({ version: 9 } as unknown as KeyFileV2), /format sau versiune necunoscută/)
  })
})

describe('ceremonia automată a cheilor (panoul comisiei)', () => {
  const input = (over: Partial<CreateElectionInput> = {}): CreateElectionInput => ({
    title: 'Ceremonie',
    opensAt: new Date(Date.now() - HOUR).toISOString(),
    closesAt: new Date(Date.now() + 24 * HOUR).toISOString(),
    candidates: [
      { name: 'A', description: '' },
      { name: 'B', description: '' },
    ],
    trustees: [{ name: 'T1' }, { name: 'T2' }, { name: 'T3' }],
    ...over,
  })

  for (const threshold of [undefined, 2]) {
    it(
      `${threshold ? 't-din-n (2 din 3)' : 'n-din-n'}: angajamente, chei, pachetul criptat, apoi decriptarea automată; verificatorul trece`,
      { timeout: 120_000 },
      async () => {
        const { client: api, tools } = createMockBackend({ latency: false, seedVoters: { open: 1, tallied: 1 } })
        const { election, trusteeTokens } = await api.createElection(input({ threshold }))
        const steps: string[] = []
        const { election: keyed, bundle } = await runKeyCeremony(api, election, trusteeTokens, {
          password: PASSWORD,
          apiUrl: 'integrat',
          onStep: (s, done, total) => done === total && steps.push(s),
        })
        assert.ok(keyed.publicKey)
        assert.deepEqual(
          steps,
          threshold ? ['chei', 'angajamente', 'dezvaluiri', 'parti', 'confirmari', 'pachet'] : ['chei', 'angajamente', 'dezvaluiri', 'pachet'],
        )
        assert.ok(isKeyBundle(JSON.parse(JSON.stringify(bundle))))
        assert.equal(bundle.keys.length, 3)
        assert.ok(bundle.keys.every((k) => k.encrypted && !k.secret))
        // a doua ceremonie pe același scrutin e refuzată
        await assert.rejects(runKeyCeremony(api, keyed, trusteeTokens, { password: PASSWORD, apiUrl: 'integrat' }), /deja/)

        await api.importEligible(election.id, Array.from({ length: 6 }, () => generateCnp(Math.random)).join('\n'))
        await api.openElection(election.id)
        await tools.simulateVoters(election.id, 4)
        await api.closeElection(election.id)
        let last = keyed
        for (const k of bundle.keys) {
          if (last.status === 'tallied') break
          const opened = await openKeyFile(k, PASSWORD)
          last = (await decryptAsTrustee(api, opened, opened.secret.token!)).election
        }
        assert.equal(last.status, 'tallied')
        const report = await verifyElection(await api.getAuditBundle(election.id))
        assert.equal(report.ok, true, JSON.stringify(report.steps.filter((s) => s.status === 'fail')))
      },
    )
  }
})
