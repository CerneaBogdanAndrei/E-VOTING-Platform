// CSCA Master List (ICAO 9303, partea 12): un CMS SignedData cu certificatele CSCA ale mai multor state,
// semnat de un „Master List Signer” emis de CSCA-ul statului care publică lista. Din lista publică a
// Germaniei (BSI) se iau certificatele CSCA ale României, după ce semnătura listei se verifică până la
// CSCA-ul german. Cu ele, serverul verifică cipurile cărților electronice de identitate (CEI) reale.

import { createHash, X509Certificate } from 'node:crypto'
import * as asn1js from 'asn1js'
import * as pkijs from 'pkijs'
import { attribute, HASHES, octetStringBytes, toBuffer, verifyCmsSignature } from './passive-auth.js'

export const OID_CSCA_MASTER_LIST = '2.23.136.1.1.2'
/** O listă are sute de certificate, deci zeci de mii de noduri ASN.1 (asn1js oprește implicit la 10 000). */
const LIST_LIMITS = { maxNodes: 2_000_000 }
const OID_SIGNED_DATA = '1.2.840.113549.1.7.2'
const OID_MESSAGE_DIGEST = '1.2.840.113549.1.9.4'
const OID_CONTENT_TYPE = '1.2.840.113549.1.9.3'

export interface MasterList {
  /** Certificatul care a semnat lista (verificat până la o rădăcină de încredere). */
  signer: X509Certificate
  /** Rădăcina care l-a emis pe semnatar. */
  root: X509Certificate
  certificates: X509Certificate[]
}

/** Țara din subiectul certificatului (C=RO). */
export function countryOf(cert: X509Certificate): string | null {
  const line = cert.subject.split('\n').find((l) => l.startsWith('C='))
  return line ? line.slice(2).toUpperCase() : null
}

export const fingerprint256 = (cert: X509Certificate) => createHash('sha256').update(cert.raw).digest('hex')

/**
 * Citește și verifică lista: conținutul e o CscaMasterList, atributele semnate corespund conținutului,
 * semnătura e validă, iar semnatarul e emis și semnat de una dintre rădăcinile date (și valabil acum).
 */
export function readMasterList(der: Uint8Array, roots: X509Certificate[], now = new Date()): MasterList {
  const parsed = asn1js.fromBER(toBuffer(der), LIST_LIMITS)
  if (parsed.offset === -1) throw new Error('lista nu e ASN.1 valid')
  const contentInfo = new pkijs.ContentInfo({ schema: parsed.result })
  if (contentInfo.contentType !== OID_SIGNED_DATA) throw new Error('lista nu e un CMS SignedData')
  const signedData = new pkijs.SignedData({ schema: contentInfo.content })
  if (signedData.encapContentInfo.eContentType !== OID_CSCA_MASTER_LIST) throw new Error('conținutul semnat nu e o CSCA Master List')
  const eContent = signedData.encapContentInfo.eContent
  if (!eContent) throw new Error('lista nu are conținut')
  const content = octetStringBytes(eContent)

  // CscaMasterList ::= SEQUENCE { version INTEGER, certList SET OF Certificate }
  const list = asn1js.fromBER(content, LIST_LIMITS)
  if (list.offset === -1) throw new Error('CscaMasterList nu e ASN.1 valid')
  const [, set] = (list.result as asn1js.Sequence).valueBlock.value as [asn1js.Integer, asn1js.Set]
  const certificates = (set.valueBlock.value as asn1js.Sequence[]).map((c) => new X509Certificate(toBuffer(c.toBER())))

  if (signedData.signerInfos.length !== 1) throw new Error('lista trebuie să aibă exact un semnatar')
  const signerInfo = signedData.signerInfos[0]
  if (!signerInfo.signedAttrs) throw new Error('lipsesc atributele semnate')
  const digest = HASHES[signerInfo.digestAlgorithm.algorithmId]
  if (!digest) throw new Error('algoritmul de rezumat al semnatarului e necunoscut')
  const md = attribute(signerInfo, OID_MESSAGE_DIGEST) as asn1js.OctetString | undefined
  if (!md || !createHash(digest).update(content).digest().equals(toBuffer(md.valueBlock.valueHexView))) {
    throw new Error('atributul messageDigest nu corespunde listei (conținut modificat)')
  }
  const ct = attribute(signerInfo, OID_CONTENT_TYPE) as asn1js.ObjectIdentifier | undefined
  if (!ct || ct.valueBlock.toString() !== OID_CSCA_MASTER_LIST) throw new Error('atributul contentType lipsește sau e greșit')

  const certs = (signedData.certificates ?? []).filter((c): c is pkijs.Certificate => c instanceof pkijs.Certificate)
  const sid = signerInfo.sid
  const signerPki =
    sid instanceof pkijs.IssuerAndSerialNumber ? certs.find((c) => c.serialNumber.isEqual(sid.serialNumber) && c.issuer.isEqual(sid.issuer)) : certs[0]
  if (!signerPki) throw new Error('certificatul semnatarului lipsește din listă')
  const signer = new X509Certificate(toBuffer(signerPki.toSchema().toBER()))
  const attrs = Buffer.from(toBuffer(signerInfo.signedAttrs.encodedValue))
  attrs[0] = 0x31
  if (!verifyCmsSignature(signerInfo, signer.publicKey, attrs)) throw new Error('semnătura listei nu e validă')

  const root = roots.find((r) => signer.checkIssued(r) && signer.verify(r.publicKey))
  if (!root) throw new Error('semnatarul listei nu e emis de rădăcina de încredere dată')
  if (new Date(signer.validTo) < now) throw new Error('certificatul semnatarului listei a expirat')
  return { signer, root, certificates }
}

/** Certificatul în PEM, cu un antet care spune ce e și de unde vine (pentru fișierele din csca/). */
export function describedPem(cert: X509Certificate, source: string): string {
  return [
    `# ${cert.subject.replace(/\n/g, ', ')}`,
    `# valabil: ${new Date(cert.validFrom).toISOString().slice(0, 10)} – ${new Date(cert.validTo).toISOString().slice(0, 10)}`,
    `# SHA-256: ${fingerprint256(cert)}`,
    `# sursa: ${source}`,
    cert.toString().trim(),
    '',
  ].join('\n')
}
