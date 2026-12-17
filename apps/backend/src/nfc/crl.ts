// Listele de revocare (CRL, RFC 5280; ICAO 9303, partea 12). Fiecare stat își publică CRL-ul, semnat de CSCA-ul lui:
// lista numerelor de serie ale certificatelor revocate (Document Signer-ii compromiși sau scoși din uz, uneori și
// certificate CSCA vechi). Passive Authentication consultă CRL-ul emitentului: un cip semnat de un DSC revocat e
// respins explicit, chiar dacă semnătura lui e corectă matematic.
//
// Un CRL e de încredere doar dacă e semnat de un CSCA din lista de încredere cu același nume de emitent. Cu o rotire
// a cheilor, statul semnează CRL-ul cu cheia curentă, iar lista acoperă certificatele emise sub acel nume (cu oricare
// cheie), de aceea se acceptă semnătura oricărui CSCA de încredere cu numele emitentului.

import { createHash, X509Certificate } from 'node:crypto'
import { mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import * as asn1js from 'asn1js'
import * as pkijs from 'pkijs'
import { toBuffer, verifySignatureAlgorithm } from './passive-auth.js'

export interface RevocationList {
  /** Numele emitentului, normalizat (pentru comparații). */
  issuer: string
  /** Numele emitentului, de afișat. */
  issuerText: string
  thisUpdate: Date
  /** Până când e valabil; după, CRL-ul e „vechi” (dar intrările lui rămân valabile: o revocare nu se anulează). */
  nextUpdate: Date | null
  /** Numărul de serie (hex, majuscule, fără zerouri la început) → data revocării. */
  revoked: Map<string, Date>
  /** Numărul CRL-ului (extensia cRLNumber), dacă există: la două CRL-uri ale aceluiași emitent, cel mai mare e cel nou. */
  number: bigint | null
  /** De unde a fost citit (fișierul sau adresa). */
  source: string
  /** SHA-256 al CRL-ului (DER). */
  sha256: string
  der: Buffer
  crl: pkijs.CertificateRevocationList
}

export type RevocationStatus =
  | { status: 'good'; crl: RevocationList; stale: boolean }
  | { status: 'revoked'; crl: RevocationList; revokedAt: Date }
  /** Niciun CRL valid (semnat de un CSCA de încredere) pentru emitentul certificatului. */
  | { status: 'unknown' }

const OID_CRL_NUMBER = '2.5.29.20'
const OID_CRL_DISTRIBUTION_POINTS = '2.5.29.31'

/** Numele X.500, normalizat: tipul și valoarea fiecărui atribut, cu litere mici (C=ro și C=RO sunt același stat). */
function normalizeName(name: pkijs.RelativeDistinguishedNames): string {
  return name.typesAndValues.map((tv) => `${tv.type}=${String((tv.value as asn1js.Utf8String).valueBlock?.value ?? '').trim()}`.toLowerCase()).join(',')
}

function displayName(name: pkijs.RelativeDistinguishedNames): string {
  const short: Record<string, string> = { '2.5.4.6': 'C', '2.5.4.10': 'O', '2.5.4.11': 'OU', '2.5.4.3': 'CN', '2.5.4.5': 'serialNumber' }
  return name.typesAndValues.map((tv) => `${short[tv.type] ?? tv.type}=${String((tv.value as asn1js.Utf8String).valueBlock?.value ?? '')}`).join(', ')
}

/** Numărul de serie ca hex cu majuscule, fără zerourile de la început (cum îl dă și X509Certificate.serialNumber). */
export function normalizeSerial(hex: string): string {
  return hex.toUpperCase().replace(/^0+(?=.)/, '')
}

const pkiCert = (cert: X509Certificate) => new pkijs.Certificate({ schema: asn1js.fromBER(toBuffer(cert.raw)).result })

/** Numele subiectului și al emitentului unui certificat, normalizate ca la CRL. */
export function certificateNames(cert: X509Certificate): { subject: string; issuer: string } {
  const c = pkiCert(cert)
  return { subject: normalizeName(c.subject), issuer: normalizeName(c.issuer) }
}

/** CRL-ul din DER sau PEM (`-----BEGIN X509 CRL-----`). */
export function parseCrl(data: Uint8Array, source: string): RevocationList {
  const buf = Buffer.from(data)
  const pem = buf.toString('latin1').match(/-----BEGIN X509 CRL-----([\s\S]+?)-----END X509 CRL-----/)
  const der = pem ? Buffer.from(pem[1].replace(/\s+/g, ''), 'base64') : buf
  const parsed = asn1js.fromBER(der)
  if (parsed.offset === -1) throw new Error(`${source}: CRL-ul nu e ASN.1 valid`)
  const crl = new pkijs.CertificateRevocationList({ schema: parsed.result })
  const revoked = new Map<string, Date>()
  for (const r of crl.revokedCertificates ?? []) {
    revoked.set(normalizeSerial(toBuffer(r.userCertificate.valueBlock.valueHexView).toString('hex')), r.revocationDate.value)
  }
  const numberExt = crl.crlExtensions?.extensions.find((e) => e.extnID === OID_CRL_NUMBER)
  let number: bigint | null = null
  if (numberExt) {
    const int = asn1js.fromBER(toBuffer(numberExt.extnValue.valueBlock.valueHexView)).result as asn1js.Integer
    number = BigInt(`0x${toBuffer(int.valueBlock.valueHexView).toString('hex') || '0'}`)
  }
  return {
    issuer: normalizeName(crl.issuer),
    issuerText: displayName(crl.issuer),
    thisUpdate: crl.thisUpdate.value,
    nextUpdate: crl.nextUpdate?.value ?? null,
    revoked,
    number,
    source,
    sha256: createHash('sha256').update(der).digest('hex'),
    der,
    crl,
  }
}

/** CRL-ul e semnat de acest certificat (același nume de emitent și semnătură validă cu cheia lui)? */
export function crlSignedBy(list: RevocationList, issuer: X509Certificate): boolean {
  if (certificateNames(issuer).subject !== list.issuer) return false
  try {
    return verifySignatureAlgorithm(
      list.crl.signatureAlgorithm,
      issuer.publicKey,
      toBuffer(list.crl.tbsView),
      toBuffer(list.crl.signatureValue.valueBlock.valueHexView),
    )
  } catch {
    return false
  }
}

/**
 * CRL-urile de încredere: doar cele semnate de un CSCA din lista de încredere. Celelalte se întorc separat, cu motivul,
 * ca serverul să le poată semnala (un fișier stricat sau al altui stat nu trebuie să treacă neobservat).
 */
export function trustedCrls(
  lists: RevocationList[],
  trustStore: X509Certificate[],
): { trusted: RevocationList[]; rejected: { source: string; reason: string }[] } {
  const trusted: RevocationList[] = []
  const rejected: { source: string; reason: string }[] = []
  for (const list of lists) {
    if (trustStore.some((c) => crlSignedBy(list, c))) trusted.push(list)
    else rejected.push({ source: list.source, reason: `nu e semnat de niciun CSCA de încredere (emitent: ${list.issuerText})` })
  }
  return { trusted, rejected }
}

/**
 * Starea de revocare a unui certificat, după CRL-urile de încredere ale emitentului lui. O intrare de revocare găsită în
 * oricare dintre ele (chiar într-un CRL vechi) decide: o revocare nu se mai anulează. Altfel contează CRL-ul cel mai
 * nou al emitentului, „vechi” dacă i-a trecut nextUpdate.
 */
export function revocationStatus(cert: X509Certificate, crls: RevocationList[], now = new Date()): RevocationStatus {
  const issuer = certificateNames(cert).issuer
  const mine = crls.filter((l) => l.issuer === issuer)
  if (mine.length === 0) return { status: 'unknown' }
  const serial = normalizeSerial(cert.serialNumber)
  for (const crl of mine) {
    const revokedAt = crl.revoked.get(serial)
    if (revokedAt && revokedAt <= now) return { status: 'revoked', crl, revokedAt }
  }
  const newest = [...mine].sort((a, b) => b.thisUpdate.getTime() - a.thisUpdate.getTime())[0]
  return { status: 'good', crl: newest, stale: !!newest.nextUpdate && newest.nextUpdate < now }
}

/** Încarcă CRL-urile (.crl, .der, .pem) dintr-un director; fișierele care nu se pot citi se întorc separat. */
export async function loadCrls(dir: string): Promise<{ lists: RevocationList[]; errors: { source: string; reason: string }[] }> {
  const lists: RevocationList[] = []
  const errors: { source: string; reason: string }[] = []
  for (const file of (await readdir(dir)).sort()) {
    if (!/\.(crl|der|pem)$/i.test(file)) continue
    const source = join(dir, file)
    try {
      lists.push(parseCrl(await readFile(source), source))
    } catch (err) {
      errors.push({ source, reason: err instanceof Error ? err.message : String(err) })
    }
  }
  return { lists, errors }
}

/** Adresele HTTP(S) din extensia CRL Distribution Points a unui certificat (cele LDAP sau ca nume X.500 nu se pot descărca). */
export function crlDistributionPoints(cert: X509Certificate): string[] {
  const ext = pkiCert(cert).extensions?.find((e) => e.extnID === OID_CRL_DISTRIBUTION_POINTS)
  if (!ext) return []
  const points = (ext.parsedValue as pkijs.CRLDistributionPoints | undefined)?.distributionPoints ?? []
  const urls: string[] = []
  for (const p of points) {
    if (!Array.isArray(p.distributionPoint)) continue
    for (const name of p.distributionPoint) {
      // GeneralName de tip 6: uniformResourceIdentifier
      if (name.type === 6 && typeof name.value === 'string' && /^https?:\/\//i.test(name.value)) urls.push(name.value)
    }
  }
  return [...new Set(urls)]
}

export interface CrlDownload {
  url: string
  /** `downloaded`: CRL nou, scris pe disc; `cached`: cel de pe disc e încă valabil; `failed`: a rămas cel vechi (dacă există). */
  status: 'downloaded' | 'cached' | 'failed'
  file: string
  reason?: string
  crl?: RevocationList
}

/** Numele fișierului din cache pentru o adresă: gazda și o amprentă scurtă a adresei. */
export function crlCacheFile(url: string): string {
  const host = new URL(url).hostname.replace(/[^a-z0-9.-]/gi, '_')
  return `${host}-${createHash('sha256').update(url).digest('hex').slice(0, 12)}.crl`
}

/**
 * Descarcă CRL-urile din punctele de distribuție ale certificatelor CSCA (extensia CRL Distribution Points) în `outDir`.
 * Cache: un CRL de pe disc încă valabil (nextUpdate în viitor) nu se mai descarcă, decât cu `force`. Un CRL descărcat se
 * păstrează doar dacă e semnat de un CSCA de încredere și nu e mai vechi decât cel din cache (altfel cineva ar putea
 * „șterge” o revocare servind o listă veche); dacă descărcarea eșuează, rămâne cel din cache.
 */
export async function downloadCrls(
  trustStore: X509Certificate[],
  outDir: string,
  { force = false, now = new Date(), timeoutMs = 30_000 }: { force?: boolean; now?: Date; timeoutMs?: number } = {},
): Promise<CrlDownload[]> {
  await mkdir(outDir, { recursive: true })
  const urls = [...new Set(trustStore.flatMap(crlDistributionPoints))]
  const results: CrlDownload[] = []
  for (const url of urls) {
    const file = join(outDir, crlCacheFile(url))
    let cached: RevocationList | undefined
    try {
      const list = parseCrl(await readFile(file), file)
      if (trustStore.some((c) => crlSignedBy(list, c))) cached = list
    } catch {
      // fără cache (sau unul stricat): se descarcă
    }
    if (cached && !force && cached.nextUpdate && cached.nextUpdate > now) {
      results.push({ url, status: 'cached', file, crl: cached })
      continue
    }
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), redirect: 'follow' })
      if (!res.ok) throw new Error(`serverul a răspuns ${res.status} ${res.statusText}`.trim())
      const list = parseCrl(new Uint8Array(await res.arrayBuffer()), url)
      if (!trustStore.some((c) => crlSignedBy(list, c))) throw new Error(`CRL-ul nu e semnat de niciun CSCA de încredere (emitent: ${list.issuerText})`)
      const older = cached && (cached.number !== null && list.number !== null ? list.number < cached.number : list.thisUpdate < cached.thisUpdate)
      if (older) throw new Error(`CRL-ul descărcat (din ${list.thisUpdate.toISOString()}) e mai vechi decât cel din cache; l-am păstrat pe cel din cache`)
      await writeFile(`${file}.tmp`, list.der)
      await rename(`${file}.tmp`, file)
      results.push({ url, status: 'downloaded', file, crl: { ...list, source: file } })
    } catch (err) {
      const reason = err instanceof Error ? (err.name === 'TimeoutError' ? `fără răspuns în ${timeoutMs / 1000} s` : err.message) : String(err)
      results.push({ url, status: 'failed', file, reason, crl: cached })
    }
  }
  return results
}
