// Scrutinul, așa cum îl publică serverul și cum îl creează sau îl modifică comisia.

import type { ChaumPedersenProof, DkgDealing } from '@evoting/crypto'

/** `cancelled`: anulat de comisie (deschis sau închis, înainte de rezultat); board-ul rămâne public, nu se numără. */
export type ElectionStatus = 'draft' | 'open' | 'closed' | 'tallied' | 'cancelled'

/**
 * Cvorumul: cel puțin numerator/denominator din eligibili, plus unu, trebuie să voteze (de exemplu 1/3 + 1).
 * `numerator` 0 înseamnă fără cvorum. E afișat (panoul comisiei, procesul-verbal); comisia decide ce urmează.
 */
export interface Quorum {
  numerator: number
  denominator: number
}

/** Anularea: când și de ce. */
export interface Cancellation {
  at: string
  reason: string
}

/** `blank` e opțiunea „vot alb”: un candidat special, criptat la fel ca ceilalți, afișat separat. */
export type CandidateKind = 'candidate' | 'blank'

export interface Candidate {
  id: string
  name: string
  description: string
  /** Poziția în vectorul de vot (0, 1, 2, ...), pe tot buletinul. */
  position: number
  kind: CandidateKind
  /** Poziția scrutinului de pe buletin căruia îi aparține (0 dacă e unul singur). */
  contest: number
}

/**
 * Un scrutin de pe buletin. De obicei e unul singur, cu titlul scrutinului; pot fi mai multe (Consiliu și
 * Senat, de exemplu), votate cu o singură înregistrare și un singur buletin, câte o opțiune în fiecare.
 */
export interface Contest {
  id: string
  title: string
  position: number
}

/** Opțiunile unui candidat la creare sau modificare. */
export interface CandidateInput {
  name: string
  description: string
}

export interface Trustee {
  id: string
  name: string
  /** Yᵢ = xᵢG, hex. null până când CLI-ul de trustee trimite cheia. */
  publicKeyShare: string | null
  /** Dovada Schnorr că trustee-ul cunoaște xᵢ. */
  keyProof: ChaumPedersenProof | null
  /** Protocolul 2: angajamentul cheii (SHA-256, hex), publicat înaintea ei; null până îl trimite trustee-ul. */
  keyCommitment: string | null
  partialDecryptionSubmitted: boolean
  /** Doar la t-din-n: angajamentele și părțile criptate (runda a doua), publice. */
  dkg: Omit<DkgDealing, 'trusteeId'> | null
  /** Doar la t-din-n: a verificat părțile primite (runda a treia). */
  dkgConfirmed: boolean
  /** Doar la t-din-n: Y'ⱼ = x'ⱼG, cu care se verifică decriptarea parțială a trustee-ului. */
  verificationKey: string | null
}

export interface ElectionStats {
  eligible: number
  registered: number
  /** Intrările de pe board. */
  ballots: number
  /** Alegătorii care au votat (credentiale distincte pe board): participarea și cvorumul se socotesc după ei. */
  voters: number
}

/**
 * Active Authentication la scrutinele „doar NFC”: cipul semnează, cu cheia lui secretă, provocarea de 8 octeți dată de
 * server chiar înaintea înscrierii, deci o copie a datelor (sau o semnătură veche, înregistrată) nu trece.
 * `if-available`: cerută doar documentelor care o au (DG15 în SOD); `required`: documentele fără DG15 sunt refuzate.
 */
export type ActiveAuthenticationPolicy = 'if-available' | 'required'

export interface Election {
  id: string
  title: string
  status: ElectionStatus
  /** Votul se poate trimite doar în intervalul [opensAt, closesAt]; la closesAt serverul închide singur. */
  opensAt: string
  closesAt: string
  /** Y = ΣYᵢ, hex. null până când toți trustees și-au trimis cheia. */
  publicKey: string | null
  /** Înregistrarea se face doar cu cartea electronică (NFC, verificare criptografică); scanarea optică e refuzată. */
  requireNfc: boolean
  /** La scrutinele „doar NFC”: când cere serverul semnătura cipului peste provocarea lui (Active Authentication). */
  activeAuthentication: ActiveAuthenticationPolicy
  quorum: Quorum
  /** Doar pentru scrutinele anulate. */
  cancellation: Cancellation | null
  /** „Ultimul vot contează”: un alegător poate vota din nou; se numără doar ultimul lui buletin. */
  allowRevote: boolean
  /** t: câți trustees ajung la decriptare (t-din-n); null = toți. */
  threshold: number | null
  /** Cheia publică Ed25519 a autorității de înregistrare; fiecare înregistrare e semnată cu ea. null la scrutinele vechi. */
  registrarPublicKey: string | null
  /**
   * 1: scrutinele de dinainte de versiunea 1.0. 2: angajamentele cheilor trustees înaintea cheilor, pseudonimul CNP
   * diferit la fiecare scrutin, jurnalul de audit cu lanț de hash-uri și marca de timp la închidere.
   */
  protocolVersion: number
  /** Când au fost șterse datele de identitate (lista de eligibili, legătura persoană–credential); null dacă nu încă. */
  purgedAt: string | null
  /** De când se pot șterge (după rezultat sau anulare, plus perioada de contestații); null cât timp scrutinul nu s-a încheiat. */
  purgeAvailableAt: string | null
  /** Scrutinele de pe buletin, în ordine (cel puțin unul). */
  contests: Contest[]
  candidates: Candidate[]
  trustees: Trustee[]
  stats: ElectionStats
}

export interface CreateElectionInput {
  title: string
  opensAt: string
  closesAt: string
  /** Un singur scrutin pe buletin. Pentru mai multe, `contests` (și fără `candidates`). */
  candidates?: CandidateInput[]
  /** Mai multe scrutine pe același buletin, fiecare cu titlul și candidații lui. */
  contests?: { title: string; candidates: CandidateInput[] }[]
  trustees: { name: string }[]
  /** Adaugă opțiunea „vot alb” la sfârșitul listei (a fiecărui scrutin de pe buletin). */
  allowBlank?: boolean
  /** Doar înregistrarea prin NFC (cartea electronică); OCR-ul e refuzat. Implicit, ambele. */
  requireNfc?: boolean
  /** La scrutinele „doar NFC”: politica Active Authentication (implicit `if-available`). */
  activeAuthentication?: ActiveAuthenticationPolicy
  /** Implicit o treime + 1. */
  quorum?: Quorum
  /** „Ultimul vot contează”. Implicit nu: primul vot e definitiv. */
  allowRevote?: boolean
  /** t-din-n: câți trustees ajung la decriptare (implicit toți). Nu se mai schimbă după creare. */
  threshold?: number
}

/** Ce se poate schimba cât timp scrutinul e în configurare (trustees și pragul nu: au token-uri deja emise). */
export type UpdateElectionInput = Partial<
  Pick<
    CreateElectionInput,
    'title' | 'opensAt' | 'closesAt' | 'candidates' | 'contests' | 'allowBlank' | 'requireNfc' | 'activeAuthentication' | 'quorum' | 'allowRevote'
  >
>

/** Token-ul unui trustee se afișează o singură dată, la crearea scrutinului; serverul păstrează doar hash-ul lui. */
export interface TrusteeToken {
  trusteeId: string
  name: string
  token: string
}

export interface CreatedElection {
  election: Election
  trusteeTokens: TrusteeToken[]
}

export interface EligibleImportResult {
  imported: number
  duplicates: number
  invalid: { line: number; value: string }[]
}

/** Rezultatul scoaterii unor CNP-uri din lista de eligibili (de exemplu, o persoană adăugată din greșeală). */
export interface EligibleRemoveResult {
  /** Câte CNP-uri au fost scoase din listă. */
  removed: number
  /** Câte dintre ele aveau deja un credential înregistrat: înregistrarea e ștearsă și ea, deci persoana nu mai poate vota. */
  registrationsRemoved: number
  /** CNP-uri valide care nu erau în listă. */
  notFound: number
  /** CNP-uri păstrate pentru că persoana a votat deja: un vot de pe board nu se mai scoate. */
  voted: number
  invalid: { line: number; value: string }[]
}

/**
 * Cine a votat electronic, dintr-o listă de CNP-uri trimisă de comisie (de obicei lista de la secția de votare).
 * Votul electronic e un canal în plus pe lângă cel de la secție: cine a votat electronic e tăiat de pe lista de
 * la secție, ca să nu voteze de două ori. Răspunsul spune doar dacă persoana a votat, niciodată cu cine, și
 * se poate cere doar după închiderea votului electronic.
 */
export interface ElectronicVotersResult {
  /** Câte CNP-uri valide și diferite s-au verificat. */
  checked: number
  /** Câte dintre ele au votat electronic. */
  voted: number
  /** Liniile din fișier (numerotate de la 1) ale celor care au votat electronic, în ordinea din fișier. */
  votedLines: number[]
  invalid: { line: number; value: string }[]
}
