// Politica Active Authentication a unui scrutin „doar NFC” (vezi ActiveAuthenticationPolicy): validarea ei, comună
// serverului integrat și formularelor, și textele afișate pe site și în aplicație.

import { ApiError, type ActiveAuthenticationPolicy } from './contract/index.js'

export function parseActiveAuthentication(value: unknown): ActiveAuthenticationPolicy {
  if (value !== 'if-available' && value !== 'required') throw new ApiError(400, 'Politica Active Authentication e „if-available” sau „required”')
  return value
}

/** Eticheta scurtă a politicii, ca în formularul comisiei. */
export const ACTIVE_AUTHENTICATION_LABEL: Record<ActiveAuthenticationPolicy, string> = {
  'if-available': 'Dacă e disponibilă',
  required: 'Obligatorie',
}

/** Ce înseamnă politica, pe înțeles (pagina publică a scrutinului și procesul-verbal). */
export const ACTIVE_AUTHENTICATION_TEXT: Record<ActiveAuthenticationPolicy, string> = {
  'if-available': 'cipul semnează provocarea serverului la înscriere, dacă documentul are Active Authentication (DG15); documentele fără ea rămân acceptate',
  required: 'cipul trebuie să semneze provocarea serverului la înscriere; documentele fără Active Authentication (DG15) sunt refuzate',
}
