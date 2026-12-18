// Erorile serverului, spuse pe înțelesul alegătorului.

import { ApiError } from '../api'
import { errorMessage } from './format'
import { NeedsChipError, NeedsLiveChipError } from './profile'

/** Ce spune serverul despre Active Authentication cu provocarea lui (scrutinele „doar NFC”), pe înțeles. */
const ACTIVE_AUTHENTICATION: Record<string, string> = {
  AA_CHALLENGE_REQUIRED: 'La acest scrutin, cipul buletinului confirmă înscrierea chiar acum. Apasă din nou și apropie buletinul de telefon.',
  AA_CHALLENGE_INVALID: 'Codul primit de la server a expirat sau a fost deja folosit. Citește din nou cipul.',
  AA_UNSUPPORTED: 'Buletinul tău nu are Active Authentication (DG15 lipsește de pe cip), iar acest scrutin o cere. Te poți înscrie doar la secția de votare.',
  AA_INVALID: 'Cipul nu a semnat corect codul serverului. Încearcă din nou; dacă se repetă, anunță comisia electorală.',
  AA_UNVERIFIABLE: 'Serverul nu a putut verifica semnătura cipului buletinului tău. Anunță comisia electorală.',
}

export function friendlyError(err: unknown): string {
  if (err instanceof NeedsChipError || err instanceof NeedsLiveChipError) return err.message
  if (err instanceof ApiError) {
    const m = err.message
    if (err.code === 'TIMEOUT') return 'Serverul nu a răspuns la timp. Verifică conexiunea la internet și încearcă din nou.'
    if (err.status === 0) return 'Serverul nu răspunde. Verifică conexiunea la internet și încearcă din nou.'
    // Passive Authentication: certificatul cu care statul a semnat cipul a fost revocat (CRL-ul emitentului)
    if (err.code === 'PA_DSC_REVOKED' || err.code === 'PA_CSCA_REVOKED')
      return 'Cartea ta de identitate nu poate fi folosită: statul a revocat certificatul cu care i-a semnat cipul. Înscrie-te cu alt document valabil sau votează la secție.'
    if (err.code && ACTIVE_AUTHENTICATION[err.code]) return ACTIVE_AUTHENTICATION[err.code]
    if (err.code === 'PA_CRL_MISSING')
      return 'Serverul nu poate verifica acum dacă documentul tău a fost revocat de stat. Încearcă din nou mai târziu sau anunță comisia electorală.'
    if (err.status === 403 && /eligibil/i.test(m)) return 'Nu figurezi pe lista alegătorilor la acest scrutin. Dacă e o greșeală, anunță comisia electorală.'
    if (err.status === 403 && /NFC|cartea electronic/i.test(m)) return 'Acest scrutin acceptă doar cartea electronică de identitate, citită prin NFC.'
    if (err.status === 409 && /votat deja/i.test(m))
      return 'Cu buletinul tău s-a votat deja la acest scrutin (de pe alt telefon). Votul acela rămâne cel valabil.'
    if (err.status === 409 && /încredere|NFC/i.test(m)) return 'Te-ai înscris deja cu cartea electronică. Ca să te înscrii din nou, citește cipul buletinului.'
    if (err.status === 409 && /s-a închis|nu este deschis/i.test(m)) return 'Votul nu mai e deschis la acest scrutin.'
  }
  return errorMessage(err)
}

/** Mesajele modulului NFC, pe înțeles (citirea cipului, la crearea profilului și la înscriere). */
export function friendlyNfcError(message: string): string {
  if (/tag was lost|TagLost|connection/i.test(message)) return 'Legătura cu cipul s-a întrerupt. Ține telefonul nemișcat pe buletin și încearcă din nou.'
  if (/PACE|access denied|security status|authentication/i.test(message)) return 'Cipul nu a acceptat codul. Verifică cele 6 cifre CAN de pe fața buletinului.'
  if (/timeout|timed out/i.test(message)) return 'Nu am găsit cipul. Mută ușor telefonul pe buletin până simți vibrația.'
  return message
}
