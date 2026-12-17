// Regulile serverului, aplicate pe starea din memorie: aceleași verificări și
// aceleași mesaje ca în apps/backend, cu criptografia reală din @evoting/crypto.

import { parseActiveAuthentication } from '../active-authentication.js'
import {
  appendEntry,
  ballotHash,
  checkComplaint,
  checkDealing,
  combinePartialDecryptions,
  combinePublicKeys,
  computeAggregate,
  countedEntries,
  dealShares,
  generateCredential,
  generateTrusteeKey,
  keyCommitment,
  matchesCommitment,
  isCredentialPubkey,
  lagrangeCoefficients,
  makeComplaint,
  openShare,
  partialDecrypt,
  signRegistration,
  thresholdKey,
  verificationKey,
  verifyBallot,
  verifyPartialDecryption,
  verifyTrusteeKey,
  type Ballot,
  type DkgComplaint,
  type DkgDealing,
  type DkgParticipant,
  type PartialDecryption,
} from '@evoting/crypto'
import {
  ApiError,
  type AdminIdentity,
  type Election,
  type EligibleImportResult,
  type EligibleRemoveResult,
  type ElectronicVotersResult,
  type PendingAction,
  type Registration,
  type RequestActionInput,
  type RegistrationMethod,
  type TrustLevel,
  type UpdateElectionInput,
} from '../contract/index.js'
import { plural } from '../format.js'
import { buildBallot, contestGroups, contestsInput } from '../contests.js'
import { parseQuorum } from '../quorum.js'
import { electronicVotersRefusal } from '../electronic-voters.js'
import { isValidCnp, parseCnpList, parseCnpRows } from '../identity/cnp.js'
import { electionParams, prepareBallot } from '../voter.js'
import { pickWeighted, randomToken } from './random.js'
import { contestInputs, type ElectionState, type MockContext } from './state.js'

const TRUST_RANK: Record<TrustLevel, number> = { optic: 1, criptografic: 2 }

/** Cu revotul permis, câte voturi poate trimite un credential (ca pe serverul real). */
export const MAX_VOTES_PER_CREDENTIAL = 10

/**
 * O alegere la întâmplare pentru alegătorii simulați: o poziție (un scrutin) sau câte una în fiecare scrutin
 * de pe buletin. `weights` (doar la un scrutin) favorizează unele opțiuni.
 */
export function randomChoice(rand: () => number, election: Pick<Election, 'contests' | 'candidates'>, weights?: number[]): number | number[] {
  const groups = contestGroups(election)
  if (groups.length === 1) return pickWeighted(rand, weights ?? election.candidates.map(() => 1))
  return groups.map(
    (g) =>
      g.candidates[
        pickWeighted(
          rand,
          g.candidates.map(() => 1),
        )
      ].position,
  )
}

// ───────────── scrutinul (comisia) ─────────────

export function validateInterval(opensAt: string, closesAt: string) {
  if (!(new Date(closesAt) > new Date(opensAt))) throw new ApiError(400, 'Închiderea trebuie să fie după deschidere')
}

/** Doar în `draft`: titlul, intervalul, candidații și votul alb. Trustees rămân (au token-uri emise). */
export function updateElection(ctx: MockContext, s: ElectionState, input: UpdateElectionInput) {
  if (s.data.status !== 'draft') throw new ApiError(409, 'Scrutinul se poate modifica doar în configurare')
  const title = input.title ?? s.data.title
  if (!title.trim()) throw new ApiError(400, 'Titlul este obligatoriu')
  const opensAt = input.opensAt ?? s.data.opensAt
  const closesAt = input.closesAt ?? s.data.closesAt
  validateInterval(opensAt, closesAt)
  if (input.candidates || input.contests || input.allowBlank !== undefined) {
    const contests = input.candidates || input.contests ? contestsInput(input, title) : contestInputs(s.data)
    const allowBlank = input.allowBlank ?? s.data.candidates.some((c) => c.kind === 'blank')
    Object.assign(s.data, buildBallot(s.data.id, contests, allowBlank))
  } else if (s.data.contests.length === 1) {
    // scrutinul unic de pe buletin poartă titlul scrutinului
    s.data.contests[0].title = title
  }
  s.data.title = title
  s.data.opensAt = opensAt
  s.data.closesAt = closesAt
  if (input.requireNfc !== undefined) s.data.requireNfc = input.requireNfc === true
  if (input.activeAuthentication !== undefined) s.data.activeAuthentication = parseActiveAuthentication(input.activeAuthentication)
  if (input.quorum !== undefined) s.data.quorum = parseQuorum(input.quorum)
  if (input.allowRevote !== undefined) s.data.allowRevote = input.allowRevote === true
  ctx.log(s, 'comisie', 'election.update', { title, candidates: s.data.candidates.length, requireNfc: s.data.requireNfc })
}

export function deleteElection(ctx: MockContext, s: ElectionState) {
  if (s.data.status !== 'draft') throw new ApiError(409, 'Se pot șterge doar scrutinele în configurare')
  ctx.store.delete(s.data.id)
}

export function openElection(ctx: MockContext, s: ElectionState, now = Date.now()) {
  if (s.data.status !== 'draft') throw new ApiError(409, 'Scrutinul nu este în configurare')
  const missing = s.data.trustees.filter((t) => !t.publicKeyShare).length
  if (missing > 0) throw new ApiError(409, missing === 1 ? 'Lipsește cheia unui trustee' : `Lipsesc cheile de la ${plural(missing, 'trustee', 'trustees')}`)
  if (s.data.threshold !== null) {
    const pending = s.data.trustees.filter((t) => !t.dkg || !t.dkgConfirmed).length
    if (pending > 0)
      throw new ApiError(409, `Generarea distribuită a cheii nu e gata: ${plural(pending, 'trustee', 'trustees')} n-au trimis sau confirmat părțile`)
  }
  if (s.eligible.size === 0) throw new ApiError(409, 'Lista alegătorilor eligibili este goală')
  if (new Date(s.data.closesAt).getTime() <= now) throw new ApiError(409, 'Data închiderii a trecut deja; modifică intervalul scrutinului')
  s.data.status = 'open'
  ctx.log(s, 'comisie', 'election.open')
}

/** Anularea, ca pe serverul real: doar deschis sau închis, cu motiv; starea nu se mai schimbă. */
export function cancelElection(ctx: MockContext, s: ElectionState, reason: string) {
  const why = reason.trim()
  if (why.length < 5) throw new ApiError(400, 'Motivul anulării trebuie explicat (cel puțin 5 caractere)')
  if (s.data.status !== 'open' && s.data.status !== 'closed') {
    throw new ApiError(
      409,
      s.data.status === 'draft' ? 'Un scrutin în configurare nu se anulează: se modifică sau se șterge' : 'Scrutinul nu mai poate fi anulat',
    )
  }
  const from = s.data.status
  s.data.status = 'cancelled'
  s.data.cancellation = { at: new Date().toISOString(), reason: why.slice(0, 500) }
  ctx.log(s, 'comisie', 'election.cancel', { reason: s.data.cancellation.reason, from })
}

/** Ce face serverul la closesAt, fără intervenția comisiei. */
export function autoClose(ctx: MockContext, now = Date.now()) {
  for (const s of ctx.store.values()) {
    if (s.data.status === 'open' && new Date(s.data.closesAt).getTime() <= now) {
      close(s)
      ctx.log(s, 'server', 'election.close', { ballots: s.board.length, automatic: true })
    }
  }
}

// ───────────── trustees ─────────────

/** Protocolul 2 (A4): angajamentul cheii, înaintea ei; ca la serverul real. */
export function commitKey(ctx: MockContext, s: ElectionState, trusteeId: string, commitment: string) {
  if (s.data.protocolVersion < 2) throw new ApiError(409, 'Scrutinul folosește protocolul vechi: cheia se trimite direct')
  if (s.data.status !== 'draft') throw new ApiError(409, 'Angajamentele se trimit doar în configurare')
  const t = s.data.trustees.find((x) => x.id === trusteeId)!
  if (t.keyCommitment) throw new ApiError(409, 'Trustee-ul și-a publicat deja angajamentul cheii')
  const value = typeof commitment === 'string' ? commitment.toLowerCase() : ''
  if (!/^[0-9a-f]{64}$/.test(value)) throw new ApiError(400, 'Angajamentul e un hash SHA-256 (64 de caractere hex)')
  t.keyCommitment = value
  ctx.log(s, `trustee:${trusteeId}`, 'trustee.commit', { commitment: value })
}

export function submitKey(ctx: MockContext, s: ElectionState, trusteeId: string, publicKeyShare: string, proof: { c: string; s: string }) {
  if (s.data.status !== 'draft') throw new ApiError(409, 'Cheile se trimit doar în configurare')
  const t = s.data.trustees.find((x) => x.id === trusteeId)!
  if (t.publicKeyShare) throw new ApiError(409, 'Trustee-ul și-a trimis deja cheia')
  if (!verifyTrusteeKey(s.data.id, { trusteeId, publicKeyShare, proof })) throw new ApiError(400, 'Dovada Schnorr a cheii nu e validă')
  if (s.data.protocolVersion >= 2) {
    const waiting = s.data.trustees.filter((x) => !x.keyCommitment)
    if (waiting.length) {
      throw new ApiError(409, `Cheia se trimite după ce toți trustees și-au publicat angajamentul; mai lipsește de la ${waiting.map((x) => x.name).join(', ')}`)
    }
    if (!matchesCommitment(s.data.id, { trusteeId, publicKeyShare, proof }, t.keyCommitment)) {
      throw new ApiError(400, 'Cheia nu corespunde angajamentului publicat înainte')
    }
  }
  t.publicKeyShare = publicKeyShare
  t.keyProof = proof
  if (s.data.trustees.every((x) => x.publicKeyShare)) s.data.publicKey = combinePublicKeys(s.data.trustees.map((x) => x.publicKeyShare!))
  ctx.log(s, `trustee:${trusteeId}`, 'trustee.key', { publicKeyShare })
}

/** Trustees în ordinea indicilor 1…n, cu Yᵢ, așa cum îi vede protocolul t-din-n. */
export const dkgParticipants = (s: ElectionState): DkgParticipant[] =>
  s.data.trustees.map((t, k) => ({ trusteeId: t.id, index: k + 1, publicKeyShare: t.publicKeyShare ?? '' }))

const dealingOf = (t: ElectionState['data']['trustees'][number]): DkgDealing => ({ trusteeId: t.id, ...t.dkg! })

/** t-din-n, runda a doua: după toate cheile, fiecare trustee publică angajamentele și părțile criptate. */
export function submitDealing(ctx: MockContext, s: ElectionState, trusteeId: string, dealing: DkgDealing) {
  if (s.data.status !== 'draft') throw new ApiError(409, 'Părțile cheii se trimit doar în configurare')
  if (s.data.threshold === null) throw new ApiError(409, 'Scrutinul nu are prag t-din-n: decriptarea îi cere pe toți trustees')
  if (s.data.trustees.some((t) => !t.publicKeyShare)) throw new ApiError(409, 'Părțile se trimit după ce toți trustees și-au trimis cheia')
  const index = s.data.trustees.findIndex((x) => x.id === trusteeId)
  const t = s.data.trustees[index]
  if (t.dkg) throw new ApiError(409, 'Trustee-ul și-a trimis deja părțile')
  const participants = dkgParticipants(s)
  const problem = checkDealing({ ...dealing, trusteeId }, s.data.threshold, participants[index], participants)
  if (problem) throw new ApiError(400, `Părți respinse: ${problem}`)
  t.dkg = { commitments: dealing.commitments, shares: dealing.shares }
  ctx.log(s, `trustee:${trusteeId}`, 'trustee.dealing')
}

/** t-din-n, runda a treia: confirmarea părților primite sau o contestație verificabilă. */
export function confirmShares(ctx: MockContext, s: ElectionState, trusteeId: string, input: { ok?: boolean; complaint?: DkgComplaint }) {
  if (s.data.status !== 'draft') throw new ApiError(409, 'Părțile se confirmă doar în configurare')
  if (s.data.threshold === null) throw new ApiError(409, 'Scrutinul nu are prag t-din-n')
  if (s.data.trustees.some((t) => !t.dkg)) throw new ApiError(409, 'Confirmarea vine după ce toți trustees și-au trimis părțile')
  const participants = dkgParticipants(s)
  const me = participants.find((p) => p.trusteeId === trusteeId)!
  if (input.complaint) {
    const accused = s.data.trustees.find((x) => x.id === input.complaint!.against)
    if (!accused) throw new ApiError(400, 'Contestația privește un trustee necunoscut')
    const verdict = checkComplaint(
      s.data.id,
      me,
      participants.find((p) => p.trusteeId === accused.id)!,
      dealingOf(accused),
      input.complaint,
    )
    if (!verdict.justified) throw new ApiError(400, `Contestație respinsă: ${verdict.reason}`)
    // partea greșită se anulează: trustee-ul acuzat retrimite, iar toți confirmă din nou
    accused.dkg = null
    for (const x of s.data.trustees) {
      x.dkgConfirmed = false
      x.verificationKey = null
    }
    ctx.log(s, `trustee:${trusteeId}`, 'trustee.complaint', { against: accused.id, reason: verdict.reason })
    return
  }
  if (input.ok !== true) throw new ApiError(400, 'Se așteaptă { ok: true } sau { complaint }')
  s.data.trustees.find((x) => x.id === trusteeId)!.dkgConfirmed = true
  ctx.log(s, `trustee:${trusteeId}`, 'trustee.confirm')
  if (s.data.trustees.every((x) => x.dkgConfirmed)) {
    const dealings = s.data.trustees.map(dealingOf)
    participants.forEach((p, k) => (s.data.trustees[k].verificationKey = verificationKey(dealings, p.index)))
    ctx.log(s, 'server', 'election.dkg_complete', { threshold: s.data.threshold })
  }
}

/**
 * Trustees fără cheie își generează xᵢ aici, în locul CLI-ului; cheia secretă rămâne în simulator. La t-din-n,
 * fac și rundele 2 și 3 (părțile și confirmarea), cât timp au cheile în simulator.
 */
export function simulateKeys(ctx: MockContext, s: ElectionState) {
  // protocolul 2: întâi toate angajamentele, apoi cheile (cheile se păstrează între cei doi pași)
  const pending = new Map<string, ReturnType<typeof generateTrusteeKey>>()
  for (const t of s.data.trustees) {
    if (t.publicKeyShare) continue
    const generated = generateTrusteeKey(s.data.id, t.id)
    pending.set(t.id, generated)
    if (s.data.protocolVersion >= 2 && !t.keyCommitment) commitKey(ctx, s, t.id, keyCommitment(s.data.id, generated.publicKey))
  }
  for (const [trusteeId, { keyPair, publicKey }] of pending) {
    const t = s.data.trustees.find((x) => x.id === trusteeId)!
    // un angajament trimis înainte din afara simulatorului nu se potrivește cu cheia generată aici
    if (s.data.protocolVersion >= 2 && !matchesCommitment(s.data.id, publicKey, t.keyCommitment)) continue
    s.trusteeSecrets.set(trusteeId, keyPair)
    submitKey(ctx, s, trusteeId, publicKey.publicKeyShare, publicKey.proof)
  }
  if (s.data.threshold === null || s.data.trustees.some((t) => !t.publicKeyShare)) return
  const participants = dkgParticipants(s)
  for (const t of s.data.trustees) {
    const key = s.trusteeSecrets.get(t.id)
    if (!t.dkg && key) submitDealing(ctx, s, t.id, dealShares(s.data.id, key, s.data.threshold, participants))
  }
  if (s.data.trustees.some((t) => !t.dkg)) return
  for (const [k, t] of s.data.trustees.entries()) {
    // după o contestație întemeiată, partea greșită e anulată: confirmările așteaptă retrimiterea ei
    if (s.data.trustees.some((d) => !d.dkg)) return
    const key = s.trusteeSecrets.get(t.id)
    if (t.dkgConfirmed || !key) continue
    const bad = s.data.trustees.find((d, i) => !openShare(s.data.id, key, participants[k], participants[i], dealingOf(d)).ok)
    confirmShares(ctx, s, t.id, bad ? { complaint: makeComplaint(s.data.id, key, participants[s.data.trustees.indexOf(bad)]) } : { ok: true })
  }
}

export function trusteeForToken(s: ElectionState, token: string) {
  for (const [trusteeId, t] of s.trusteeTokens) if (t === token) return s.data.trustees.find((x) => x.id === trusteeId)!
  throw new ApiError(401, 'Token de trustee invalid')
}

// ───────────── eligibili și înregistrare ─────────────

export function addEligible(ctx: MockContext, s: ElectionState, cnps: string[]) {
  for (const cnp of cnps) {
    const h = ctx.hmac(s, cnp)
    if (!s.eligible.has(h)) {
      s.eligible.add(h)
      s.testCnps.push(cnp)
    }
  }
}

/** CSV cu un CNP pe linie, ca la serverul real: se păstrează HMAC-ul (și, doar aici, CNP-ul pentru uneltele de test). */
export function importCsv(ctx: MockContext, s: ElectionState, csv: string): EligibleImportResult {
  if (s.data.status !== 'draft' && s.data.status !== 'open') throw new ApiError(409, 'Lista se poate completa doar înainte de închiderea votului')
  const { valid, invalid } = parseCnpList(csv)
  const result: EligibleImportResult = { imported: 0, duplicates: 0, invalid }
  for (const value of valid) {
    const h = ctx.hmac(s, value)
    if (s.eligible.has(h)) {
      result.duplicates++
      continue
    }
    s.eligible.add(h)
    s.testCnps.push(value)
    result.imported++
  }
  ctx.log(s, 'comisie', 'eligible.import', { imported: result.imported, duplicates: result.duplicates, invalid: result.invalid.length })
  return result
}

/** Scoaterea din listă, ca la serverul real: cine s-a înregistrat și n-a votat își pierde și înregistrarea; cine a votat rămâne. */
export function removeCsv(ctx: MockContext, s: ElectionState, csv: string): EligibleRemoveResult {
  if (s.data.status !== 'draft' && s.data.status !== 'open') throw new ApiError(409, 'Lista se poate modifica doar înainte de închiderea votului')
  const { valid, invalid } = parseCnpList(csv)
  const result: EligibleRemoveResult = { removed: 0, registrationsRemoved: 0, notFound: 0, voted: 0, invalid }
  for (const cnp of new Set(valid)) {
    const h = ctx.hmac(s, cnp)
    const credential = s.registeredHmacs.get(h)
    if (credential && s.board.some((e) => e.credentialPubkey === credential)) {
      result.voted++
      continue
    }
    if (!s.eligible.delete(h)) {
      result.notFound++
      continue
    }
    if (credential) {
      s.registeredHmacs.delete(h)
      s.registrations.delete(credential)
      result.registrationsRemoved++
    }
    s.testCnps = s.testCnps.filter((x) => x !== cnp)
    result.removed++
  }
  ctx.log(s, 'comisie', 'eligible.remove', { ...result, invalid: invalid.length })
  return result
}

// ───────────── confirmarea dublă (doi membri diferiți) ─────────────

/** Cât rămâne valabilă o cerere neaprobată. */
export const ACTION_TTL_MS = 30 * 60_000

/** Închiderea de către comisie (direct sau după aprobare). */
export function closeByCommission(ctx: MockContext, s: ElectionState, actor = 'comisie', extra: Record<string, unknown> = {}) {
  if (s.data.status !== 'open') throw new ApiError(409, 'Scrutinul nu este deschis')
  close(s)
  ctx.log(s, actor, 'election.close', { ballots: s.board.length, ...extra })
}

/** Cererea unei acțiuni ireversibile, ca la serverul real: validată acum, executată la aprobare. */
export function requestAction(ctx: MockContext, s: ElectionState, input: RequestActionInput, by: AdminIdentity): PendingAction {
  if (by.role !== 'comisie') throw new ApiError(403, 'Doar membrii comisiei pot cere această acțiune; observatorii doar citesc')
  const action = input?.action
  let reason: string | null = null
  if (action === 'close') {
    if (s.data.status !== 'open') throw new ApiError(409, 'Scrutinul nu este deschis')
  } else if (action === 'cancel') {
    reason = String(input.reason ?? '').trim()
    if (reason.length < 5) throw new ApiError(400, 'Motivul anulării trebuie explicat (cel puțin 5 caractere)')
    if (s.data.status !== 'open' && s.data.status !== 'closed') throw new ApiError(409, 'Scrutinul nu mai poate fi anulat')
  } else if (action === 'purge') {
    if (input.confirm !== s.data.id) throw new ApiError(400, 'Ca să confirmi ștergerea definitivă, scrie ID-ul scrutinului')
    if (s.data.purgedAt) throw new ApiError(409, 'Datele de identitate ale scrutinului au fost deja șterse')
    if (s.data.status !== 'tallied' && s.data.status !== 'cancelled')
      throw new ApiError(409, 'Datele de identitate se șterg doar după rezultat (sau după anulare)')
  } else throw new ApiError(400, 'Acțiunea e „close”, „cancel” sau „purge”')
  expireActions(s)
  if (s.actions.some((a) => a.status === 'pending' && a.action === action)) throw new ApiError(409, 'Există deja o cerere în așteptare pentru această acțiune')
  const now = Date.now()
  const pending: PendingAction = {
    id: `act-${randomToken().slice(0, 8)}`,
    electionId: s.data.id,
    action,
    reason,
    requestedBy: { id: by.id, name: by.name },
    requestedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + ACTION_TTL_MS).toISOString(),
    status: 'pending',
    decidedBy: null,
    decidedAt: null,
    error: null,
  }
  s.actions.unshift(pending)
  ctx.log(s, `comisie:${by.name}`, 'action.requested', { id: pending.id, action, reason })
  return pending
}

function expireActions(s: ElectionState) {
  for (const a of s.actions) if (a.status === 'pending' && Date.parse(a.expiresAt) <= Date.now()) a.status = 'expired'
}

function pendingAction(s: ElectionState, actionId: string): PendingAction {
  expireActions(s)
  const a = s.actions.find((x) => x.id === actionId)
  if (!a) throw new ApiError(404, 'Cererea nu există')
  if (a.status !== 'pending') throw new ApiError(409, a.status === 'expired' ? 'Cererea a expirat; trebuie făcută din nou' : 'Cererea a fost deja hotărâtă')
  return a
}

/** Al doilea membru aprobă: acțiunea se execută, cu ambii membri în jurnal. */
export function approveAction(ctx: MockContext, s: ElectionState, actionId: string, by: AdminIdentity) {
  if (by.role !== 'comisie') throw new ApiError(403, 'Doar membrii comisiei pot aproba; observatorii doar citesc')
  const a = pendingAction(s, actionId)
  if (a.requestedBy.id === by.id) throw new ApiError(403, 'Cererea trebuie aprobată de alt membru al comisiei decât cel care a făcut-o')
  a.status = 'approved'
  a.decidedBy = { id: by.id, name: by.name }
  a.decidedAt = new Date().toISOString()
  ctx.log(s, `comisie:${by.name}`, 'action.approved', { id: a.id, action: a.action, requestedBy: a.requestedBy.name })
  const extra = { requestedBy: a.requestedBy.name, approvedBy: by.name }
  try {
    if (a.action === 'close') closeByCommission(ctx, s, `comisie:${by.name}`, extra)
    else if (a.action === 'cancel') cancelElection(ctx, s, a.reason ?? '')
    else purgeIdentity(ctx, s)
  } catch (err) {
    a.status = 'failed'
    a.error = err instanceof Error ? err.message : String(err)
    throw err
  }
}

/** Respingerea (de alt membru) sau retragerea (de cel care a cerut). */
export function rejectAction(ctx: MockContext, s: ElectionState, actionId: string, by: AdminIdentity): PendingAction {
  if (by.role !== 'comisie') throw new ApiError(403, 'Doar membrii comisiei pot respinge; observatorii doar citesc')
  const a = pendingAction(s, actionId)
  a.status = a.requestedBy.id === by.id ? 'withdrawn' : 'rejected'
  a.decidedBy = { id: by.id, name: by.name }
  a.decidedAt = new Date().toISOString()
  ctx.log(s, `comisie:${by.name}`, a.status === 'withdrawn' ? 'action.withdrawn' : 'action.rejected', { id: a.id, action: a.action })
  return a
}

/**
 * GDPR, ca la serverul real: după rezultat sau anulare, lista de eligibili și legătura persoană–credential se șterg
 * definitiv; registrul și tot ce se verifică public rămân. Serverul integrat nu are perioadă de contestații.
 */
export function purgeIdentity(ctx: MockContext, s: ElectionState) {
  if (s.data.purgedAt) throw new ApiError(409, 'Datele de identitate ale scrutinului au fost deja șterse')
  if (s.data.status !== 'tallied' && s.data.status !== 'cancelled')
    throw new ApiError(409, 'Datele de identitate se șterg doar după rezultat (sau după anulare)')
  const result = { eligibleDeleted: s.eligible.size, registrationsUnlinked: s.registeredHmacs.size }
  s.purgedEligible = s.eligible.size
  s.eligible.clear()
  s.registeredHmacs.clear()
  s.testCnps = []
  s.data.purgedAt = new Date().toISOString()
  ctx.log(s, 'comisie', 'election.purge', result)
}

/** Cine a votat electronic, ca la serverul real: doar după închiderea votului electronic; în jurnal, doar numerele. */
export function electronicVotersCsv(ctx: MockContext, s: ElectionState, csv: string): ElectronicVotersResult {
  const refusal = electronicVotersRefusal(s.data.status)
  if (refusal) throw new ApiError(409, refusal)
  if (s.data.purgedAt)
    throw new ApiError(409, 'Datele de identitate ale scrutinului au fost șterse după perioada de contestații: lista nu mai poate fi verificată')
  const { rows, invalid } = parseCnpRows(csv)
  const voters = new Set(s.board.map((e) => e.credentialPubkey))
  const votedHmacs = new Set<string>()
  const checked = new Set<string>()
  const votedLines: number[] = []
  for (const { line, cnp } of rows) {
    const h = ctx.hmac(s, cnp)
    checked.add(h)
    const credential = s.registeredHmacs.get(h)
    if (credential && voters.has(credential)) {
      votedLines.push(line)
      votedHmacs.add(h)
    }
  }
  const result: ElectronicVotersResult = { checked: checked.size, voted: votedHmacs.size, votedLines, invalid }
  ctx.log(s, 'comisie', 'voters.electronic', { checked: result.checked, voted: result.voted, invalid: invalid.length })
  return result
}

/**
 * Înregistrarea. Dacă persoana e deja înregistrată și n-a votat, credentialul vechi se înlocuiește
 * (de exemplu după schimbarea telefonului), dar doar cu același nivel de încredere sau mai mare.
 */
export function register(ctx: MockContext, s: ElectionState, cnp: string, credentialPubkey: string, method: RegistrationMethod): Registration {
  if (s.data.status !== 'draft' && s.data.status !== 'open') throw new ApiError(409, 'Înregistrarea s-a închis pentru acest scrutin')
  if (s.data.requireNfc && method !== 'nfc') throw new ApiError(403, 'Acest scrutin acceptă doar înregistrarea cu cartea electronică (NFC)')
  if (!isValidCnp(cnp)) throw new ApiError(400, 'CNP invalid')
  if (!isCredentialPubkey(credentialPubkey)) throw new ApiError(400, 'Cheia de credential nu e o cheie Ed25519 validă')
  const h = ctx.hmac(s, cnp)
  if (!s.eligible.has(h)) throw new ApiError(403, 'CNP-ul nu figurează în lista alegătorilor eligibili')
  if (s.registrations.has(credentialPubkey)) throw new ApiError(409, 'Credentialul este deja folosit')
  const trustLevel: TrustLevel = method === 'nfc' ? 'criptografic' : 'optic'
  let replacedPrevious = false
  const previous = s.registeredHmacs.get(h)
  if (previous) {
    if (s.board.some((e) => e.credentialPubkey === previous)) throw new ApiError(409, 'Persoana a votat deja; credentialul nu mai poate fi înlocuit')
    const old = s.registrations.get(previous)!
    if (TRUST_RANK[trustLevel] < TRUST_RANK[old.trustLevel]) {
      throw new ApiError(409, 'Înregistrarea existentă are un nivel de încredere mai mare (NFC); reînregistrează-te tot prin NFC')
    }
    s.registrations.delete(previous)
    replacedPrevious = true
  }
  const registration: Registration = { electionId: s.data.id, credentialPubkey, method, trustLevel, registeredAt: new Date().toISOString() }
  s.registeredHmacs.set(h, credentialPubkey)
  // autoritatea de înregistrare semnează credentialul (pe serverul real, cu REGISTRAR_SECRET_KEY)
  const registrarSignature = s.data.registrarPublicKey ? signRegistration(ctx.registrar.secretKey, s.data.id, credentialPubkey) : null
  s.registrations.set(credentialPubkey, { ...registration, registrarSignature })
  ctx.log(s, 'alegător', replacedPrevious ? 'voter.reregister' : 'voter.register', { credentialPubkey, method })
  return replacedPrevious ? { ...registration, replacedPrevious } : registration
}

/**
 * Înscrierea deschisă, doar pe serverul integrat în aplicație (modul demonstrativ): un CNP valid care nu e
 * în listă devine eligibil chiar la înregistrare, ca oricine să poată vota cu propriul buletin. Pe serverul
 * real nu există așa ceva: lista o importă comisia, iar un CNP care nu e în ea primește 403.
 */
export function enrollOnRegistration(ctx: MockContext, s: ElectionState, cnp: string) {
  if (s.data.status !== 'draft' && s.data.status !== 'open') return
  if (!isValidCnp(cnp)) return
  const h = ctx.hmac(s, cnp)
  if (s.eligible.has(h)) return
  s.eligible.add(h)
  ctx.log(s, 'server', 'eligible.enroll', { imported: 1 })
}

/** Un CNP eligibil, încă neînregistrat, sau null. */
export const freshCnp = (ctx: MockContext, s: ElectionState) => s.testCnps.find((cnp) => !s.registeredHmacs.has(ctx.hmac(s, cnp))) ?? null

// ───────────── votul ─────────────

export function cast(ctx: MockContext, s: ElectionState, ballot: Ballot, receivedAt = new Date().toISOString(), verify = true) {
  if (s.data.status !== 'open') throw new ApiError(409, 'Scrutinul nu este deschis')
  const t = new Date(receivedAt).getTime()
  if (t < new Date(s.data.opensAt).getTime()) throw new ApiError(409, 'Votul nu a început încă')
  if (t > new Date(s.data.closesAt).getTime()) throw new ApiError(409, 'Votul s-a încheiat')
  if (!s.registrations.has(ballot.credentialPubkey)) throw new ApiError(403, 'Credential neînregistrat la acest scrutin')
  const mine = s.board.filter((e) => e.credentialPubkey === ballot.credentialPubkey)
  const previous = mine.length
  if (previous > 0 && !s.data.allowRevote) throw new ApiError(409, 'Acest credential a votat deja')
  // același buletin, trimis din nou (o reîncercare după un răspuns pierdut): nu intră de două ori în registru
  const hash = ballotHash(ballot)
  if (mine.some((e) => e.ballotHash === hash))
    throw new ApiError(409, 'Acest buletin a fost deja primit: un buletin nou se criptează din nou, cu alte numere aleatoare')
  if (previous >= MAX_VOTES_PER_CREDENTIAL) throw new ApiError(409, `Un credential poate vota de cel mult ${MAX_VOTES_PER_CREDENTIAL} ori`)
  if (verify) {
    const check = verifyBallot(electionParams(ctx.snapshot(s)), ballot)
    if (!check.ok) throw new ApiError(400, `Buletin respins: ${check.reason}`)
  }
  const entry = appendEntry(s.data.id, s.board.at(-1), ballot, receivedAt)
  s.board.push(entry)
  return entry
}

/** Înregistrează și votează alegători sintetici (pentru scrutinele de demonstrație). Întoarce câți au votat. */
export function voteRandomly(ctx: MockContext, s: ElectionState, count: number, weights: number[], start?: Date, spanMs = 0, verify = true) {
  let done = 0
  const election = ctx.snapshot(s)
  for (const cnp of s.testCnps) {
    if (done >= count) break
    if (s.registeredHmacs.has(ctx.hmac(s, cnp))) continue
    const cred = generateCredential()
    register(ctx, s, cnp, cred.publicKey, s.data.requireNfc || ctx.rand() < 0.35 ? 'nfc' : 'ocr')
    const { ballot } = prepareBallot(election, cred, randomChoice(ctx.rand, election, weights))
    const at = start ? new Date(start.getTime() + (spanMs * (done + 1)) / (count + 1)).toISOString() : undefined
    cast(ctx, s, ballot, at, verify)
    done++
  }
  return done
}

// ───────────── numărarea ─────────────

/** Buletinele numărate: toate, sau (cu revotul) ultimul al fiecărui credential. */
export const counted = (s: ElectionState) => countedEntries(s.board, s.data.allowRevote)

export function close(s: ElectionState) {
  s.data.status = 'closed'
  s.aggregate = computeAggregate(s.data.candidates.length, counted(s))
}

export function submitPartial(ctx: MockContext, s: ElectionState, trusteeId: string, partial: PartialDecryption) {
  if (s.data.status !== 'closed' || !s.aggregate) throw new ApiError(409, 'Decriptarea se face după închiderea votului')
  const t = s.data.trustees.find((x) => x.id === trusteeId)!
  if (t.partialDecryptionSubmitted) throw new ApiError(409, 'Decriptarea parțială a fost deja trimisă')
  // t-din-n: partea x'ⱼ se verifică față de Y'ⱼ; n-din-n: xᵢ față de Yᵢ
  const key = s.data.threshold === null ? t.publicKeyShare! : t.verificationKey!
  const check = verifyPartialDecryption(s.data.id, key, s.aggregate, { ...partial, trusteeId })
  if (!check.ok) throw new ApiError(400, `Decriptare respinsă: ${check.reason}`)
  s.partials.set(trusteeId, { ...partial, trusteeId })
  t.partialDecryptionSubmitted = true
  ctx.log(s, `trustee:${trusteeId}`, 'tally.partial')
  const submitted = s.data.trustees.map((x, k) => ({ x, index: k + 1 })).filter(({ x }) => x.partialDecryptionSubmitted)
  if (submitted.length === (s.data.threshold ?? s.data.trustees.length)) {
    const ordered = submitted.map(({ x }) => s.partials.get(x.id)!)
    const total = counted(s).length
    const coefficients = s.data.threshold === null ? undefined : lagrangeCoefficients(submitted.map(({ index }) => index))
    const counts = combinePartialDecryptions(s.aggregate, ordered, total, coefficients)
    s.result = {
      electionId: s.data.id,
      counts: s.data.candidates.map((c) => ({ candidateId: c.id, votes: counts[c.position] })),
      totalBallots: total,
      publishedAt: new Date().toISOString(),
    }
    s.data.status = 'tallied'
    ctx.log(s, 'server', 'tally.result', { counts })
  }
}

/**
 * Trustees cu cheia în simulator trimit decriptările parțiale, în locul CLI-ului. La t-din-n ajung primii t
 * (ceilalți „lipsesc”, ca să se vadă că rezultatul iese și fără ei), fiecare cu partea x'ⱼ.
 */
export function simulateTallyNow(ctx: MockContext, s: ElectionState) {
  const participants = dkgParticipants(s)
  const dealings = s.data.threshold === null ? [] : s.data.trustees.map(dealingOf)
  for (const t of s.data.trustees) {
    if (s.data.status !== 'closed') break
    if (t.partialDecryptionSubmitted) continue
    const key = s.trusteeSecrets.get(t.id)
    if (!key) {
      if (s.data.threshold !== null) continue
      throw new ApiError(409, `Cheia secretă a lui ${t.name} nu e în simulator (a fost generată cu CLI-ul)`)
    }
    const share = s.data.threshold === null ? key : { ...key, ...thresholdKey(s.data.id, key, participants, dealings), publicKeyShare: t.verificationKey! }
    submitPartial(ctx, s, t.id, partialDecrypt(share, s.aggregate!))
  }
  if (s.data.status === 'closed') throw new ApiError(409, 'Prea puține chei secrete în simulator pentru pragul de decriptare')
}
