// Alegătorul: înregistrarea cu actul de identitate, autentificarea cu credentialul și chitanța votului.

export type RegistrationMethod = 'ocr' | 'nfc'
export type TrustLevel = 'optic' | 'criptografic'

export interface RegisterOcrInput {
  cnp: string
  credentialPubkey: string
}

/**
 * Ce a aflat telefonul despre autenticitatea cipului, la citire (ICAO 9303, partea 11). Datele binare sunt în
 * base64. Câmpurile lipsesc la profilurile citite înainte de această verificare.
 */
export interface ChipEvidence {
  /** Grupurile de date anunțate în SOD (de exemplu 1, 2, 3, 7, 14). */
  dataGroups?: number[]
  /** Protocolul PACE folosit (numele lui în JMRTD). */
  pace?: string
  /** Chip Authentication, pe baza cheii din DG14: făcută de telefon. */
  chipAuthentication?: 'ok' | 'failed' | 'unsupported'
  caProtocol?: string
  caError?: string
  /** Active Authentication, pe baza cheii din DG15: cipul a semnat provocarea; serverul verifică semnătura. */
  activeAuthentication?: 'done' | 'failed' | 'unsupported'
  aaError?: string
  dg14?: string
  dg15?: string
  /** Provocarea de 8 octeți și semnătura cipului peste ea. */
  aaChallenge?: string
  aaSignature?: string
  /**
   * ID-ul provocării cerute serverului înaintea citirii (`requestNfcChallenge`): atunci `aaChallenge` e provocarea
   * serverului, nu una aleasă de telefon. De unică folosință; nu se păstrează în profil.
   */
  aaChallengeId?: string
}

/** Provocarea serverului pentru Active Authentication: 8 octeți aleatori (base64), legați de scrutin, valabili câteva minute. */
export interface NfcChallenge {
  id: string
  challenge: string
  expiresAt: string
}

/**
 * Cum s-a arătat că datele vin de pe cipul original, nu de pe o copie:
 * `active-authentication-server` = cipul a semnat provocarea serverului, chiar la înscriere (verificat de server);
 * `active-authentication` = semnătura cipului peste o provocare aleasă de telefon la citire (verificată de server);
 * `chip-authentication` = verificată de aplicație (cheia cipului din DG14, semnată de stat).
 */
export type ChipCheck = 'active-authentication-server' | 'active-authentication' | 'chip-authentication'

export interface RegisterNfcInput {
  /** DG1 și SOD citite de pe cip, base64. Serverul face Passive Authentication. */
  dg1: string
  sod: string
  credentialPubkey: string
  /** Dovezile anti-clonare de la citire, dacă există. */
  chip?: ChipEvidence
}

export interface Registration {
  electionId: string
  credentialPubkey: string
  method: RegistrationMethod
  trustLevel: TrustLevel
  registeredAt: string
  /**
   * Persoana era deja înregistrată (de pe alt telefon) și nu votase: credentialul vechi a fost
   * înlocuit cu acesta. Posibil doar cu același nivel de încredere sau mai mare.
   */
  replacedPrevious?: boolean
  /** Doar la NFC: cum s-a dovedit că cipul e cel original (lipsește dacă nu s-a putut dovedi). */
  chipCheck?: ChipCheck
}

/** Ce se publică despre înregistrări: doar credentialele, fără nicio legătură cu persoana. */
export type PublicRegistration = Omit<Registration, 'electionId' | 'replacedPrevious'> & {
  /** Semnătura autorității de înregistrare peste (scrutin, credential); null la scrutinele fără autoritate. */
  registrarSignature: string | null
}

export interface AuthChallenge {
  challengeId: string
  nonce: string
  expiresAt: string
}

export interface AuthSession {
  token: string
  expiresAt: string
}

export interface BallotReceipt {
  seq: number
  /** Codul de urmărire = hash-ul intrării de pe board. */
  trackingCode: string
  ballotHash: string
  receivedAt: string
}
