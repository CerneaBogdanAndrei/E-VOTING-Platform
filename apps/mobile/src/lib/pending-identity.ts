// Buletinul tocmai citit (cip, cameră sau de mână), până când alegătorul confirmă datele pe ecranul următor.
// Stă doar în memorie: datele de pe cip nu trec prin parametrii de navigare.

import type { Identity } from './profile'

let pending: Identity | null = null

export const setPendingIdentity = (identity: Identity) => {
  pending = identity
}

export const pendingIdentity = () => pending

export const clearPendingIdentity = () => {
  pending = null
}
