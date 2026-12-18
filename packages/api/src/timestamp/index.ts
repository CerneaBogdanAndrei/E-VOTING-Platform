// Marca de timp RFC 3161 pe registru (protocolul 2). La închiderea votului, serverul cere unei autorități de marcare a
// timpului (TSA, implicit FreeTSA) să semneze amprenta registrului de atunci (`boardTimestampImprint` din
// @evoting/crypto); răspunsul (TimeStampToken: CMS SignedData cu TSTInfo) intră în pachetul de audit. Verificatorul
// public reface amprenta din registrul publicat și verifică semnătura autorității până la un certificat rădăcină de
// încredere: așa, registrul de la închidere nu mai poate fi rescris fără să se vadă, nici de cine administrează serverul.
//
// Modulul e separat de @evoting/api (`@evoting/api/timestamp`), pentru că aduce pkijs și asn1js: îl folosesc serverul,
// site-ul și CLI-urile, nu și aplicația mobilă.

import * as asn1js from 'asn1js'
import * as pkijs from 'pkijs'
import type { BoardTimestamp, TimestampCheck, TimestampVerifier } from '@evoting/crypto'
import { base64ToBytes, bytesToBase64 } from '../identity/dg1.js'
import { FREETSA_ROOT_PEM } from './roots.js'

export { FREETSA_ROOT_PEM }

/** Autoritatea folosită implicit de server (TSA_URL o schimbă). */
export const DEFAULT_TSA_URL = 'https://freetsa.org/tsr'

const OID = {
  sha256: '2.16.840.1.101.3.4.2.1',
  signedData: '1.2.840.113549.1.7.2',
  tstInfo: '1.2.840.113549.1.9.16.1.4',
  extKeyUsage: '2.5.29.37',
  timeStamping: '1.3.6.1.5.5.7.3.8',
}

let engineReady = false
/** pkijs lucrează cu WebCrypto (Node 20+ și browsere). */
function initWebCrypto() {
  if (engineReady) return
  const crypto = globalThis.crypto
  if (!crypto?.subtle) throw new Error('Marca de timp are nevoie de WebCrypto')
  pkijs.setEngine('evoting', new pkijs.CryptoEngine({ name: 'evoting', crypto }))
  engineReady = true
}

const hexToBytes = (hex: string) => {
  if (!/^[0-9a-f]*$/i.test(hex) || hex.length % 2) throw new Error('Amprenta nu e hex')
  return Uint8Array.from(hex.match(/../g) ?? [], (b) => parseInt(b, 16))
}
const bytesToHex = (b: ArrayBuffer | Uint8Array) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('')
// o copie proprie: la un Buffer din Node, `slice()` nu copiază, iar `.buffer` ar fi tot bazinul de memorie partajat
const buffer = (b: Uint8Array) => Uint8Array.from(b).buffer as ArrayBuffer

function fromBer<T>(der: Uint8Array, make: (schema: asn1js.AsnType) => T, what: string): T {
  const asn = asn1js.fromBER(buffer(der))
  if (asn.offset === -1) throw new Error(`${what}: ASN.1 invalid`)
  return make(asn.result)
}

export function pemToDer(pem: string): Uint8Array {
  const body = pem.replace(/-----(BEGIN|END) [A-Z ]+-----/g, '').replace(/\s+/g, '')
  return base64ToBytes(body)
}

export const certificateFromPem = (pem: string) => fromBer(pemToDer(pem), (schema) => new pkijs.Certificate({ schema }), 'Certificatul')

/** Cererea RFC 3161 pentru o amprentă SHA-256 (hex), cu un nonce aleator și certificatul TSA cerut în răspuns. */
export function buildTimestampRequest(imprintHex: string, nonce = globalThis.crypto.getRandomValues(new Uint8Array(8))): Uint8Array {
  // primul bit 0: nonce-ul e un INTEGER pozitiv
  nonce[0] &= 0x7f
  const req = new pkijs.TimeStampReq({
    version: 1,
    messageImprint: new pkijs.MessageImprint({
      hashAlgorithm: new pkijs.AlgorithmIdentifier({ algorithmId: OID.sha256 }),
      hashedMessage: new asn1js.OctetString({ valueHex: buffer(hexToBytes(imprintHex)) }),
    }),
    nonce: new asn1js.Integer({ valueHex: buffer(nonce) }),
    certReq: true,
  })
  return new Uint8Array(req.toSchema().toBER(false))
}

export interface ParsedToken {
  signedData: pkijs.SignedData
  tstInfo: pkijs.TSTInfo
  imprint: string
  genTime: Date
  nonce: string | null
}

/** Despachetează TimeStampToken-ul (ContentInfo cu SignedData, conținutul fiind TSTInfo). */
export function parseTimestampToken(token: Uint8Array): ParsedToken {
  const info = fromBer(token, (schema) => new pkijs.ContentInfo({ schema }), 'Marca de timp')
  if (info.contentType !== OID.signedData) throw new Error('Marca de timp nu e un CMS SignedData')
  const signedData = new pkijs.SignedData({ schema: info.content })
  if (signedData.encapContentInfo.eContentType !== OID.tstInfo) throw new Error('Conținutul semnat nu e un TSTInfo (RFC 3161)')
  const content = signedData.encapContentInfo.eContent
  if (!content) throw new Error('Marca de timp nu conține TSTInfo')
  const tstInfo = fromBer(new Uint8Array(content.getValue()), (schema) => new pkijs.TSTInfo({ schema }), 'TSTInfo')
  if (tstInfo.messageImprint.hashAlgorithm.algorithmId !== OID.sha256) throw new Error('Marca de timp nu folosește SHA-256')
  return {
    signedData,
    tstInfo,
    imprint: bytesToHex(tstInfo.messageImprint.hashedMessage.valueBlock.valueHexView),
    genTime: tstInfo.genTime,
    nonce: tstInfo.nonce ? bytesToHex(tstInfo.nonce.valueBlock.valueHexView) : null,
  }
}

/** Răspunsul TSA (TimeStampResp): starea și token-ul. */
export function parseTimestampResponse(der: Uint8Array): Uint8Array {
  const resp = fromBer(der, (schema) => new pkijs.TimeStampResp({ schema }), 'Răspunsul autorității de timp')
  const status = resp.status.status
  if (status !== 0 && status !== 1) throw new Error(`Autoritatea de timp a refuzat cererea (starea ${status})`)
  if (!resp.timeStampToken) throw new Error('Răspunsul autorității de timp nu conține marca')
  return new Uint8Array(resp.timeStampToken.toSchema().toBER(false))
}

/**
 * Cere o marcă de timp pentru amprenta dată. Verifică răspunsul înainte să-l întoarcă: că e chiar amprenta cerută
 * și nonce-ul cererii. Întoarce token-ul (DER, base64) și ora semnată de autoritate.
 */
export async function requestTimestamp(
  tsaUrl: string,
  imprintHex: string,
  { timeoutMs = 20_000, fetchImpl = fetch }: { timeoutMs?: number; fetchImpl?: typeof fetch } = {},
): Promise<{ token: string; genTime: string }> {
  initWebCrypto()
  const nonce = globalThis.crypto.getRandomValues(new Uint8Array(8))
  const request = buildTimestampRequest(imprintHex, nonce)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  let res: Response
  try {
    res = await fetchImpl(tsaUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/timestamp-query' },
      body: buffer(request),
      signal: controller.signal,
    })
  } finally {
    clearTimeout(timer)
  }
  if (!res.ok) throw new Error(`Autoritatea de timp a răspuns cu ${res.status}`)
  const token = parseTimestampResponse(new Uint8Array(await res.arrayBuffer()))
  const parsed = parseTimestampToken(token)
  if (parsed.imprint !== imprintHex.toLowerCase()) throw new Error('Autoritatea de timp a semnat altă amprentă decât cea cerută')
  // INTEGER: zerourile de la început pot lipsi, deci se compară valorile
  if (parsed.nonce === null || BigInt(`0x${parsed.nonce}`) !== BigInt(`0x${bytesToHex(nonce)}`)) {
    throw new Error('Nonce-ul din marca de timp nu e cel din cerere')
  }
  return { token: bytesToBase64(token), genTime: parsed.genTime.toISOString() }
}

const commonName = (cert: pkijs.Certificate) => String(cert.subject.typesAndValues.find((t) => t.type === '2.5.4.3')?.value.valueBlock.value ?? 'necunoscut')

function hasTimestampingUsage(cert: pkijs.Certificate): boolean {
  const ext = cert.extensions?.find((e) => e.extnID === OID.extKeyUsage)
  if (!ext) return false
  const usage = ext.parsedValue as pkijs.ExtKeyUsage | undefined
  return !!usage?.keyPurposes?.includes(OID.timeStamping)
}

/**
 * Verifică o marcă de timp: amprenta semnată e chiar SHA-256(`statement`), semnătura CMS e validă, iar certificatul
 * care a semnat (cu scopul „timeStamping”) se leagă de unul dintre certificatele rădăcină de încredere.
 */
export async function verifyTimestampToken(
  tokenB64: string,
  statement: Uint8Array,
  roots: readonly string[] = [FREETSA_ROOT_PEM],
): Promise<TimestampCheck & { genTime?: string; tsa?: string }> {
  initWebCrypto()
  const problems: string[] = []
  const details: string[] = []
  const imprintHex = bytesToHex(await globalThis.crypto.subtle.digest('SHA-256', buffer(statement)))
  let parsed: ParsedToken
  try {
    parsed = parseTimestampToken(base64ToBytes(tokenB64))
  } catch (err) {
    return { ok: false, details, problems: [`Marca de timp nu se poate citi: ${err instanceof Error ? err.message : String(err)}`] }
  }
  if (parsed.imprint !== imprintHex.toLowerCase()) problems.push('Autoritatea de timp a semnat altă amprentă decât cea a registrului publicat')
  const trusted = roots.map(certificateFromPem)
  let signer: pkijs.Certificate | null = null
  try {
    // pkijs reface și el amprenta din declarație (TSTInfo.verify), apoi semnătura și lanțul certificatelor
    const result = await parsed.signedData.verify({
      signer: 0,
      data: buffer(statement),
      checkChain: true,
      trustedCerts: trusted,
      checkDate: parsed.genTime,
      extendedMode: true,
    })
    signer = result.signerCertificate ?? null
    if (!result.signatureVerified) problems.push('Semnătura autorității de timp nu e validă')
    if (!result.signerCertificateVerified) problems.push('Certificatul autorității de timp nu se leagă de o rădăcină de încredere')
  } catch (err) {
    const e = err as { message?: string; signerCertificate?: pkijs.Certificate | null }
    signer = e.signerCertificate ?? null
    problems.push(`Semnătura autorității de timp nu trece: ${e.message ?? String(err)}`)
  }
  if (signer && !hasTimestampingUsage(signer)) problems.push('Certificatul care a semnat nu are scopul „timeStamping”')
  if (problems.length === 0) {
    details.push(
      `Semnată de autoritatea de timp ${signer ? commonName(signer) : ''} la ${parsed.genTime.toISOString()}; certificatul ei se leagă de o rădăcină de încredere`,
    )
    details.push('Amprenta semnată e exact cea a registrului publicat la închidere')
  }
  return { ok: problems.length === 0, details, problems, genTime: parsed.genTime.toISOString(), tsa: signer ? commonName(signer) : undefined }
}

/** Funcția pentru verificatorul public (`verifyElection(bundle, { timestamp })`), cu rădăcinile de încredere date. */
export function createTimestampVerifier(roots: readonly string[] = [FREETSA_ROOT_PEM]): TimestampVerifier {
  return async (ts: BoardTimestamp, statement: Uint8Array) => {
    const check = await verifyTimestampToken(ts.token, statement, roots)
    if (check.genTime && Date.parse(check.genTime) !== Date.parse(ts.genTime)) {
      check.problems.push('Ora publicată diferă de cea semnată de autoritatea de timp')
      check.ok = false
    }
    return check
  }
}
