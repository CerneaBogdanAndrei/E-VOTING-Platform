// O autoritate de marcare a timpului de test (RFC 3161), pentru testele automate: CI-ul nu depinde de internet
// și nici de FreeTSA. Are propriul certificat rădăcină (dat verificatorului ca rădăcină de încredere) și un
// certificat TSA emis de el, cu scopul „timeStamping”. Răspunde exact ca o autoritate reală: TimeStampResp cu
// un TimeStampToken (CMS SignedData, cu atributele semnate content-type, message-digest și signing-certificate-v2).
// Nu are nicio valoare în afara testelor: rădăcina ei nu e de încredere nicăieri altundeva.

import * as asn1js from 'asn1js'
import * as pkijs from 'pkijs'

const EC = { name: 'ECDSA', namedCurve: 'P-256' } as const
const OID = {
  signedData: '1.2.840.113549.1.7.2',
  tstInfo: '1.2.840.113549.1.9.16.1.4',
  contentType: '1.2.840.113549.1.9.3',
  messageDigest: '1.2.840.113549.1.9.4',
  signingCertificateV2: '1.2.840.113549.1.9.16.2.47',
  timeStamping: '1.3.6.1.5.5.7.3.8',
  policy: '1.3.6.1.4.1.55555.1.1',
}

export interface TestTsa {
  /** Certificatul rădăcină, PEM: rădăcina de încredere pentru verificator în teste. */
  rootPem: string
  /** Răspunsul la o cerere RFC 3161 (DER), cu ora dată sau cea curentă. */
  respond(request: Uint8Array, options?: { genTime?: Date }): Promise<Uint8Array>
}

const subtle = () => globalThis.crypto.subtle
// o copie proprie: la un Buffer din Node, `slice()` nu copiază, iar `.buffer` ar fi tot bazinul de memorie partajat
const buffer = (b: Uint8Array) => Uint8Array.from(b).buffer as ArrayBuffer

/**
 * Numele unui certificat, câte un atribut în fiecare RDN (ca la autoritățile reale). Construit direct din DER: pkijs pune
 * altfel toate atributele într-un singur SET, neordonat, pe care un parser strict (de exemplu `cryptography` din Python,
 * în verificatorul independent) îl refuză, pentru că nu e DER.
 */
function name(cn: string) {
  const attributes = [
    new pkijs.AttributeTypeAndValue({ type: '2.5.4.6', value: new asn1js.PrintableString({ value: 'RO' }) }),
    new pkijs.AttributeTypeAndValue({ type: '2.5.4.10', value: new asn1js.Utf8String({ value: 'Autoritate de timp (TEST)' }) }),
    new pkijs.AttributeTypeAndValue({ type: '2.5.4.3', value: new asn1js.Utf8String({ value: cn }) }),
  ]
  const der = new asn1js.Sequence({ value: attributes.map((a) => new asn1js.Set({ value: [a.toSchema()] })) }).toBER(false)
  return new pkijs.RelativeDistinguishedNames({ schema: asn1js.fromBER(der).result })
}

async function certificate(opts: { subject: string; issuer: string; publicKey: CryptoKey; signingKey: CryptoKey; serial: number; ca: boolean }) {
  const cert = new pkijs.Certificate()
  cert.version = 2
  cert.serialNumber = new asn1js.Integer({ value: opts.serial })
  cert.subject = name(opts.subject)
  cert.issuer = name(opts.issuer)
  // valabil de la o dată fixă din trecut: testele folosesc și ore semnate fixe (de exemplu 16 decembrie 2026), care
  // trebuie să cadă în perioada de valabilitate oricând rulează (un început relativ la „acum” le făcea să pice a doua zi)
  cert.notBefore.value = new Date('2020-01-01T00:00:00Z')
  cert.notAfter.value = new Date(Date.now() + 3650 * 24 * 3600_000)
  const extensions: pkijs.Extension[] = []
  const basic = new pkijs.BasicConstraints({ cA: opts.ca })
  extensions.push(new pkijs.Extension({ extnID: '2.5.29.19', critical: true, extnValue: basic.toSchema().toBER(false), parsedValue: basic }))
  if (!opts.ca) {
    const eku = new pkijs.ExtKeyUsage({ keyPurposes: [OID.timeStamping] })
    extensions.push(new pkijs.Extension({ extnID: '2.5.29.37', critical: true, extnValue: eku.toSchema().toBER(false), parsedValue: eku }))
  }
  cert.extensions = extensions
  await cert.subjectPublicKeyInfo.importKey(opts.publicKey)
  await cert.sign(opts.signingKey, 'SHA-256')
  return cert
}

const toPem = (der: ArrayBuffer) => {
  const b64 = btoa(String.fromCharCode(...new Uint8Array(der)))
  return `-----BEGIN CERTIFICATE-----\n${b64.match(/.{1,64}/g)!.join('\n')}\n-----END CERTIFICATE-----\n`
}

export async function createTestTsa(): Promise<TestTsa> {
  pkijs.setEngine('evoting', new pkijs.CryptoEngine({ name: 'evoting', crypto: globalThis.crypto }))
  const rootKeys = await subtle().generateKey(EC, true, ['sign', 'verify'])
  const tsaKeys = await subtle().generateKey(EC, true, ['sign', 'verify'])
  const root = await certificate({
    subject: 'Radacina TSA TEST',
    issuer: 'Radacina TSA TEST',
    publicKey: rootKeys.publicKey,
    signingKey: rootKeys.privateKey,
    serial: 1,
    ca: true,
  })
  const tsa = await certificate({
    subject: 'TSA TEST',
    issuer: 'Radacina TSA TEST',
    publicKey: tsaKeys.publicKey,
    signingKey: rootKeys.privateKey,
    serial: 2,
    ca: false,
  })
  const tsaDer = tsa.toSchema().toBER(false)
  const tsaCertHash = await subtle().digest('SHA-256', tsaDer)
  let serial = 1000

  return {
    rootPem: toPem(root.toSchema().toBER(false)),
    async respond(request, options = {}) {
      const asn = asn1js.fromBER(buffer(request))
      if (asn.offset === -1) throw new Error('Cererea nu e ASN.1')
      const req = new pkijs.TimeStampReq({ schema: asn.result })
      const tst = new pkijs.TSTInfo({
        version: 1,
        policy: OID.policy,
        messageImprint: req.messageImprint,
        serialNumber: new asn1js.Integer({ value: ++serial }),
        genTime: options.genTime ?? new Date(),
        ...(req.nonce ? { nonce: req.nonce } : {}),
      })
      const tstDer = tst.toSchema().toBER(false)
      const digest = await subtle().digest('SHA-256', tstDer)
      // ESSCertIDv2 { certHash } (algoritmul implicit SHA-256), în SigningCertificateV2 { certs }
      const signingCertificate = new asn1js.Sequence({
        value: [new asn1js.Sequence({ value: [new asn1js.Sequence({ value: [new asn1js.OctetString({ valueHex: tsaCertHash })] })] })],
      })
      const signedData = new pkijs.SignedData({
        version: 3,
        encapContentInfo: new pkijs.EncapsulatedContentInfo({ eContentType: OID.tstInfo, eContent: new asn1js.OctetString({ valueHex: tstDer }) }),
        signerInfos: [
          new pkijs.SignerInfo({
            version: 1,
            sid: new pkijs.IssuerAndSerialNumber({ issuer: tsa.issuer, serialNumber: tsa.serialNumber }),
            signedAttrs: new pkijs.SignedAndUnsignedAttributes({
              type: 0,
              attributes: [
                new pkijs.Attribute({ type: OID.contentType, values: [new asn1js.ObjectIdentifier({ value: OID.tstInfo })] }),
                new pkijs.Attribute({ type: OID.messageDigest, values: [new asn1js.OctetString({ valueHex: digest })] }),
                new pkijs.Attribute({ type: OID.signingCertificateV2, values: [signingCertificate] }),
              ],
            }),
          }),
        ],
        certificates: [tsa],
      })
      await signedData.sign(tsaKeys.privateKey, 0, 'SHA-256')
      const token = new pkijs.ContentInfo({ contentType: OID.signedData, content: signedData.toSchema(true) })
      const resp = new pkijs.TimeStampResp({ status: new pkijs.PKIStatusInfo({ status: 0 }), timeStampToken: token })
      return new Uint8Array(resp.toSchema().toBER(false))
    },
  }
}
