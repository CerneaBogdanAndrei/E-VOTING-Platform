// CSCA Master List (ICAO 9303-12): citirea și verificarea listei, plus certificatele CSCA ale României
// incluse în proiect (apps/backend/csca/). Test fără bază de date: rulează mereu.

import assert from 'node:assert/strict'
import { X509Certificate } from 'node:crypto'
import { describe, it } from 'node:test'
import * as asn1js from 'asn1js'
import * as pkijs from 'pkijs'
import { countryOf, OID_CSCA_MASTER_LIST, readMasterList } from '../src/nfc/master-list.js'
import { BUNDLED_CSCA_DIR, loadTrustStore } from '../src/nfc/passive-auth.service.js'
import { createTestPki, type TestPki } from '../src/nfc/test-pki.js'

const webcrypto = globalThis.crypto

/** O listă semnată de DSC-ul de test (în rol de „Master List Signer”), cu certificatele date. */
async function testMasterList(pki: TestPki, certs: X509Certificate[], tamper = false): Promise<Uint8Array> {
  const list = new asn1js.Sequence({
    value: [new asn1js.Integer({ value: 0 }), new asn1js.Set({ value: certs.map((c) => asn1js.fromBER(new Uint8Array(c.raw)).result) })],
  })
  const content = list.toBER()
  const signer = new pkijs.Certificate({ schema: asn1js.fromBER(pki.dscCertDer.slice().buffer).result })
  const signedData = new pkijs.SignedData({
    version: 3,
    encapContentInfo: new pkijs.EncapsulatedContentInfo({ eContentType: OID_CSCA_MASTER_LIST, eContent: new asn1js.OctetString({ valueHex: content }) }),
    signerInfos: [new pkijs.SignerInfo({ version: 1, sid: new pkijs.IssuerAndSerialNumber({ issuer: signer.issuer, serialNumber: signer.serialNumber }) })],
    certificates: [signer],
  })
  const digest = await webcrypto.subtle.digest('SHA-256', content)
  signedData.signerInfos[0].signedAttrs = new pkijs.SignedAndUnsignedAttributes({
    type: 0,
    attributes: [
      new pkijs.Attribute({ type: '1.2.840.113549.1.9.3', values: [new asn1js.ObjectIdentifier({ value: OID_CSCA_MASTER_LIST })] }),
      new pkijs.Attribute({ type: '1.2.840.113549.1.9.4', values: [new asn1js.OctetString({ valueHex: digest })] }),
    ],
  })
  await signedData.sign(pki.dscPrivateKey, 0, 'SHA-256')
  if (tamper) {
    // conținutul schimbat după semnare: un certificat în plus strecurat în listă
    const extra = new asn1js.Sequence({
      value: [new asn1js.Integer({ value: 0 }), new asn1js.Set({ value: [...certs, ...certs].map((c) => asn1js.fromBER(new Uint8Array(c.raw)).result) })],
    })
    signedData.encapContentInfo.eContent = new asn1js.OctetString({ valueHex: extra.toBER() })
  }
  return new Uint8Array(new pkijs.ContentInfo({ contentType: '1.2.840.113549.1.7.2', content: signedData.toSchema(true) }).toSchema().toBER())
}

describe('backend: CSCA Master List și certificatele României', () => {
  it('lista semnată se citește doar cu rădăcina corectă; o listă modificată e respinsă', async () => {
    const pki = await createTestPki()
    const root = new X509Certificate(pki.cscaCertPem)
    const romania = await loadTrustStore(BUNDLED_CSCA_DIR)
    const ml = readMasterList(await testMasterList(pki, [root, ...romania.slice(0, 2)]), [root])
    assert.equal(ml.certificates.length, 3)
    assert.equal(ml.root.subject, root.subject)
    assert.deepEqual(ml.certificates.slice(1).map(countryOf), ['RO', 'RO'])
    const other = new X509Certificate((await createTestPki()).cscaCertPem)
    // un certificat sau octeți oarecare în loc de listă: refuzate, nu citite pe jumătate
    assert.throws(() => readMasterList(ml.signer.raw, [root]))
    assert.throws(() => readMasterList(notAsn1(), [root]), /ASN\.1/)
    await assert.rejects(async () => readMasterList(await testMasterList(pki, [root]), [other]), /rădăcina de încredere/)
    await assert.rejects(async () => readMasterList(await testMasterList(pki, [root], true), [root]), /messageDigest/)
  })

  it('certificatele CSCA ale României din csca/: „CSCA Romania” (DGP), valabile, încărcate implicit', async () => {
    const certs = await loadTrustStore(BUNDLED_CSCA_DIR)
    assert.ok(certs.length >= 1)
    for (const c of certs) {
      assert.equal(countryOf(c), 'RO')
      assert.match(c.subject, /CN=CSCA Romania/)
      assert.ok(new Date(c.validTo) > new Date('2026-12-01'), c.subject)
      assert.ok(c.ca, 'un CSCA e o autoritate de certificare')
    }
  })
})

/** Octeți care nu sunt ASN.1. */
function notAsn1(): Uint8Array {
  return new Uint8Array([0x30, 0x84, 0xff])
}
