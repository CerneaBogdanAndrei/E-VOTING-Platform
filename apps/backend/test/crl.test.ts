// Listele de revocare (CRL) în Passive Authentication: PKI-ul de test emite un CRL; un DSC valid trece, unul revocat
// pică explicit (cod PA_DSC_REVOKED). Un CRL semnat de altcineva nu contează, un CSCA revocat e respins, iar cu
// CRL_REQUIRED lipsa unui CRL valabil oprește înregistrarea. Descărcarea (`npm run crl`) ține un cache pe disc.

import assert from 'node:assert/strict'
import { X509Certificate } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import { mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, it } from 'node:test'
import { base64ToBytes, buildTd1 } from '@evoting/api'
import { crlCacheFile, crlDistributionPoints, downloadCrls, loadCrls, parseCrl, revocationStatus, trustedCrls, type RevocationList } from '../src/nfc/crl.js'
import { verifyPassiveAuth, type PassiveAuthResult } from '../src/nfc/passive-auth.js'
import { PassiveAuthService } from '../src/nfc/passive-auth.service.js'
import { loadConfig } from '../src/config.js'
import { createTestChip, createTestPki, issueTestCrl, issueTestDsc, testDscSerial, type TestPki } from '../src/nfc/test-pki.js'

const MRZ = buildTd1({ surname: 'Popescu', givenNames: 'Ana', documentNumber: 'GL1234567', cnp: '2990101410014', sex: 'F', expiry: '330101' })

async function chipOf(pki: TestPki) {
  const chip = await createTestChip(pki, MRZ)
  return { dg1: base64ToBytes(chip.dg1), sod: base64ToBytes(chip.sod) }
}

function failure(result: PassiveAuthResult) {
  assert.equal(result.ok, false, 'verificarea trebuia să pice')
  return result as Extract<PassiveAuthResult, { ok: false }>
}

describe('backend: CRL în Passive Authentication', () => {
  let pki: TestPki
  let csca: X509Certificate
  let good: TestPki
  let bad: TestPki
  let crl: RevocationList

  before(async () => {
    pki = await createTestPki()
    csca = new X509Certificate(pki.cscaCertPem)
    good = await issueTestDsc(pki, 10)
    bad = await issueTestDsc(pki, 11)
    crl = parseCrl(await issueTestCrl(pki, { revoked: [11] }), 'test.crl')
  })

  it('CRL-ul PKI-ului de test: DSC-ul valid trece, cel revocat pică cu PA_DSC_REVOKED și un mesaj clar', async () => {
    const { trusted, rejected } = trustedCrls([crl], [csca])
    assert.equal(trusted.length, 1)
    assert.equal(rejected.length, 0)
    assert.equal(crl.revoked.size, 1)
    assert.equal(crl.number, 1n)

    const ok = await chipOf(good)
    const passed = verifyPassiveAuth(ok.dg1, ok.sod, [csca], { crls: trusted })
    assert.equal(passed.ok, true)
    assert.equal(passed.ok && passed.revocation, 'ok')

    const revoked = await chipOf(bad)
    const failed = failure(verifyPassiveAuth(revoked.dg1, revoked.sod, [csca], { crls: trusted }))
    assert.equal(failed.code, 'PA_DSC_REVOKED')
    assert.match(failed.reason, /Document Signer \(seria 0B\) a fost revocat de statul emitent pe \d{4}-\d{2}-\d{2}/)
    // fără CRL, același DSC trece (revocarea nu se poate afla), dar rezultatul o spune
    const unknown = verifyPassiveAuth(revoked.dg1, revoked.sod, [csca])
    assert.equal(unknown.ok && unknown.revocation, 'lipsă')
  })

  it('un CRL semnat de alt CSCA (cu același nume) e ignorat; un CRL vechi revocă în continuare', async () => {
    const other = await createTestPki()
    const forged = parseCrl(await issueTestCrl(other, { revoked: [10] }), 'fals.crl')
    const { trusted, rejected } = trustedCrls([forged, crl], [csca])
    assert.deepEqual(
      trusted.map((l) => l.source),
      ['test.crl'],
    )
    assert.match(rejected[0].reason, /nu e semnat de niciun CSCA de încredere/)
    // un CRL modificat după semnare (o revocare ștearsă) nu mai trece verificarea semnăturii
    const der = Buffer.from(crl.der)
    der[der.length - 80] ^= 0x01
    assert.equal(trustedCrls([parseCrl(der, 'modificat.crl')], [csca]).trusted.length, 0)

    // expirat (nextUpdate în trecut): DSC-ul revocat rămâne revocat, cel valid trece cu `vechi`
    const stale = parseCrl(await issueTestCrl(pki, { revoked: [11], thisUpdate: new Date(Date.now() - 40 * 86400_000), days: 30 }), 'vechi.crl')
    const ok = await chipOf(good)
    const result = verifyPassiveAuth(ok.dg1, ok.sod, [csca], { crls: [stale] })
    assert.equal(result.ok && result.revocation, 'vechi')
    const revoked = await chipOf(bad)
    assert.equal(failure(verifyPassiveAuth(revoked.dg1, revoked.sod, [csca], { crls: [stale] })).code, 'PA_DSC_REVOKED')
  })

  it('un CSCA revocat (seria lui în CRL) e respins cu PA_CSCA_REVOKED', async () => {
    const cscaRevoked = parseCrl(await issueTestCrl(pki, { revoked: [Number.parseInt(csca.serialNumber, 16)], number: 2 }), 'csca.crl')
    assert.equal(revocationStatus(csca, [cscaRevoked]).status, 'revoked')
    const ok = await chipOf(good)
    const failed = failure(verifyPassiveAuth(ok.dg1, ok.sod, [csca], { crls: [cscaRevoked] }))
    assert.equal(failed.code, 'PA_CSCA_REVOKED')
    assert.match(failed.reason, /certificatul CSCA \(seria 01\) a fost revocat/)
  })

  it('CRL_REQUIRED: fără CRL valabil al emitentului, cipul e refuzat cu PA_CRL_MISSING', async () => {
    const ok = await chipOf(good)
    assert.equal(failure(verifyPassiveAuth(ok.dg1, ok.sod, [csca], { requireCrl: true })).code, 'PA_CRL_MISSING')
    const stale = parseCrl(await issueTestCrl(pki, { thisUpdate: new Date(Date.now() - 40 * 86400_000), days: 30 }), 'vechi.crl')
    const expired = failure(verifyPassiveAuth(ok.dg1, ok.sod, [csca], { crls: [stale], requireCrl: true }))
    assert.equal(expired.code, 'PA_CRL_MISSING')
    assert.match(expired.reason, /CRL-ul emitentului a expirat/)
    assert.equal(verifyPassiveAuth(ok.dg1, ok.sod, [csca], { crls: [crl], requireCrl: true }).ok, true)
  })

  it('serverul încarcă CRL-urile din CRL_DIR (DER și PEM), păstrează doar pe cele de încredere și le aplică la verificare', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'evoting-crl-svc-'))
    const cscaDir = await mkdtemp(join(tmpdir(), 'evoting-csca-svc-'))
    await writeFile(join(cscaDir, 'test-csca.pem'), pki.cscaCertPem)
    const der = await issueTestCrl(pki, { revoked: [11] })
    await writeFile(join(dir, 'test.crl'), der)
    const pem = `-----BEGIN X509 CRL-----\n${Buffer.from(await issueTestCrl(pki, { revoked: [11], number: 3 })).toString('base64')}\n-----END X509 CRL-----\n`
    await writeFile(join(dir, 'test.pem'), pem)
    await writeFile(join(dir, 'fals.crl'), await issueTestCrl(await createTestPki()))
    await writeFile(join(dir, 'stricat.crl'), 'nu e un CRL')
    const loaded = await loadCrls(dir)
    assert.equal(loaded.lists.length, 3)
    assert.equal(loaded.errors.length, 1)

    const base = { DATABASE_URL: 'postgres://x', CNP_HMAC_KEY: 'a'.repeat(64), ADMIN_TOKEN: 'b'.repeat(32) }
    const service = new PassiveAuthService({ ...loadConfig({ ...base, CRL_DIR: ` ${dir} ,` }), cscaDir })
    await service.onModuleInit()
    try {
      const crls = await service.loadRevocationLists()
      assert.equal(crls.length, 2)
      const revoked = await chipOf(bad)
      const result = await service.verify(revoked.dg1, revoked.sod)
      assert.equal(failure(result).code, 'PA_DSC_REVOKED')
      const ok = await chipOf(good)
      const passed = await service.verify(ok.dg1, ok.sod)
      assert.equal(passed.ok && passed.revocation, 'ok')
    } finally {
      service.onModuleDestroy()
    }
  })

  describe('descărcarea (npm run crl), cu cache', () => {
    let server: Server
    let url: string
    let served: { status: number; body: Uint8Array }
    let withPoint: TestPki
    let cscaWithPoint: X509Certificate
    let requests = 0

    before(async () => {
      server = createServer((_req, res) => {
        requests++
        res.writeHead(served.status, { 'content-type': 'application/pkix-crl' })
        res.end(served.body)
      })
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
      url = `http://127.0.0.1:${(server.address() as { port: number }).port}/csca/cacrl.crl`
      withPoint = await createTestPki({ crlUrl: url })
      cscaWithPoint = new X509Certificate(withPoint.cscaCertPem)
    })
    after(() => new Promise<void>((resolve) => server.close(() => resolve())))

    it('punctul de distribuție din certificatul CSCA; descărcat, apoi din cache; --force; eșecurile păstrează cache-ul', async () => {
      assert.deepEqual(crlDistributionPoints(cscaWithPoint), [url])
      assert.deepEqual(crlDistributionPoints(csca), [])
      const out = await mkdtemp(join(tmpdir(), 'evoting-crl-dl-'))
      const first = await issueTestCrl(withPoint, { revoked: [testDscSerial(withPoint)], number: 5 })
      served = { status: 200, body: first }

      const [downloaded] = await downloadCrls([cscaWithPoint], out)
      assert.equal(downloaded.status, 'downloaded')
      assert.equal(downloaded.file, join(out, crlCacheFile(url)))
      assert.deepEqual(new Uint8Array(await readFile(downloaded.file)), first)
      assert.equal(requests, 1)

      // încă valabil: nu se mai cere nimic serverului
      const [cached] = await downloadCrls([cscaWithPoint], out)
      assert.equal(cached.status, 'cached')
      assert.equal(requests, 1)

      // serverul statului cade: cu --force eșuează, dar rămâne CRL-ul din cache
      served = { status: 502, body: new Uint8Array() }
      const [down] = await downloadCrls([cscaWithPoint], out, { force: true })
      assert.equal(down.status, 'failed')
      assert.match(down.reason!, /502/)
      assert.equal(down.crl?.number, 5n)
      assert.deepEqual(new Uint8Array(await readFile(downloaded.file)), first)

      // un CRL mai vechi (număr mai mic) ar „șterge” revocarea: refuzat
      served = { status: 200, body: await issueTestCrl(withPoint, { number: 4 }) }
      const [older] = await downloadCrls([cscaWithPoint], out, { force: true })
      assert.equal(older.status, 'failed')
      assert.match(older.reason!, /mai vechi decât cel din cache/)

      // semnat de alt CSCA: refuzat
      served = { status: 200, body: await issueTestCrl(await createTestPki(), { number: 9 }) }
      const [forged] = await downloadCrls([cscaWithPoint], out, { force: true })
      assert.equal(forged.status, 'failed')
      assert.match(forged.reason!, /nu e semnat de niciun CSCA de încredere/)

      // unul nou: înlocuiește cache-ul
      const newer = await issueTestCrl(withPoint, { revoked: [testDscSerial(withPoint)], number: 6 })
      served = { status: 200, body: newer }
      const [fresh] = await downloadCrls([cscaWithPoint], out, { force: true })
      assert.equal(fresh.status, 'downloaded')
      assert.equal(fresh.crl?.number, 6n)
      assert.deepEqual(await readdir(out), [crlCacheFile(url)])

      // ce s-a descărcat e folosit de verificare: DSC-ul PKI-ului e revocat
      const chip = await chipOf(withPoint)
      const { lists } = await loadCrls(out)
      assert.equal(
        failure(verifyPassiveAuth(chip.dg1, chip.sod, [cscaWithPoint], { crls: trustedCrls(lists, [cscaWithPoint]).trusted })).code,
        'PA_DSC_REVOKED',
      )
    })
  })
})
