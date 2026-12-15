// Credentialul alegătorului: o pereche de chei Ed25519 generată pe telefon la
// înregistrare. Serverul păstrează doar cheia publică, legată de HMAC(CNP);
// cu cea secretă aplicația semnează provocarea de autentificare și buletinul.

import { ed25519 } from '@noble/curves/ed25519.js'
import { bytesToHex, hexToBytes, isHex, utf8ToBytes } from './encoding.js'

export interface CredentialKeyPair {
  secretKey: string
  publicKey: string
}

export function generateCredential(): CredentialKeyPair {
  const { secretKey, publicKey } = ed25519.keygen()
  return { secretKey: bytesToHex(secretKey), publicKey: bytesToHex(publicKey) }
}

export function credentialPublicKey(secretKeyHex: string): string {
  return bytesToHex(ed25519.getPublicKey(hexToBytes(secretKeyHex)))
}

/**
 * Cheie publică Ed25519 validă: un punct de pe curbă, dar nu unul de ordin mic. Pentru cele
 * opt puncte de ordin mic (de exemplu identitatea), oricine poate „semna” fără cheia secretă.
 */
export function isCredentialPubkey(value: unknown): value is string {
  if (!isHex(value, 32)) return false
  try {
    const point = ed25519.Point.fromHex(value)
    point.assertValidity()
    // nici de ordin mic, nici „amestecat” (o cheie reală a·B are ordinul prim L)
    return !point.isSmallOrder() && point.isTorsionFree()
  } catch {
    return false
  }
}

export function signMessage(secretKeyHex: string, message: string): string {
  return bytesToHex(ed25519.sign(utf8ToBytes(message), hexToBytes(secretKeyHex)))
}

/**
 * Verificare strictă, ca în RFC 8032 (auditul criptografic, 15 decembrie): punctele R și A trebuie codificate
 * canonic. Implicit, @noble/curves acceptă și codificările ZIP-215, gândite pentru blockchain-uri; aici nu au
 * ce căuta, iar toate semnăturile produse de aplicație sunt oricum canonice.
 */
export function verifySignature(publicKeyHex: string, message: string, signatureHex: unknown): boolean {
  if (!isHex(publicKeyHex, 32) || !isHex(signatureHex, 64)) return false
  try {
    return ed25519.verify(hexToBytes(signatureHex), utf8ToBytes(message), hexToBytes(publicKeyHex), { zip215: false })
  } catch {
    return false
  }
}

/**
 * Autoritatea de înregistrare (separată de urna de vot) semnează fiecare credential înregistrat. Urna
 * acceptă doar credentiale semnate, iar verificatorul public le verifică pe toate: cine controlează urna
 * (sau baza ei de date) nu poate adăuga alegători inventați fără cheia autorității.
 */
export const registrationMessage = (electionId: string, credentialPubkey: string) => `evoting/v1/registration|${electionId}|${credentialPubkey}`

export const signRegistration = (registrarSecretKey: string, electionId: string, credentialPubkey: string) =>
  signMessage(registrarSecretKey, registrationMessage(electionId, credentialPubkey))

export const verifyRegistration = (registrarPublicKey: string, electionId: string, credentialPubkey: string, signature: unknown) =>
  verifySignature(registrarPublicKey, registrationMessage(electionId, credentialPubkey), signature)

/** Mesajul semnat la autentificare: leagă nonce-ul serverului de scrutin și de credential. */
export const authMessage = (electionId: string, credentialPubkey: string, nonce: string) => `evoting/v1/auth|${electionId}|${credentialPubkey}|${nonce}`
