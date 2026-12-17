// Rezumatul verificării anti-copiere a cipului, așa cum îl arată aplicația după citire.

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { generateCredential } from '@evoting/crypto'
import { base64ToBytes, buildTd1, bytesToBase64, chipCheckLabel, chipSummary, createMockBackend, dg1FromMrz, type ChipEvidence } from '../src/index.js'

describe('cipul: verificarea anti-copiere, pe înțeles', () => {
  it('Chip Authentication reușită: „Cip original”, cu detaliile tehnice', () => {
    const evidence: ChipEvidence = {
      dataGroups: [1, 2, 3, 7, 14],
      pace: 'id-PACE-ECDH-GM-AES-CBC-CMAC-128',
      chipAuthentication: 'ok',
      activeAuthentication: 'unsupported',
    }
    const s = chipSummary(evidence)
    assert.equal(s.tone, 'ok')
    assert.equal(s.title, 'Cip original')
    assert.match(s.text, /Chip Authentication/)
    assert.deepEqual(s.details, [
      'Grupuri de date pe cip: 1, 2, 3, 7, 14',
      'Canal securizat: id-PACE-ECDH-GM-AES-CBC-CMAC-128',
      'Chip Authentication: reușită',
      'Active Authentication: cipul nu o oferă (DG15 lipsește)',
      'DG15 lipsește: cipul nu poate semna provocarea serverului, deci scrutinele „doar NFC” cu Active Authentication obligatorie îl refuză',
    ])
    assert.equal(s.dg15, false)
    assert.equal(chipSummary({ dataGroups: [1, 2, 14, 15], activeAuthentication: 'done' }).dg15, true)
    assert.equal(chipSummary({ activeAuthentication: 'done' }).dg15, null)
  })

  it('eșec, lipsă și profil vechi', () => {
    const failed = chipSummary({ chipAuthentication: 'failed', caError: 'Tag was lost', activeAuthentication: 'unsupported' })
    assert.equal(failed.tone, 'warn')
    assert.ok(failed.details.includes('Chip Authentication: nu a reușit (Tag was lost)'))
    assert.equal(chipSummary({ chipAuthentication: 'unsupported', activeAuthentication: 'unsupported' }).tone, 'neutral')
    assert.equal(chipSummary({ activeAuthentication: 'done' }).tone, 'ok')
    const old = chipSummary(undefined)
    assert.equal(old.tone, 'neutral')
    assert.deepEqual(old.details, [])
  })

  it('etichetele pentru confirmarea serverului', () => {
    assert.match(chipCheckLabel('active-authentication-server'), /provocarea serverului/)
    assert.match(chipCheckLabel('active-authentication'), /confirmat de server/)
    assert.match(chipCheckLabel('chip-authentication'), /verificat de telefon/)
    assert.match(chipCheckLabel(undefined), /nu a fost dovedită/)
  })

  it('serverul integrat notează Chip Authentication, dar nu pretinde semnătura cipului (pe care n-o verifică)', async () => {
    const { client } = createMockBackend({ latency: false, openEnrollment: true, seedVoters: { open: 2, tallied: 2 } })
    const [election] = (await client.listElections()).filter((e) => e.status === 'open')
    assert.ok(election, 'serverul integrat are un scrutin deschis')
    const mrz = buildTd1({ surname: 'Ion', givenNames: 'Ana', documentNumber: 'GL1234567', cnp: '6050101400015', sex: 'F', expiry: '330101' })
    const dg1 = bytesToBase64(dg1FromMrz(mrz))
    const base = { dg1, sod: '' }
    const aaOnly = await client.registerNfc(election.id, {
      ...base,
      credentialPubkey: generateCredential().publicKey,
      chip: { activeAuthentication: 'done', aaSignature: 'AA==' },
    })
    assert.equal(aaOnly.chipCheck, undefined)
    const ca = await client.registerNfc(election.id, {
      ...base,
      credentialPubkey: generateCredential().publicKey,
      chip: { chipAuthentication: 'ok', dg14: 'AA==' },
    })
    assert.equal(ca.chipCheck, 'chip-authentication')
  })

  it('serverul integrat: provocarea pentru Active Authentication, de unică folosință, și politica scrutinelor „doar NFC”', async () => {
    const { client } = createMockBackend({ latency: false, openEnrollment: true, seedVoters: { open: 2, tallied: 2 } })
    const input = {
      title: 'Doar NFC',
      opensAt: new Date(Date.now() - 3600_000).toISOString(),
      closesAt: new Date(Date.now() + 86_400_000).toISOString(),
      candidates: [
        { name: 'Ana', description: '' },
        { name: 'Bogdan', description: '' },
      ],
      trustees: [{ name: 'T1' }],
      requireNfc: true,
    }
    const strict = (await client.createElection({ ...input, activeAuthentication: 'required' })).election
    const lenient = (await client.createElection(input)).election
    assert.equal(strict.activeAuthentication, 'required')
    assert.equal(lenient.activeAuthentication, 'if-available')
    await assert.rejects(client.updateElection(lenient.id, { activeAuthentication: 'mereu' as never }), /Active Authentication/)
    const cnps = ['6050101400015', '5040312170018', '6020728355291']
    for (const e of [strict, lenient]) await client.importEligible(e.id, cnps.join('\n'))
    const dg1 = (cnp: string) =>
      bytesToBase64(dg1FromMrz(buildTd1({ surname: 'Ion', givenNames: 'Ana', documentNumber: 'GL1234567', cnp, sex: 'F', expiry: '330101' })))
    const register = (id: string, cnp: string, chip: ChipEvidence) =>
      client.registerNfc(id, { dg1: dg1(cnp), sod: '', credentialPubkey: generateCredential().publicKey, chip })
    const code = (expected: string) => (err: unknown) => (err as { code?: string }).code === expected

    // cipul cu DG15, fără provocarea serverului: refuzat; cu ea: înscris, iar provocarea nu se mai poate refolosi
    await assert.rejects(register(lenient.id, cnps[0], { dataGroups: [1, 2, 15] }), code('AA_CHALLENGE_REQUIRED'))
    const c = await client.requestNfcChallenge(lenient.id)
    assert.equal(base64ToBytes(c.challenge).length, 8)
    const evidence: ChipEvidence = { dataGroups: [1, 2, 15], dg15: 'AA==', aaChallengeId: c.id, aaChallenge: c.challenge, aaSignature: 'AA==' }
    assert.equal((await register(lenient.id, cnps[0], evidence)).method, 'nfc')
    await assert.rejects(register(lenient.id, cnps[1], evidence), code('AA_CHALLENGE_INVALID'))
    await assert.rejects(
      register(strict.id, cnps[1], { ...evidence, aaChallengeId: (await client.requestNfcChallenge(lenient.id)).id }),
      code('AA_CHALLENGE_INVALID'),
    )
    // fără DG15: acceptat la „dacă e disponibilă”, refuzat la „obligatorie”
    assert.equal((await register(lenient.id, cnps[2], { dataGroups: [1, 2] })).method, 'nfc')
    await assert.rejects(register(strict.id, cnps[2], { dataGroups: [1, 2] }), code('AA_UNSUPPORTED'))
  })
})
