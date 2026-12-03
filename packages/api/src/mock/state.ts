// Starea în memorie a backend-ului simulat: ce ar sta în tabelele PostgreSQL ale
// serverului real, plus câteva lucruri care există doar în simulator (cheile secrete
// ale trustees și CNP-urile de test în clar, pentru uneltele de test).

import {
  cnpHmac,
  generateCredential,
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
  type Election,
  type ElectionResult,
  type Registration,
  type TrusteeToken,
} from './contract-helpers.js'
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
  /** Doar în mock: CNP-uri eligibile în clar, pentru uneltele de test. */
  testCnps: string[]
}

export interface PendingChallenge {
  electionId: string
  credentialPubkey: string
  nonce: string
  expiresAt: number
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
  sessions: Map<string, MockSession>
  members: Map<string, MockMember>
  /** Cheia autorității de înregistrare a simulatorului (pe serverul real, REGISTRAR_SECRET_KEY). */
  registrar: CredentialKeyPair
  rand: () => number
  hmac(cnp: string): string
  get(id: string): ElectionState
  snapshot(s: ElectionState): Election
  log(s: ElectionState, actor: string, action: string, payload?: unknown): void
  newState(input: CreateElectionInput, id?: string): { state: ElectionState; tokens: TrusteeToken[] }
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
  const hmacKey = randomToken() + randomToken().slice(0, 16)
  const registrar = generateCredential()
  let auditId = 0

  return {
    store,
    challenges: new Map(),
    sessions: new Map(),
    members: new Map(),
    registrar,
    rand: mulberry32(2026),
    hmac: (cnp) => cnpHmac(hmacKey, cnp),
    get(id) {
      const s = store.get(id)
      if (!s) throw new ApiError(404, 'Scrutinul nu există')
      return s
    },
    snapshot(s) {
      return clone({
        ...s.data,
        stats: {
          eligible: s.eligible.size,
          registered: s.registrations.size,
          ballots: s.board.length,
          voters: new Set(s.board.map((e) => e.credentialPubkey)).size,
        },
      })
    },
    log(s, actor, action, payload = null) {
      s.audit.push({ id: ++auditId, actor, action, payload, createdAt: new Date().toISOString() })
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
          quorum: input.quorum === undefined ? { ...DEFAULT_QUORUM } : parseQuorum(input.quorum),
          cancellation: null,
          allowRevote: input.allowRevote === true,
          threshold: parseThreshold(input.threshold, input.trustees.length),
          registrarPublicKey: registrar.publicKey,
          contests: ballot.contests,
          candidates: ballot.candidates,
          trustees: input.trustees.map((t, i) => ({
            id: `${id}-t${i + 1}`,
            name: t.name,
            publicKeyShare: null,
            keyProof: null,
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
