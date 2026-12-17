// Implementarea ApiClient peste starea din memorie: fiecare metodă corespunde
// unei rute a serverului real și aplică aceleași reguli (mock/rules.ts).

import { PROTOCOL_VERSION, VERSION } from '../version.js'
import { authMessage, genesisHash, normalizeTrackingCode, verifySignature } from '@evoting/crypto'
import { ApiError, type ApiClient, type CommissionMember } from '../contract/index.js'
import { base64ToBytes, bytesToBase64, mrzFromDg1 } from '../identity/dg1.js'
import { parseMrz } from '../identity/mrz.js'
import { newAuditCode, normalizeAuditCode, parseAuditedBallot } from '../audited-ballot.js'
import { contestSizes } from '../contests.js'
import { DEMO_ADMIN_TOKEN, ROOT_ADMIN } from './contract-helpers.js'
import { clone, randomToken } from './random.js'
import {
  cancelElection,
  cast,
  confirmShares,
  deleteElection,
  enrollOnRegistration,
  importCsv,
  removeCsv,
  electronicVotersCsv,
  purgeIdentity,
  closeByCommission,
  requestAction,
  approveAction,
  rejectAction,
  openElection,
  register,
  submitDealing,
  submitKey,
  commitKey,
  submitPartial,
  trusteeForToken,
  updateElection,
  validateInterval,
} from './rules.js'
import type { MockContext } from './state.js'

/** `run` așteaptă datele de demonstrație și simulează latența rețelei. */
export type Run = <T>(fn: () => T | Promise<T>) => Promise<T>

export interface MockClientOptions {
  /** Orice CNP valid devine eligibil la înregistrare (serverul integrat, modul demonstrativ). */
  openEnrollment?: boolean
  /**
   * Token-ul comisiei trimis de site. Cu el, intrarea în panou se verifică la fel ca pe serverul real: token-ul
   * administratorului (DEMO_ADMIN_TOKEN) sau al unui membru nerevocat, altfel 401. Fără el, intrarea e liberă.
   */
  getAdminToken?: () => string | null
  /**
   * Confirmarea dublă (doi membri diferiți) pentru închidere, anulare și ștergerea datelor. Pe serverul real e pornită;
   * în demonstrație, implicit oprită, ca o singură persoană să poată arăta tot fluxul.
   */
  dualControl?: boolean
}

export function createMockClient(
  ctx: MockContext,
  run: Run,
  { openEnrollment = false, getAdminToken, dualControl = false }: MockClientOptions = {},
): ApiClient {
  /** Cine e autentificat, ca /admin/check pe serverul real. */
  const adminFor = (token: string | null) => {
    if (token === DEMO_ADMIN_TOKEN) return { ...ROOT_ADMIN }
    const member = [...ctx.members.values()].find((m) => !m.revokedAt && m.token === token)
    if (member) return { id: member.id, name: member.name, role: member.role }
    throw new ApiError(401, 'Token de comisie lipsă sau greșit')
  }
  /** Cine face cererea: identitatea token-ului trimis de site, sau administratorul (fără verificarea token-urilor). */
  const me = () => (getAdminToken ? adminFor(getAdminToken()) : { ...ROOT_ADMIN })
  const direct = () => {
    if (dualControl) throw new ApiError(409, 'Acțiunea cere confirmarea unui al doilea membru al comisiei: cere-o din panou, iar alt membru o aprobă')
  }
  const registerCnp = (id: string, cnp: string, credentialPubkey: string, method: 'ocr' | 'nfc') => {
    const s = ctx.get(id)
    if (openEnrollment) enrollOnRegistration(ctx, s, cnp)
    return register(ctx, s, cnp, credentialPubkey, method)
  }

  const head = (id: string) => {
    const last = ctx.get(id).board.at(-1)
    return last ? { seq: last.seq, hash: last.hash } : { seq: 0, hash: genesisHash(id) }
  }
  const publicRegistrations = (id: string) => [...ctx.get(id).registrations.values()].map(({ electionId: _e, replacedPrevious: _r, ...r }) => r)
  const publicMember = ({ token: _t, ...m }: CommissionMember & { token: string }) => m

  return {
    // serverul integrat face parte din aplicație: aceeași versiune, același protocol, nicio versiune minimă peste ea
    health: () => run(() => ({ ok: true, database: true, latencyMs: 0, protocolVersion: PROTOCOL_VERSION, minAppVersion: VERSION, serverVersion: VERSION })),
    // ───────────── public ─────────────
    listElections: () => run(() => [...ctx.store.values()].map(ctx.snapshot)),
    getElection: (id) => run(() => ctx.snapshot(ctx.get(id))),
    getBoard: (id) => run(() => clone(ctx.get(id).board)),
    getBoardPage: (id, page, size) =>
      run(() => {
        const board = ctx.get(id).board
        const newestFirst = [...board].reverse()
        const start = Math.max(0, page - 1) * size
        return clone({ entries: newestFirst.slice(start, start + size), total: board.length, page, size })
      }),
    findBallot: (id, code) =>
      run(() => {
        const needle = normalizeTrackingCode(code)
        const entry = ctx.get(id).board.find((b) => b.hash === needle)
        if (!entry) throw new ApiError(404, 'Niciun buletin cu acest cod de urmărire')
        return clone(entry)
      }),
    findBallotByCredential: (id, pubkey) =>
      run(() => {
        const needle = pubkey.trim().toLowerCase()
        // ultimul vot al credentialului (cu revotul pot fi mai multe)
        const entry = [...ctx.get(id).board].reverse().find((b) => b.credentialPubkey === needle)
        if (!entry) throw new ApiError(404, 'Acest credential nu a votat la acest scrutin')
        return clone(entry)
      }),
    getBoardHead: (id) => run(() => head(id)),
    getRegistrations: (id) => run(() => clone(publicRegistrations(id))),
    getTally: (id) =>
      run(() => {
        const s = ctx.get(id)
        return clone({ aggregate: s.aggregate, partials: [...s.partials.values()] })
      }),
    getResult: (id) =>
      run(() => {
        const s = ctx.get(id)
        if (!s.result) throw new ApiError(404, 'Rezultatul nu a fost publicat încă')
        return clone(s.result)
      }),
    getAuditedBallot: (id, code) =>
      run(() => {
        const s = ctx.get(id)
        const normalized = normalizeAuditCode(code)
        const found = normalized ? s.audited.find((a) => a.code === normalized) : undefined
        if (!found) throw new ApiError(404, 'Nu există un buletin auditat cu acest cod')
        return clone(found)
      }),
    getAuditBundle: (id) =>
      run(() => {
        const s = ctx.get(id)
        return clone({
          election: ctx.snapshot(s),
          registrations: publicRegistrations(id),
          board: s.board,
          tally: { aggregate: s.aggregate, partials: [...s.partials.values()] },
          result: s.result,
          head: head(id),
          auditLog: s.auditChain,
          // serverul integrat nu cere marcă de timp (merge și fără internet): pasul apare sărit
          timestamp: null,
        })
      }),

    // ───────────── comisia ─────────────
    createElection: (input) =>
      run(() => {
        if (!input.title.trim()) throw new ApiError(400, 'Titlul este obligatoriu')
        if (input.trustees.length < 1) throw new ApiError(400, 'Este necesar cel puțin un trustee')
        validateInterval(input.opensAt, input.closesAt)
        const { state, tokens } = ctx.newState(input)
        ctx.store.set(state.data.id, state)
        ctx.log(state, 'comisie', 'election.create', { title: input.title })
        return { election: ctx.snapshot(state), trusteeTokens: tokens }
      }),
    updateElection: (id, input) =>
      run(() => {
        const s = ctx.get(id)
        updateElection(ctx, s, input)
        return ctx.snapshot(s)
      }),
    deleteElection: (id) => run(() => deleteElection(ctx, ctx.get(id))),
    importEligible: (id, csv) => run(() => importCsv(ctx, ctx.get(id), csv)),
    removeEligible: (id, csv) => run(() => removeCsv(ctx, ctx.get(id), csv)),
    checkElectronicVoters: (id, csv) => run(() => electronicVotersCsv(ctx, ctx.get(id), csv)),
    openElection: (id) =>
      run(() => {
        const s = ctx.get(id)
        openElection(ctx, s)
        return ctx.snapshot(s)
      }),
    closeElection: (id) =>
      run(() => {
        direct()
        const s = ctx.get(id)
        closeByCommission(ctx, s)
        return ctx.snapshot(s)
      }),
    cancelElection: (id, reason) =>
      run(() => {
        direct()
        const s = ctx.get(id)
        cancelElection(ctx, s, reason)
        return ctx.snapshot(s)
      }),
    purgeIdentityData: (id, confirm) =>
      run(() => {
        direct()
        const s = ctx.get(id)
        if (confirm !== id) throw new ApiError(400, 'Ca să confirmi ștergerea definitivă, scrie ID-ul scrutinului')
        purgeIdentity(ctx, s)
        return ctx.snapshot(s)
      }),
    listActions: (id) => run(() => clone(ctx.get(id).actions)),
    requestAction: (id, input) => run(() => clone(requestAction(ctx, ctx.get(id), input, me()))),
    approveAction: (id, actionId) =>
      run(() => {
        const s = ctx.get(id)
        approveAction(ctx, s, actionId, me())
        return ctx.snapshot(s)
      }),
    rejectAction: (id, actionId) => run(() => clone(rejectAction(ctx, ctx.get(id), actionId, me()))),
    getAuditLog: (id) => run(() => clone(ctx.get(id).audit)),
    // serverul integrat nu emite sesiuni separate: token-ul verificat e chiar „sesiunea” (demonstrație, un singur browser)
    adminLogin: (token) => run(() => ({ token, expiresAt: new Date(Date.now() + 12 * 3600_000).toISOString(), admin: adminFor(token) })),
    adminLogout: () => run(() => undefined),
    checkAdmin: () => run(() => ({ ...me(), dualControl, sessionExpiresAt: null })),
    listMembers: () => run(() => [...ctx.members.values()].map(publicMember)),
    createMember: (input) =>
      run(() => {
        if (!input.name.trim()) throw new ApiError(400, 'Numele este obligatoriu')
        if (input.role !== 'comisie' && input.role !== 'observator') throw new ApiError(400, 'Rolul e „comisie” sau „observator”')
        const member = {
          id: `m-${randomToken().slice(0, 6)}`,
          name: input.name.trim(),
          role: input.role,
          token: randomToken(),
          createdAt: new Date().toISOString(),
          revokedAt: null,
        }
        ctx.members.set(member.id, member)
        return { ...member }
      }),
    revokeMember: (id) =>
      run(() => {
        const m = ctx.members.get(id)
        if (!m) throw new ApiError(404, 'Membrul nu există')
        m.revokedAt = new Date().toISOString()
      }),

    // ───────────── trustees ─────────────
    commitTrusteeKey: (id, token, input) =>
      run(() => {
        const s = ctx.get(id)
        const t = trusteeForToken(s, token)
        if (input.trusteeId !== undefined && input.trusteeId !== t.id) throw new ApiError(403, 'Token-ul aparține altui trustee')
        commitKey(ctx, s, t.id, input.commitment)
        return ctx.snapshot(s)
      }),
    submitTrusteeKey: (id, token, key) =>
      run(() => {
        const s = ctx.get(id)
        const t = trusteeForToken(s, token)
        if (key.trusteeId !== t.id) throw new ApiError(403, 'Token-ul aparține altui trustee')
        submitKey(ctx, s, t.id, key.publicKeyShare, key.proof)
        return ctx.snapshot(s)
      }),
    submitTrusteeDealing: (id, token, dealing) =>
      run(() => {
        const s = ctx.get(id)
        const t = trusteeForToken(s, token)
        if (dealing.trusteeId !== undefined && dealing.trusteeId !== t.id) throw new ApiError(403, 'Token-ul aparține altui trustee')
        submitDealing(ctx, s, t.id, dealing)
        return ctx.snapshot(s)
      }),
    confirmTrusteeShares: (id, token, input) =>
      run(() => {
        const s = ctx.get(id)
        const t = trusteeForToken(s, token)
        confirmShares(ctx, s, t.id, input)
        return ctx.snapshot(s)
      }),
    submitPartialDecryption: (id, token, partial) =>
      run(() => {
        const s = ctx.get(id)
        const t = trusteeForToken(s, token)
        submitPartial(ctx, s, t.id, partial)
        return ctx.snapshot(s)
      }),

    // ───────────── alegătorul ─────────────
    registerOcr: (id, input) => run(() => registerCnp(id, input.cnp, input.credentialPubkey, 'ocr')),
    requestNfcChallenge: (id) =>
      run(() => {
        const s = ctx.get(id)
        if (s.data.status !== 'draft' && s.data.status !== 'open') throw new ApiError(409, 'Înregistrarea s-a închis pentru acest scrutin')
        const challengeId = `nfc-${randomToken().slice(0, 24)}`
        const challenge = bytesToBase64(crypto.getRandomValues(new Uint8Array(8)))
        const expiresAt = Date.now() + 300_000
        ctx.nfcChallenges.set(challengeId, { electionId: id, challenge, expiresAt, used: false })
        return { id: challengeId, challenge, expiresAt: new Date(expiresAt).toISOString() }
      }),
    registerNfc: (id, input) =>
      run(() => {
        // Passive Authentication nu se face în simulator: SOD-ul se verifică doar pe serverul real.
        const s = ctx.get(id)
        const chip = input.chip
        if (chip?.aaChallengeId) {
          // provocarea serverului: de unică folosință, pentru acest scrutin, înainte să expire
          const c = ctx.nfcChallenges.get(chip.aaChallengeId)
          const reason =
            !c || c.electionId !== id ? 'nu există la acest scrutin' : c.used ? 'a fost deja folosită' : c.expiresAt <= Date.now() ? 'a expirat' : null
          if (reason || !c) throw new ApiError(400, `Provocarea pentru Active Authentication ${reason}. Citește din nou cipul.`, 'AA_CHALLENGE_INVALID')
          c.used = true
          if (chip.aaChallenge && chip.aaChallenge !== c.challenge)
            throw new ApiError(400, 'Cipul a semnat altă provocare decât cea dată de server', 'AA_CHALLENGE_INVALID')
          if (!chip.dg15 || !chip.aaSignature) throw new ApiError(400, 'Lipsesc DG15 sau semnătura cipului peste provocarea serverului', 'AA_INVALID')
        } else if (s.data.requireNfc) {
          // ca pe serverul real; aici grupurile de date vin din ce a citit telefonul (SOD-ul nu se verifică)
          if (chip?.dataGroups?.includes(15)) {
            throw new ApiError(
              400,
              'Documentul are Active Authentication (DG15): la acest scrutin, cipul trebuie să semneze provocarea serverului chiar la înscriere. Citește din nou cipul din aplicație.',
              'AA_CHALLENGE_REQUIRED',
            )
          }
          if (s.data.activeAuthentication === 'required') {
            throw new ApiError(400, 'Scrutinul cere Active Authentication, dar documentul nu o are (DG15 lipsește din SOD)', 'AA_UNSUPPORTED')
          }
        }
        let mrz
        try {
          mrz = parseMrz(mrzFromDg1(base64ToBytes(input.dg1)))
        } catch (err) {
          throw new ApiError(400, err instanceof Error ? err.message : 'DG1 invalid')
        }
        if (!mrz?.valid || !mrz.cnp) throw new ApiError(400, 'DG1 nu conține un MRZ valid cu CNP')
        const registration = registerCnp(id, mrz.cnp, input.credentialPubkey, 'nfc')
        // Chip Authentication o face oricum telefonul; semnătura cipului (Active Authentication) o verifică
        // doar serverul real, deci aici nu se pretinde
        return input.chip?.chipAuthentication === 'ok' && input.chip.dg14 ? { ...registration, chipCheck: 'chip-authentication' as const } : registration
      }),
    authChallenge: (id, credentialPubkey) =>
      run(() => {
        const s = ctx.get(id)
        if (!s.registrations.has(credentialPubkey)) throw new ApiError(403, 'Credential neînregistrat la acest scrutin')
        const challengeId = randomToken()
        const nonce = randomToken()
        const expiresAt = Date.now() + 120_000
        ctx.challenges.set(challengeId, { electionId: id, credentialPubkey, nonce, expiresAt })
        return { challengeId, nonce, expiresAt: new Date(expiresAt).toISOString() }
      }),
    authVerify: (challengeId, signature) =>
      run(() => {
        const c = ctx.challenges.get(challengeId)
        ctx.challenges.delete(challengeId)
        if (!c || c.expiresAt < Date.now()) throw new ApiError(401, 'Provocare expirată sau necunoscută')
        if (!verifySignature(c.credentialPubkey, authMessage(c.electionId, c.credentialPubkey, c.nonce), signature)) {
          throw new ApiError(401, 'Semnătura provocării nu e validă')
        }
        const token = randomToken()
        const expiresAt = Date.now() + 10 * 60_000
        ctx.sessions.set(token, { electionId: c.electionId, credentialPubkey: c.credentialPubkey, expiresAt })
        return { token, expiresAt: new Date(expiresAt).toISOString() }
      }),
    castBallot: (id, ballot, sessionToken) =>
      run(() => {
        const session = ctx.sessions.get(sessionToken)
        if (!session || session.expiresAt < Date.now()) throw new ApiError(401, 'Sesiune expirată; autentifică-te din nou')
        if (session.electionId !== id || session.credentialPubkey !== ballot.credentialPubkey) {
          throw new ApiError(403, 'Sesiunea aparține altui credential')
        }
        const entry = cast(ctx, ctx.get(id), ballot)
        ctx.sessions.delete(sessionToken)
        return { seq: entry.seq, trackingCode: entry.hash, ballotHash: entry.ballotHash, receivedAt: entry.receivedAt }
      }),
    publishAuditedBallot: (id, input) =>
      run(() => {
        const s = ctx.get(id)
        if (s.data.status !== 'open' || !s.data.publicKey) throw new ApiError(409, 'Buletinele se auditează doar cât votul e deschis')
        const parsed = parseAuditedBallot(input, s.data.candidates.length, contestSizes(s.data).length)
        let code = newAuditCode()
        while (s.audited.some((a) => a.code === code)) code = newAuditCode()
        const audited = { ...parsed, code, electionId: id, createdAt: new Date().toISOString() }
        s.audited.push(audited)
        return clone(audited)
      }),
  }
}
