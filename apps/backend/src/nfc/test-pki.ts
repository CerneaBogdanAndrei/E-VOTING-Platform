// PKI de test pentru NFC: un CSCA „de laborator”, un Document Signer emis de el
// și cipuri simulate (DG1 + SOD semnat). Serverul are încredere în acest CSCA doar
// dacă certificatul lui e pus explicit în CSCA_DIR. Nu are nicio legătură cu
// certificatele reale ale statului și nu poate produce documente acceptate în altă parte.

import { generateKeyPairSync, randomBytes, sign as cryptoSign, type webcrypto as nodeWebcrypto } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import * as asn1js from 'asn1js'
import * as pkijs from 'pkijs'
import { bytesToBase64, dg1FromMrz, type ChipEvidence } from '@evoting/api'

const webcrypto = globalThis.crypto
pkijs.setEngine('node', new pkijs.CryptoEngine({ name: 'node', crypto: webcrypto }))

type CryptoKey = nodeWebcrypto.CryptoKey

const EC = { name: 'ECDSA', namedCurve: 'P-256' } as const

export interface TestPki {
  cscaCertPem: string
  dscCertDer: Uint8Array
  dscPrivateKey: CryptoKey
  /** Cheia CSCA-ului: doar în memorie, la PKI-ul abia creat (pentru alte DSC-uri și CRL-uri); nu se scrie pe disc. */
  cscaPrivateKey?: CryptoKey
}

/** Organizația din certificatele PKI-ului de test: după ea le recunoaște serverul (și le refuză în producție). */
export const TEST_PKI_ORGANIZATION = 'Laborator e-vot (TEST)'

/** Nume X.500 cu câte un RDN pe atribut (C, O, CN), ca la certificatele reale. */
function name(cn: string) {
  const rdn = (type: string, value: asn1js.BaseBlock) =>
    new asn1js.Set({ value: [new pkijs.AttributeTypeAndValue({ type, value: value as asn1js.PrintableString }).toSchema()] })
  const seq = new asn1js.Sequence({
    value: [
      rdn('2.5.4.6', new asn1js.PrintableString({ value: 'RO' })),
      rdn('2.5.4.10', new asn1js.Utf8String({ value: TEST_PKI_ORGANIZATION })),
      rdn('2.5.4.3', new asn1js.Utf8String({ value: cn })),
    ],
  })
  return new pkijs.RelativeDistinguishedNames({ schema: asn1js.fromBER(seq.toBER()).result })
}

async function makeCert(opts: {
  subject: string
  issuer: string
  publicKey: CryptoKey
  signingKey: CryptoKey
  serial: number
  ca: boolean
  days: number
  crlUrl?: string
}) {
  const cert = new pkijs.Certificate()
  cert.version = 2
  cert.serialNumber = new asn1js.Integer({ value: opts.serial })
  cert.subject = name(opts.subject)
  cert.issuer = name(opts.issuer)
  cert.notBefore.value = new Date(Date.now() - 24 * 3600_000)
  cert.notAfter.value = new Date(Date.now() + opts.days * 24 * 3600_000)
  if (opts.ca) {
    const bc = new pkijs.BasicConstraints({ cA: true, pathLenConstraint: 0 })
    cert.extensions = [new pkijs.Extension({ extnID: '2.5.29.19', critical: true, extnValue: bc.toSchema().toBER(false), parsedValue: bc })]
  }
  if (opts.crlUrl) {
    // punctul de distribuție al CRL-ului, ca la CSCA-urile reale (de aici îl descarcă `npm run crl`)
    const cdp = new pkijs.CRLDistributionPoints({
      distributionPoints: [new pkijs.DistributionPoint({ distributionPoint: [new pkijs.GeneralName({ type: 6, value: opts.crlUrl })] })],
    })
    cert.extensions = [
      ...(cert.extensions ?? []),
      new pkijs.Extension({ extnID: '2.5.29.31', critical: false, extnValue: cdp.toSchema().toBER(false), parsedValue: cdp }),
    ]
  }
  await cert.subjectPublicKeyInfo.importKey(opts.publicKey)
  await cert.sign(opts.signingKey, 'SHA-256')
  return cert
}

const toPem = (der: ArrayBuffer, label: string) =>
  `-----BEGIN ${label}-----\n${Buffer.from(der)
    .toString('base64')
    .match(/.{1,64}/g)!
    .join('\n')}\n-----END ${label}-----\n`

/** `crlUrl`: punctul de distribuție al CRL-ului, pus în certificatul CSCA (extensia CRL Distribution Points). */
export async function createTestPki({ crlUrl }: { crlUrl?: string } = {}): Promise<TestPki> {
  const csca = await webcrypto.subtle.generateKey(EC, true, ['sign', 'verify'])
  const dsc = await webcrypto.subtle.generateKey(EC, true, ['sign', 'verify'])
  const cscaCert = await makeCert({
    subject: 'CSCA TEST',
    issuer: 'CSCA TEST',
    publicKey: csca.publicKey,
    signingKey: csca.privateKey,
    serial: 1,
    ca: true,
    days: 3650,
    crlUrl,
  })
  const dscCert = await makeCert({
    subject: 'Document Signer TEST',
    issuer: 'CSCA TEST',
    publicKey: dsc.publicKey,
    signingKey: csca.privateKey,
    serial: 2,
    ca: false,
    days: 1095,
  })
  return {
    cscaCertPem: toPem(cscaCert.toSchema().toBER(), 'CERTIFICATE'),
    dscCertDer: new Uint8Array(dscCert.toSchema().toBER()),
    dscPrivateKey: dsc.privateKey,
    cscaPrivateKey: csca.privateKey,
  }
}

function cscaKey(pki: TestPki): CryptoKey {
  if (!pki.cscaPrivateKey) throw new Error('cheia CSCA-ului de test nu e în memorie (PKI citit de pe disc)')
  return pki.cscaPrivateKey
}

/** Un alt Document Signer, emis de același CSCA de test, cu numărul de serie dat: PKI-ul întors semnează cu el. */
export async function issueTestDsc(pki: TestPki, serial: number): Promise<TestPki> {
  const dsc = await webcrypto.subtle.generateKey(EC, true, ['sign', 'verify'])
  const cert = await makeCert({
    subject: `Document Signer TEST ${serial}`,
    issuer: 'CSCA TEST',
    publicKey: dsc.publicKey,
    signingKey: cscaKey(pki),
    serial,
    ca: false,
    days: 1095,
  })
  return { ...pki, dscCertDer: new Uint8Array(cert.toSchema().toBER()), dscPrivateKey: dsc.privateKey }
}

/** Numărul de serie al DSC-ului cu care semnează PKI-ul (pentru a-l pune într-un CRL). */
export function testDscSerial(pki: TestPki): number {
  return new pkijs.Certificate({ schema: asn1js.fromBER(pki.dscCertDer.slice().buffer).result }).serialNumber.valueBlock.valueDec
}

/**
 * Un CRL al CSCA-ului de test (DER), semnat cu cheia lui: numerele de serie revocate, data emiterii, valabilitatea
 * (nextUpdate) și numărul CRL-ului. Ca la CRL-urile reale, lista goală nu are câmpul revokedCertificates.
 */
export async function issueTestCrl(
  pki: TestPki,
  {
    revoked = [],
    thisUpdate = new Date(Date.now() - 3600_000),
    days = 30,
    number = 1,
  }: { revoked?: number[]; thisUpdate?: Date; days?: number; number?: number } = {},
): Promise<Uint8Array> {
  const crl = new pkijs.CertificateRevocationList()
  crl.version = 1
  crl.issuer = name('CSCA TEST')
  crl.thisUpdate = new pkijs.Time({ type: 0, value: thisUpdate })
  crl.nextUpdate = new pkijs.Time({ type: 0, value: new Date(thisUpdate.getTime() + days * 24 * 3600_000) })
  if (revoked.length) {
    crl.revokedCertificates = revoked.map(
      (serial) =>
        new pkijs.RevokedCertificate({
          userCertificate: new asn1js.Integer({ value: serial }),
          revocationDate: new pkijs.Time({ type: 0, value: thisUpdate }),
        }),
    )
  }
  crl.crlExtensions = new pkijs.Extensions({
    extensions: [new pkijs.Extension({ extnID: '2.5.29.20', critical: false, extnValue: new asn1js.Integer({ value: number }).toBER(false) })],
  })
  await crl.sign(cscaKey(pki), 'SHA-256')
  return new Uint8Array(crl.toSchema(true).toBER())
}

/** Scrie certificatul CSCA în `<dir>/csca/` (de pus în CSCA_DIR) și cheia DSC în `<dir>/test-dsc.json`. */
export async function saveTestPki(pki: TestPki, dir: string) {
  await mkdir(join(dir, 'csca'), { recursive: true })
  await writeFile(join(dir, 'csca', 'test-csca.pem'), pki.cscaCertPem)
  const pkcs8 = await webcrypto.subtle.exportKey('pkcs8', pki.dscPrivateKey)
  await writeFile(
    join(dir, 'test-dsc.json'),
    JSON.stringify(
      { cscaCertPem: pki.cscaCertPem, dscCertDer: Buffer.from(pki.dscCertDer).toString('base64'), dscPrivateKeyPkcs8: Buffer.from(pkcs8).toString('base64') },
      null,
      2,
    ),
    { mode: 0o600 },
  )
}

export async function loadTestPki(dir: string): Promise<TestPki> {
  const data = JSON.parse(await readFile(join(dir, 'test-dsc.json'), 'utf8'))
  return {
    cscaCertPem: data.cscaCertPem,
    dscCertDer: new Uint8Array(Buffer.from(data.dscCertDer, 'base64')),
    dscPrivateKey: await webcrypto.subtle.importKey('pkcs8', Buffer.from(data.dscPrivateKeyPkcs8, 'base64'), EC, false, ['sign']),
  }
}

function wrapSod(contentInfo: ArrayBuffer): Uint8Array {
  const body = new Uint8Array(contentInfo)
  const n = body.length
  const len = n < 0x80 ? [n] : n < 0x100 ? [0x81, n] : [0x82, n >> 8, n & 0xff]
  return new Uint8Array([0x77, ...len, ...body])
}

/** SOD semnat de DSC-ul de test pentru grupurile de date date (număr → conținut). */
export async function issueSod(pki: TestPki, dataGroups: Record<number, Uint8Array>): Promise<Uint8Array> {
  const groups: asn1js.Sequence[] = []
  for (const [num, content] of Object.entries(dataGroups)) {
    const hash = await webcrypto.subtle.digest('SHA-256', content as Uint8Array<ArrayBuffer>)
    groups.push(new asn1js.Sequence({ value: [new asn1js.Integer({ value: Number(num) }), new asn1js.OctetString({ valueHex: hash })] }))
  }
  const lds = new asn1js.Sequence({
    value: [
      new asn1js.Integer({ value: 0 }),
      new asn1js.Sequence({ value: [new asn1js.ObjectIdentifier({ value: '2.16.840.1.101.3.4.2.1' })] }),
      new asn1js.Sequence({ value: groups }),
    ],
  })
  const content = lds.toBER()
  const parsed = asn1js.fromBER(pki.dscCertDer.slice().buffer)
  const dsc = new pkijs.Certificate({ schema: parsed.result })
  const signedData = new pkijs.SignedData({
    version: 3,
    encapContentInfo: new pkijs.EncapsulatedContentInfo({ eContentType: '2.23.136.1.1.1', eContent: new asn1js.OctetString({ valueHex: content }) }),
    signerInfos: [new pkijs.SignerInfo({ version: 1, sid: new pkijs.IssuerAndSerialNumber({ issuer: dsc.issuer, serialNumber: dsc.serialNumber }) })],
    certificates: [dsc],
  })
  const digest = await webcrypto.subtle.digest('SHA-256', content)
  signedData.signerInfos[0].signedAttrs = new pkijs.SignedAndUnsignedAttributes({
    type: 0,
    attributes: [
      new pkijs.Attribute({ type: '1.2.840.113549.1.9.3', values: [new asn1js.ObjectIdentifier({ value: '2.23.136.1.1.1' })] }),
      new pkijs.Attribute({ type: '1.2.840.113549.1.9.4', values: [new asn1js.OctetString({ valueHex: digest })] }),
    ],
  })
  await signedData.sign(pki.dscPrivateKey, 0, 'SHA-256')
  const ci = new pkijs.ContentInfo({ contentType: '1.2.840.113549.1.7.2', content: signedData.toSchema(true) })
  return wrapSod(ci.toSchema().toBER())
}

/** Un cip CEI simulat: DG1 cu MRZ-ul dat și SOD-ul semnat, ambele în base64, ca în cererea aplicației. */
export async function createTestChip(pki: TestPki, mrz: string): Promise<{ dg1: string; sod: string }> {
  const dg1 = dg1FromMrz(mrz)
  // DG2 (poza) nu se citește în aplicație; aici există doar ca SOD-ul să arate ca unul real
  const dg2 = new Uint8Array(64).fill(0x75)
  const sod = await issueSod(pki, { 1: dg1, 2: dg2 })
  return { dg1: bytesToBase64(dg1), sod: bytesToBase64(sod) }
}

/** Un fișier LDS: eticheta de un octet, lungimea (DER) și conținutul. */
export function ldsFile(tag: number, content: Uint8Array): Uint8Array {
  const n = content.length
  const len = n < 0x80 ? [n] : n < 0x100 ? [0x81, n] : [0x82, n >> 8, n & 0xff]
  return new Uint8Array([tag, ...len, ...content])
}

/** DG14 cu ActiveAuthenticationInfo (ecdsa-plain-SHA256) și cheia statică pentru Chip Authentication (id-PK-ECDH). */
function testDg14(caPublicKeySpki: Uint8Array): Uint8Array {
  const spki = asn1js.fromBER(caPublicKeySpki.slice().buffer).result
  const infos = new asn1js.Set({
    value: [
      new asn1js.Sequence({
        value: [
          new asn1js.ObjectIdentifier({ value: '2.23.136.1.1.5' }),
          new asn1js.Integer({ value: 1 }),
          new asn1js.ObjectIdentifier({ value: '0.4.0.127.0.7.1.1.4.1.3' }),
        ],
      }),
      new asn1js.Sequence({
        value: [new asn1js.ObjectIdentifier({ value: '0.4.0.127.0.7.2.2.3.2.2' }), new asn1js.Integer({ value: 2 })],
      }),
      new asn1js.Sequence({ value: [new asn1js.ObjectIdentifier({ value: '0.4.0.127.0.7.2.2.1.2' }), spki] }),
    ],
  })
  return ldsFile(0x6e, new Uint8Array(infos.toBER()))
}

export interface TestChipWithKeys {
  dg1: string
  sod: string
  /** Dovezile pe care le-ar trimite telefonul după citire, cu o semnătură validă a cipului. */
  chip: ChipEvidence
  /** Semnătura cipului (Active Authentication) peste o provocare oarecare. */
  signChallenge(challenge: Uint8Array): Uint8Array
}

/**
 * Un cip simulat cu protecție anti-clonare: DG15 (cheia EC pentru Active Authentication) și DG14
 * (cheia pentru Chip Authentication), amândouă cu hash-ul în SOD, ca pe documentele reale.
 */
export async function createTestChipWithKeys(pki: TestPki, mrz: string): Promise<TestChipWithKeys> {
  const dg1 = dg1FromMrz(mrz)
  const aa = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const ca = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const dg15 = ldsFile(0x6f, new Uint8Array(aa.publicKey.export({ format: 'der', type: 'spki' })))
  const dg14 = testDg14(new Uint8Array(ca.publicKey.export({ format: 'der', type: 'spki' })))
  const sod = await issueSod(pki, { 1: dg1, 2: new Uint8Array(64).fill(0x75), 14: dg14, 15: dg15 })
  const signChallenge = (challenge: Uint8Array) => new Uint8Array(cryptoSign('sha256', challenge, { key: aa.privateKey, dsaEncoding: 'ieee-p1363' }))
  const challenge = new Uint8Array(randomBytes(8))
  return {
    dg1: bytesToBase64(dg1),
    sod: bytesToBase64(sod),
    chip: {
      dataGroups: [1, 2, 14, 15],
      pace: 'PACE-ECDH-GM-AES-CBC-CMAC-128',
      chipAuthentication: 'ok',
      caProtocol: '0.4.0.127.0.7.2.2.3.2.2',
      activeAuthentication: 'done',
      dg14: bytesToBase64(dg14),
      dg15: bytesToBase64(dg15),
      aaChallenge: bytesToBase64(challenge),
      aaSignature: bytesToBase64(signChallenge(challenge)),
    },
    signChallenge,
  }
}
