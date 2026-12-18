// Modulele native Kotlin (modules/evoting-nfc și modules/evoting-ocr). Există doar
// într-un development build Android (npx expo run:android); în Expo Go și pe web
// lipsesc, iar ecranele trec pe varianta manuală.
import { requireOptionalNativeModule } from 'expo'
import type { ChipEvidence } from '@evoting/api'

interface EvotingNfcModule {
  isSupported(): boolean
  isEnabled(): boolean
  /**
   * Deschide PACE cu CAN-ul, citește DG1 și SOD (fără DG2, poza), apoi încearcă protecția anti-copiere:
   * Active Authentication (DG15) și Chip Authentication (DG14). Întoarce base64.
   * `challenge`: provocarea serverului (8 octeți, base64) pe care o semnează cipul la Active Authentication;
   * null = o alege telefonul (la crearea profilului).
   */
  readDocument(can: string, challenge: string | null): Promise<ChipRead>
  cancel(): void
}

export interface ChipRead {
  dg1: string
  sod: string
  chip?: ChipEvidence
}

interface EvotingOcrModule {
  /** Recunoaște textul dintr-o imagine (URI local de la cameră). */
  recognizeText(uri: string): Promise<string>
}

/**
 * Protecțiile Android (modules/evoting-nfc, EvotingSecurityModule.kt): FLAG_SECURE și seiful cheilor de vot din
 * Android Keystore (o pereche RSA folosibilă doar la scurt timp după deblocarea telefonului).
 */
interface EvotingSecurityModule {
  setSecureScreen(on: boolean): boolean
  vaultSupported(): boolean
  vaultHasKey(): boolean
  vaultCreateKey(validitySeconds: number): boolean
  vaultDeleteKey(): boolean
  /** Criptarea cu cheia publică (fără deblocare). Codul NO_KEY dacă seiful nu există. */
  vaultSeal(plaintext: string): string
  /** Decriptarea; codurile AUTH_REQUIRED (deblocarea a trecut de mult), KEY_INVALIDATED, NO_KEY, VAULT_FAILED. */
  vaultUnseal(sealed: string): Promise<string>
}

export const nfcModule = requireOptionalNativeModule<EvotingNfcModule>('EvotingNfc')
export const securityModule = requireOptionalNativeModule<EvotingSecurityModule>('EvotingSecurity')
export const ocrModule = requireOptionalNativeModule<EvotingOcrModule>('EvotingOcr')
