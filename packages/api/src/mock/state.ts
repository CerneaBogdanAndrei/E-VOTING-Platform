// Starea în memorie a backend-ului simulat: ce ar sta în tabelele PostgreSQL ale
// serverului real, plus câteva lucruri care există doar în simulator (cheile secrete
// ale trustees și CNP-urile de test în clar, pentru uneltele de test).

import { parseActiveAuthentication } from '../active-authentication.js'
import {
  appendAuditEntry,
  cnpFingerprint,
  generateCredential,
  type AuditChainEntry,
  type BoardEntry,
  type Ciphertext,
  type CredentialKeyPair,
  type PartialDecryption,
  type TrusteeKeyPair,
} from '@evoting/crypto'
import {
  ApiError,
  type AuditLogEntry,
  type CommissionMember,
  type CreateElectionInput,
  type PendingAction,
  type Election,
  type ElectionResult,
  type Registration,
  type TrusteeToken,
} from './contract-helpers.js'
import type { AuditedBallot } from '../audited-ballot.js'
import { buildBallot, contestsInput } from '../contests.js'
import { DEFAULT_QUORUM, parseQuorum } from '../quorum.js'
import { parseThreshold } from '../threshold.js'
import { clone, mulberry32, randomToken } from './random.js'

export interface ElectionState {
  data: Omit<Election, 'stats'>
  trusteeTokens: Map<string, string>
  /** Doar în mock: cheile secrete ale trustees, ca uneltele de test să țină locul CLI-ului. */
  trusteeSecrets: Map<string, TrusteeKeyPair>
  /** HMAC(CNP) al eligibililor, ca în tabela eligible_voters. */
  eligible: Set<string>
  /** HMAC(CNP) → credentialul înregistrat, ca în tabela registrations. */
  registeredHmacs: Map<string, string>
  /** Cu semnătura autorității de înregistrare, ca în tabela registrations. */
  registrations: Map<string, Registration & { registrarSignature: string | null }>
  board: BoardEntry[]
  aggregate: Ciphertext[] | null
  partials: Map<string, PartialDecryption>
  result: ElectionResult | null
  audit: AuditLogEntry[]
  /** Lanțul jurnalului (protocolul 2), calculat ca trigger-ul din baza serverului real. */
  auditChain: AuditChainEntry[]
  /** Buletinele auditate (Benaloh), publicate pentru verificarea pe alt dispozitiv. */
  audited: AuditedBallot[]
  /** Câți eligibili erau înainte de ștergerea datelor de identitate (GDPR); lipsă până atunci. */
  purgedEligible?: number
  /** Confirmarea dublă: cererile de închidere, anulare sau ștergere a datelor. */
  actions: PendingAction[]
  /** Doar în mock: CNP-uri eligibile în clar, pentru uneltele de test. */
  testCnps: string[]
}

export interface PendingChallenge {
  electionId: string
  credentialPubkey: string
  nonce: string
  expiresAt: number
}

/** Provocarea pentru Active Authentication (`requestNfcChallenge`): de unică folosință, legată de scrutin. */
export interface PendingNfcChallenge {
  electionId: string
  /** base64, 8 octeți */
  challenge: string
  expiresAt: number
  used: boolean
}

export interface MockSession {
  electionId: string
  credentialPubkey: string
  expiresAt: number
}

export interface MockMember extends CommissionMember {
  token: string
}

/** Tot ce împart între ele clientul simulat, regulile și uneltele de test. */
export interface MockContext {
  store: Map<string, ElectionState>
  challenges: Map<string, PendingChallenge>
  nfcChallenges: Map<string, PendingNfcChallenge>
  sessions: Map<string, MockSession>
  members: Map<string, MockMember>
  /** Cheia autorității de înregistrare a simulatorului (pe serverul real, REGISTRAR_SECRET_KEY). */
  registrar: CredentialKeyPair
  rand: () => number
  /** Amprenta CNP-ului la scrutinul dat: pseudonimul per scrutin la protocolul 2, HMAC(k, CNP) la cel vechi. */
  hmac(s: ElectionState, cnp: string): string
  get(id: string): ElectionState
  snapshot(s: ElectionState): Election
  log(s: ElectionState, actor: string, action: string, payload?: unknown): void
  newState(input: CreateElectionInput, id?: string): { state: ElectionState; tokens: TrusteeToken[] }
  /** Starea „din tabele”, ca JSON, pentru salvarea pe dispozitiv (fără provocările și sesiunile de vot, care expiră oricum). */
  dump(): SavedState
  /** Reia o stare salvată cu `dump()`, în locul celei curente. */
  restore(saved: SavedState): void
}

/** Versiunea formatului salvat; o stare cu altă versiune se ignoră, iar datele de demonstrație se generează din nou. */
export const SAVED_STATE_VERSION = 2

type SavedElection = Omit<ElectionState, 'trusteeTokens' | 'trusteeSecrets' | 'eligible' | 'registeredHmacs' | 'registrations' | 'partials'> & {
  trusteeTokens: [string, string][]
  trusteeSecrets: [string, TrusteeKeyPair][]
  eligible: string[]
  registeredHmacs: [string, string][]
  registrations: [string, Registration & { registrarSignature: string | null }][]
  partials: [string, PartialDecryption][]
}

/** Starea serverului integrat, salvată ca JSON (pe telefon într-un fișier, în browser în localStorage). */
export interface SavedState {
  version: number
  savedAt: string
  hmacKey: string
  registrar: CredentialKeyPair
  auditId: number
  members: MockMember[]
  elections: SavedElection[]
}

/** O stare salvată se acceptă doar dacă are versiunea curentă și forma așteptată. */
export function isSavedState(value: unknown): value is SavedState {
  const v = value as Partial<SavedState> | null
  return !!v && v.version === SAVED_STATE_VERSION && typeof v.hmacKey === 'string' && Array.isArray(v.elections) && Array.isArray(v.members) && !!v.registrar
}

/** Scrutinele de pe buletin ale unui scrutin existent, în forma de la comisie (fără votul alb). */
export const contestInputs = (data: Pick<Election, 'contests' | 'candidates'>) =>
  [...data.contests]
    .sort((a, b) => a.position - b.position)
    .map((c) => ({
      title: c.title,
      candidates: data.candidates.filter((x) => x.contest === c.position && x.kind === 'candidate').map((x) => ({ name: x.name, description: x.description })),
    }))

export function createMockContext(): MockContext {
  const store = new Map<string, ElectionState>()
  const members = new Map<string, MockMember>()
  const challenges = new Map<string, PendingChallenge>()
  const nfcChallenges = new Map<string, PendingNfcChallenge>()
  const sessions = new Map<string, MockSession>()
  let hmacKey = randomToken() + randomToken().slice(0, 16)
  let registrar = generateCredential()
  let auditId = 0

  return {
    store,
    challenges,
    nfcChallenges,
    sessions,
    members,
    get registrar() {
      return registrar
    },
    set registrar(value) {
      registrar = value
    },
    rand: mulberry32(2026),
    hmac: (s, cnp) => cnpFingerprint(hmacKey, { id: s.data.id, protocolVersion: s.data.protocolVersion }, cnp),
    dump() {
      return clone({
        version: SAVED_STATE_VERSION,
        savedAt: new Date().toISOString(),
        hmacKey,
        registrar,
        auditId,
        members: [...members.values()],
        elections: [...store.values()].map((s) => ({
          ...s,
          trusteeTokens: [...s.trusteeTokens],
          trusteeSecrets: [...s.trusteeSecrets],
          eligible: [...s.eligible],
          registeredHmacs: [...s.registeredHmacs],
          registrations: [...s.registrations],
          partials: [...s.partials],
        })),
      })
    },
    restore(saved) {
      const copy = clone(saved)
      hmacKey = copy.hmacKey
      registrar = copy.registrar
      auditId = copy.auditId
      members.clear()
      for (const m of copy.members) members.set(m.id, m)
      challenges.clear()
      nfcChallenges.clear()
      sessions.clear()
      store.clear()
      for (const e of copy.elections) {
        store.set(e.data.id, {
          ...e,
          // datele salvate de o versiune mai veche a aplicației nu au politica Active Authentication
          data: { ...e.data, activeAuthentication: e.data.activeAuthentication ?? 'if-available' },
          trusteeTokens: new Map(e.trusteeTokens),
          trusteeSecrets: new Map(e.trusteeSecrets),
          eligible: new Set(e.eligible),
          registeredHmacs: new Map(e.registeredHmacs),
          registrations: new Map(e.registrations),
          partials: new Map(e.partials),
        })
      }
    },
    get(id) {
      const s = store.get(id)
      if (!s) throw new ApiError(404, 'Scrutinul nu există')
      return s
    },
    snapshot(s) {
      return clone({
        ...s.data,
        // serverul integrat nu are perioadă de contestații: datele se pot șterge imediat după rezultat sau anulare
        purgeAvailableAt:
          s.data.status === 'tallied' ? (s.result?.publishedAt ?? null) : s.data.status === 'cancelled' ? (s.data.cancellation?.at ?? null) : null,
        stats: {
          eligible: s.purgedEligible ?? s.eligible.size,
          registered: s.registrations.size,
          ballots: s.board.length,
          voters: new Set(s.board.map((e) => e.credentialPubkey)).size,
        },
      })
    },
    log(s, actor, action, payload = null) {
      // ora nu coboară niciodată în lanț (ceasul se poate da înapoi), ca la serverul real
      const last = s.auditChain.at(-1)?.createdAt
      const now = new Date().toISOString()
      const createdAt = last && last > now ? last : now
      s.audit.push({ id: ++auditId, actor, action, payload, createdAt })
      s.auditChain.push(
        appendAuditEntry(s.data.id, s.auditChain.at(-1), { actor, action, payload: payload === null ? '' : JSON.stringify(payload), createdAt }),
      )
    },
    newState(input, id = `scr-${randomToken().slice(0, 6)}`) {
      const ballot = buildBallot(id, contestsInput(input, input.title), input.allowBlank)
      const state: ElectionState = {
        data: {
          id,
          title: input.title,
          status: 'draft',
          opensAt: input.opensAt,
          closesAt: input.closesAt,
          publicKey: null,
          requireNfc: input.requireNfc === true,
          activeAuthentication: input.activeAuthentication === undefined ? 'if-available' : parseActiveAuthentication(input.activeAuthentication),
          quorum: input.quorum === undefined ? { ...DEFAULT_QUORUM } : parseQuorum(input.quorum),
          cancellation: null,
          allowRevote: input.allowRevote === true,
          threshold: parseThreshold(input.threshold, input.trustees.length),
          registrarPublicKey: registrar.publicKey,
          protocolVersion: 2,
          purgedAt: null,
          purgeAvailableAt: null,
          contests: ballot.contests,
          candidates: ballot.candidates,
          trustees: input.trustees.map((t, i) => ({
            id: `${id}-t${i + 1}`,
            name: t.name,
            publicKeyShare: null,
            keyProof: null,
            keyCommitment: null,
            partialDecryptionSubmitted: false,
            dkg: null,
            dkgConfirmed: false,
            verificationKey: null,
          })),
        },
        trusteeTokens: new Map(),
        trusteeSecrets: new Map(),
        eligible: new Set(),
        registeredHmacs: new Map(),
        registrations: new Map(),
        board: [],
        aggregate: null,
        partials: new Map(),
        result: null,
        audit: [],
        auditChain: [],
        audited: [],
        actions: [],
        testCnps: [],
      }
      const tokens = state.data.trustees.map((t) => {
        const token = randomToken()
        state.trusteeTokens.set(t.id, token)
        return { trusteeId: t.id, name: t.name, token }
      })
      return { state, tokens }
    },
  }
}
