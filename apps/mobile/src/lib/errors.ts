// Erorile serverului, spuse pe înțelesul alegătorului.

import { ApiError } from '../api'
import { errorMessage } from './format'
import { NeedsChipError } from './profile'

export function friendlyError(err: unknown): string {
  if (err instanceof NeedsChipError) return err.message
  if (err instanceof ApiError) {
    const m = err.message
    if (err.status === 0) return 'Serverul nu răspunde. Verifică conexiunea la internet și încearcă din nou.'
    // Passive Authentication: certificatul cu care statul a semnat cipul a fost revocat (CRL-ul emitentului)
    if (err.code === 'PA_DSC_REVOKED' || err.code === 'PA_CSCA_REVOKED')
      return 'Cartea ta de identitate nu poate fi folosită: statul a revocat certificatul cu care i-a semnat cipul. Înscrie-te cu alt document valabil sau votează la secție.'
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
