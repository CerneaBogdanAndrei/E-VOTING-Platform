// Comisia: ADMIN_TOKEN e „rădăcina”, iar membrii au token propriu și un rol.
// `comisie` poate face orice; `observator` doar citește (lista, jurnalul de audit).

export type AdminRole = 'comisie' | 'observator'

/** Cine e autentificat pe rutele comisiei; apare ca actor în jurnalul de audit. */
export interface AdminIdentity {
  id: string
  name: string
  role: AdminRole
}

export interface CommissionMember extends AdminIdentity {
  createdAt: string
  revokedAt: string | null
}

export interface CreateMemberInput {
  name: string
  role: AdminRole
}

/** Token-ul membrului se afișează o singură dată. */
export interface CreatedMember extends CommissionMember {
  token: string
}

/**
 * Sesiunea comisiei: token-ul membrului (sau ADMIN_TOKEN) se dă doar la intrare (`adminLogin`); rutele comisiei
 * primesc apoi token-ul sesiunii, care expiră după o perioadă fără activitate (și cel mult după câteva ore) și se
 * invalidează la ieșire sau la revocarea membrului.
 */
export interface AdminSession {
  token: string
  expiresAt: string
  admin: AdminIdentity
}

/** Cine e autentificat și ce cere serverul: confirmarea dublă a acțiunilor ireversibile. */
export interface AdminCheck extends AdminIdentity {
  /** Închiderea, anularea și ștergerea datelor cer un al doilea membru (altă identitate) care să aprobe. */
  dualControl: boolean
  /** Când expiră sesiunea curentă (dacă e una); se prelungește la fiecare cerere. */
  sessionExpiresAt: string | null
}

/** Acțiunile ireversibile, care cer (cu confirmarea dublă pornită) doi membri diferiți. */
export type DualControlAction = 'close' | 'cancel' | 'purge'

export type PendingActionStatus = 'pending' | 'approved' | 'rejected' | 'withdrawn' | 'expired' | 'failed'

export interface PendingAction {
  id: string
  electionId: string
  action: DualControlAction
  /** Motivul anulării (doar la `cancel`). */
  reason: string | null
  requestedBy: { id: string; name: string }
  requestedAt: string
  expiresAt: string
  status: PendingActionStatus
  decidedBy: { id: string; name: string } | null
  decidedAt: string | null
  /** Doar la `failed`: de ce n-a putut fi executată după aprobare. */
  error: string | null
}

export interface RequestActionInput {
  action: DualControlAction
  /** La anulare: motivul public (cel puțin 5 caractere). */
  reason?: string
  /** La ștergerea datelor: ID-ul scrutinului, scris de mână. */
  confirm?: string
}
