// Rezumatul verificării anti-copiere a cipului, așa cum îl arată aplicația după citire.

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { generateCredential } from '@evoting/crypto'
import { buildTd1, bytesToBase64, chipCheckLabel, chipSummary, createMockBackend, dg1FromMrz, type ChipEvidence } from '../src/index.js'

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
      'Active Authentication: cipul nu o oferă',
    ])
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
})
