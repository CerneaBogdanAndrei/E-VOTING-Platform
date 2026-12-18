// Verificatorul public. Primește tot ce publică serverul (parametrii, lista de
// credentiale înregistrate, board-ul, agregatul, decriptările parțiale și
// rezultatul) și reface fiecare pas. Orice pas picat spune exact unde.

import { checkAuditChain, type AuditChainEntry } from './audit-chain.js'
import { ballotHash, contestRanges } from './ballot.js'
import { boardTimestampStatement, computeEntryHash, countedEntries, entryToBallot, genesisHash } from './board.js'
import { verifyRegistration } from './credential.js'
import { checkDealing, lagrangeCoefficients, verificationKey, type DkgDealing, type DkgParticipant } from './dkg.js'
import { sequentialWork, type BallotWork } from './parallel.js'
import { combinePublicKeys, matchesCommitment, verifyPartialDecryption, verifyTrusteeKey } from './trustee.js'
import { combinePartialDecryptions } from './tally.js'
import type { BoardEntry, Ciphertext, ChaumPedersenProof, ElectionParams, PartialDecryption } from './types.js'

/** Marca de timp RFC 3161 pusă pe registru la închidere (protocolul 2). */
export interface BoardTimestamp {
  /** Intrarea marcată: ultima de la închidere (0 la un registru gol) și hash-ul ei. */
  boardSeq: number
  boardHead: string
  /** Autoritatea de marcare a timpului (TSA) întrebată. */
  tsaUrl: string
  /** Răspunsul ei: TimeStampToken (CMS SignedData cu TSTInfo), DER în base64. */
  token: string
  /** Ora semnată de autoritate (genTime), ISO 8601. */
  genTime: string
}

export interface TimestampCheck {
  ok: boolean
  details: string[]
  problems: string[]
}

/**
 * Verifică semnătura autorității de marcare a timpului și că ea a semnat exact SHA-256(`statement`), declarația
 * registrului (`boardTimestampStatement`). E injectată, pentru că cere ASN.1 și CMS (pe site și în CLI vine din
 * `@evoting/api/timestamp`); fără ea, pasul verifică doar că marca se referă la registrul publicat.
 */
export type TimestampVerifier = (timestamp: BoardTimestamp, statement: Uint8Array) => Promise<TimestampCheck>

export interface AuditBundle {
  election: {
    id: string
    /**
     * 1: scrutinele de dinainte de versiunea 1.0; 2: cheile trustees cu angajament publicat înainte (A4), jurnalul
     * de audit cu lanț de hash-uri și marca de timp la închidere. Lipsă = 1.
     */
    protocolVersion?: number
    publicKey: string | null
    /** `contest`: scrutinul de pe buletin căruia îi aparține opțiunea (0 dacă e unul singur). */
    candidates: { id: string; position: number; name?: string; contest?: number }[]
    /** Titlurile scrutinelor de pe buletin, pentru mesaje. */
    contests?: { position: number; title: string }[]
    /** Ordinea trustees e cea a indicilor 1…n din protocolul t-din-n. */
    trustees: {
      id: string
      name?: string
      publicKeyShare: string | null
      keyProof?: ChaumPedersenProof | null
      /** Protocolul 2: angajamentul cheii, publicat înaintea ei. */
      keyCommitment?: string | null
      /** Doar la t-din-n: împărțirea publicată în runda a doua și confirmarea din a treia. */
      dkg?: { commitments: string[]; shares: { to: string; value: string }[] } | null
      dkgConfirmed?: boolean
    }[]
    /** t: câți trustees ajung la decriptare; lipsă sau null = toți (n-din-n). */
    threshold?: number | null
    /** „Ultimul vot contează”: un credential poate vota din nou, iar la numărare intră doar ultimul lui buletin. */
    allowRevote?: boolean
    /** Cheia publică a autorității de înregistrare; dacă există, fiecare înregistrare trebuie semnată cu ea. */
    registrarPublicKey?: string | null
    /** Dacă sunt date, fiecare buletin trebuie primit în acest interval. */
    opensAt?: string
    closesAt?: string
    /** `cancelled`: scrutin anulat, fără rezultat (agregatul și decriptarea apar ca sărite, cu motivul). */
    status?: string
  }
  /** Credentialele înregistrate (doar cheile publice, fără nicio legătură cu identitatea), cu semnătura autorității. */
  registrations: { credentialPubkey: string; registrarSignature?: string | null }[]
  board: BoardEntry[]
  tally?: { aggregate: Ciphertext[] | null; partials: PartialDecryption[] } | null
  result?: { counts: { candidateId: string; votes: number }[]; totalBallots: number } | null
  /** Jurnalul de audit al scrutinului, cu lanțul lui de hash-uri (protocolul 2). */
  auditLog?: AuditChainEntry[] | null
  /** Marca de timp de la închidere (protocolul 2); lipsă cât timp votul e deschis sau dacă autoritatea n-a răspuns încă. */
  timestamp?: BoardTimestamp | null
}

export type StepId = 'keys' | 'chain' | 'timestamp' | 'credentials' | 'proofs' | 'aggregate' | 'decryption' | 'audit'
export type StepStatus = 'ok' | 'fail' | 'skipped'

export interface Failure {
  /** Locul exact: „buletinul #12”, „trustee-ul t2, candidatul 3” etc. */
  where: string
  message: string
}

export interface VerificationStep {
  id: StepId
  title: string
  status: StepStatus
  details: string[]
  failures: Failure[]
}

export interface VerificationReport {
  ok: boolean
  steps: VerificationStep[]
  /** Hash-ul ultimei intrări, de comparat cu cel publicat independent. */
  head: string
  ballots: number
}

export interface VerifyOptions {
  /** Hash-ul publicat independent (de exemplu pe site-ul facultății) pentru intrarea `seq`. */
  publishedHead?: { seq: number; hash: string }
  onProgress?: (step: StepId, done: number, total: number) => void
  /** Cedează controlul la fiecare N buletine, ca interfața să rămână receptivă în browser. */
  yieldEvery?: number
  /**
   * Cine verifică semnăturile și dovezile ZK (partea scumpă). Implicit, firul curent;
   * cu `createNodeWork` (din `@evoting/crypto/node`) sau cu Web Workers, în paralel. Raportul e același.
   */
  work?: BallotWork
  /** Verificarea semnăturii mărcii de timp (vezi `TimestampVerifier`). */
  timestamp?: TimestampVerifier
  /** Un scrutin închis fără marcă de timp pică (implicit, pasul e doar sărit). */
  requireTimestamp?: boolean
}

export const STEP_TITLES: Record<StepId, string> = {
  keys: 'Cheile trustees și cheia scrutinului',
  chain: 'Lanțul de hash-uri al registrului',
  timestamp: 'Marca de timp de la închidere (RFC 3161)',
  credentials: 'Semnăturile și credentialele înregistrate',
  proofs: 'Dovezile zero-knowledge ale buletinelor',
  aggregate: 'Agregatul homomorf, recalculat de la zero',
  decryption: 'Decriptările parțiale și rezultatul',
  audit: 'Jurnalul de audit, cu lanțul lui de hash-uri',
}

const MAX_LISTED_FAILURES = 50

/**
 * Numărul cu substantivul acordat, ca în română: „1 buletin”, „5 buletine”, „20 de buletine”, „101 buletine”
 * („de” când ultimele două cifre fac 0 sau cel puțin 20, în afară de 0). Aceeași regulă ca `plural` din @evoting/api.
 */
function count(n: number, one: string, many: string): string {
  if (n === 1) return `1 ${one}`
  const lastTwo = Math.abs(n) % 100
  return `${n} ${n !== 0 && (lastTwo === 0 || lastTwo >= 20) ? 'de ' : ''}${many}`
}

/**
 * Cât poate fi ora mărcii de timp înaintea ultimului buletin marcat: ora primirii o scrie ceasul serverului, iar ora
 * mărcii pe cel al autorității de timp, deci pot diferi cu câteva secunde (multe autorități rotunjesc și la secundă).
 * Un server cinstit care închide votul imediat după ultimul buletin, cu ceasul puțin înainte, nu trebuie să pice;
 * ce garantează marca (registrul exista la ora ei, cu acest hash) nu depinde de această toleranță.
 */
export const TIMESTAMP_CLOCK_SKEW_MS = 5 * 60_000

/** Criptotextele unei intrări, ca text (null dacă intrarea nu are forma așteptată; asta o raportează alt pas). */
function ballotContentKey(e: BoardEntry | undefined): string | null {
  if (!e || !Array.isArray(e.ciphertexts)) return null
  return e.ciphertexts.map((c) => `${String(c?.a)}:${String(c?.b)}`).join('|')
}
const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err))
// Disponibil în Node, browser și React Native; declarat aici ca biblioteca să nu depindă de tipurile DOM.
declare function setTimeout(callback: () => void, ms: number): unknown
const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

export async function verifyElection(bundle: AuditBundle, options: VerifyOptions = {}): Promise<VerificationReport> {
  const { election, board } = bundle
  const yieldEvery = options.yieldEvery ?? 0
  const work = options.work ?? sequentialWork()
  const steps: VerificationStep[] = []
  const step = (id: StepId): VerificationStep => {
    const s: VerificationStep = { id, title: STEP_TITLES[id], status: 'ok', details: [], failures: [] }
    steps.push(s)
    return s
  }
  const fail = (s: VerificationStep, where: string, message: string) => {
    s.status = 'fail'
    if (s.failures.length < MAX_LISTED_FAILURES) s.failures.push({ where, message })
  }
  const progress = async (id: StepId, done: number, total: number) => {
    options.onProgress?.(id, done, total)
    if (yieldEvery > 0 && done % yieldEvery === 0) await tick()
  }
  /** Începutul unui pas (0 din total): cine măsoară timpii știe exact când pornește fiecare pas, și în paralel. */
  const begin = (s: VerificationStep, total: number) => {
    options.onProgress?.(s.id, 0, total)
    return s
  }

  const candidates = [...election.candidates].sort((a, b) => a.position - b.position)
  const n = candidates.length
  const optionName = (j: number) => candidates[j]?.name ?? `poziția ${j + 1}`
  // scrutinele de pe buletin: opțiunile fiecăruia stau una după alta, în ordinea scrutinelor
  let layoutError: string | null = null
  const sizes: number[] = []
  candidates.forEach((c, j) => {
    const k = c.contest ?? 0
    if (k === sizes.length - 1) sizes[k]++
    else if (k === sizes.length) sizes.push(1)
    else layoutError = `Opțiunea ${optionName(j)} nu e lângă celelalte opțiuni ale scrutinului ei de pe buletin`
  })
  const contestTitle = (k: number) => election.contests?.find((c) => c.position === k)?.title ?? `scrutinul ${k + 1}`
  const ranges: [number, number][] = layoutError || n === 0 ? [[0, n]] : contestRanges({ candidateCount: n, contests: sizes })
  const threshold = election.threshold ?? null
  const protocol = election.protocolVersion ?? 1
  const trusteeName = (t: { id: string; name?: string }) => `trustee-ul ${t.name ?? t.id}`

  // 0. Cheile
  const keys = begin(step('keys'), election.trustees.length)
  // fără trustees nu există nicio cheie de verificat (și Y = ΣYᵢ n-ar avea termeni): pas picat, nu excepție
  if (election.trustees.length === 0) fail(keys, 'trustees', 'Scrutinul publicat nu are niciun trustee, deci cheia lui nu poate fi verificată')
  // în configurare, trustees își trimit cheile pe rând: una care lipsește încă e o etapă, nu o problemă
  const draft = election.status === 'draft'
  let pendingKeys = 0
  for (const t of election.trustees) {
    if (!t.publicKeyShare || !t.keyProof) {
      if (draft) pendingKeys++
      else fail(keys, `trustee-ul ${t.name ?? t.id}`, 'Lipsește cheia publică sau dovada Schnorr')
    } else if (!verifyTrusteeKey(election.id, { trusteeId: t.id, publicKeyShare: t.publicKeyShare, proof: t.keyProof })) {
      fail(keys, `trustee-ul ${t.name ?? t.id}`, 'Dovada Schnorr a cheii nu e validă')
    }
  }
  // protocolul 2 (A4): fiecare cheie corespunde angajamentului publicat înaintea ei
  if (protocol >= 2) {
    for (const t of election.trustees) {
      if (!t.publicKeyShare || !t.keyProof) continue
      if (!t.keyCommitment) fail(keys, trusteeName(t), 'Lipsește angajamentul cheii (publicat înaintea ei)')
      else if (!matchesCommitment(election.id, { trusteeId: t.id, publicKeyShare: t.publicKeyShare, proof: t.keyProof }, t.keyCommitment)) {
        fail(keys, trusteeName(t), 'Cheia dezvăluită nu corespunde angajamentului publicat înainte')
      }
    }
  }
  if (keys.status === 'ok' && pendingKeys > 0) {
    keys.status = 'skipped'
    keys.details.push(
      `Scrutinul e în configurare: ${pendingKeys === election.trustees.length ? 'trustees nu și-au trimis încă cheile' : `${count(pendingKeys, 'trustee nu și-a', 'trustees nu și-au')} trimis încă cheia`}; cheile trimise până acum au dovezi valide`,
    )
  }
  if (keys.status === 'ok') {
    const expected = combinePublicKeys(election.trustees.map((t) => t.publicKeyShare!))
    if (expected !== election.publicKey) fail(keys, 'cheia scrutinului', 'Y publicat ≠ Y₁ + … + Yₙ')
    else {
      keys.details.push(`${count(election.trustees.length, 'cheie Yᵢ cu dovadă validă', 'chei Yᵢ cu dovezi valide')}; Y = ΣYᵢ`)
      if (protocol >= 2) keys.details.push('Fiecare cheie corespunde angajamentului ei, publicat înainte ca vreo cheie să fie dezvăluită')
    }
  }
  // t-din-n: împărțirile (angajamente Feldman, Cᵢ₀ = Yᵢ, câte o parte pentru fiecare), confirmările și cheile Y'ⱼ
  const participants: DkgParticipant[] = election.trustees.map((t, k) => ({ trusteeId: t.id, index: k + 1, publicKeyShare: t.publicKeyShare ?? '' }))
  const verificationKeys = new Map<string, string>()
  if (threshold !== null && keys.status === 'ok') {
    const total = election.trustees.length
    if (!Number.isInteger(threshold) || threshold < 1 || threshold > total) fail(keys, 'pragul', `Pragul ${threshold} nu e între 1 și ${total}`)
    else {
      const dealings: DkgDealing[] = []
      let pendingDkg = 0
      for (const [k, t] of election.trustees.entries()) {
        if (!t.dkg) {
          if (draft) pendingDkg++
          else fail(keys, trusteeName(t), 'Lipsește împărțirea cheii (runda a doua a generării distribuite)')
          continue
        }
        const problem = checkDealing({ trusteeId: t.id, ...t.dkg }, threshold, participants[k], participants)
        if (problem) fail(keys, trusteeName(t), problem)
        else dealings.push({ trusteeId: t.id, ...t.dkg })
        if (!t.dkgConfirmed) {
          if (draft) pendingDkg++
          else fail(keys, trusteeName(t), 'Nu a confirmat părțile primite (runda a treia)')
        }
      }
      if (keys.status === 'ok' && pendingDkg > 0) {
        keys.status = 'skipped'
        keys.details.push('Scrutinul e în configurare: generarea distribuită a cheii (t-din-n) nu e încă gata')
      } else if (keys.status === 'ok') {
        participants.forEach((p) => verificationKeys.set(p.trusteeId, verificationKey(dealings, p.index)))
        keys.details.push(
          `Prag ${threshold} din ${total}: angajamente Feldman valide, toți trustees au confirmat părțile; cheile de verificare Y'ⱼ calculate public`,
        )
      }
    }
  }
  const params: ElectionParams | null = election.publicKey
    ? { electionId: election.id, publicKey: election.publicKey, candidateCount: n, ...(ranges.length > 1 ? { contests: sizes } : {}) }
    : null

  // 1. Lanțul (și timpii: ordonați, în intervalul scrutinului)
  const chain = begin(step('chain'), board.length)
  let prev = genesisHash(election.id)
  let prevTime = -Infinity
  const opens = election.opensAt ? Date.parse(election.opensAt) : null
  const closes = election.closesAt ? Date.parse(election.closesAt) : null
  for (let k = 0; k < board.length; k++) {
    const e = board[k]
    const where = `buletinul #${e?.seq ?? k + 1}`
    try {
      if (e.seq !== k + 1) fail(chain, where, `Poziție așteptată ${k + 1}, găsită ${e.seq} (ordinea a fost schimbată sau lipsesc intrări)`)
      if (e.prevHash !== prev) fail(chain, where, 'Hash-ul anterior nu corespunde intrării dinainte')
      const t = Date.parse(e.receivedAt)
      if (Number.isNaN(t)) fail(chain, where, 'Data primirii nu e validă')
      else {
        if (t < prevTime) fail(chain, where, 'Data primirii e mai veche decât a intrării anterioare: ordinea în timp e încălcată')
        if (opens !== null && t < opens) fail(chain, where, 'Buletin primit înainte de deschiderea votului')
        if (closes !== null && t > closes) fail(chain, where, 'Buletin primit după închiderea votului')
        prevTime = t
      }
      const bh = ballotHash(entryToBallot(election.id, e))
      if (bh !== e.ballotHash) {
        fail(
          chain,
          where,
          `Conținutul a fost modificat: hash-ul recalculat al buletinului (${bh.slice(0, 8)}…) ≠ cel publicat (${String(e.ballotHash).slice(0, 8)}…)`,
        )
      }
      const h = computeEntryHash({ electionId: election.id, seq: e.seq, prevHash: e.prevHash, ballotHash: bh, receivedAt: e.receivedAt })
      if (h !== e.hash) fail(chain, where, `Hash-ul intrării recalculat (${h.slice(0, 8)}…) ≠ codul de urmărire publicat (${String(e.hash).slice(0, 8)}…)`)
    } catch (err) {
      // date care nici nu au forma unei intrări: se raportează, nu opresc verificarea
      fail(chain, where, `Intrare malformată: ${errorText(err)}`)
    }
    prev = e?.hash
    await progress('chain', k + 1, board.length)
  }
  const head = board.length ? String(board[board.length - 1]?.hash) : genesisHash(election.id)
  if (options.publishedHead) {
    const { seq, hash } = options.publishedHead
    const entry = seq === 0 ? { hash: genesisHash(election.id) } : board[seq - 1]
    if (!entry) fail(chain, `intrarea #${seq}`, 'Hash-ul publicat independent se referă la o intrare care nu mai există în registru')
    else if (entry?.hash !== hash.toLowerCase()) fail(chain, `intrarea #${seq}`, 'Registrul diferă de hash-ul publicat independent: istoria a fost rescrisă')
    else chain.details.push(`Intrarea #${seq} corespunde hash-ului publicat independent`)
  }
  if (chain.status === 'ok') chain.details.push(`${count(board.length, 'intrare legată corect', 'intrări legate corect')}; ultimul hash ${head.slice(0, 16)}…`)

  // 1b. Marca de timp de la închidere: se referă la registrul publicat, întreg, și e semnată de autoritate
  const stamp = begin(step('timestamp'), 1)
  const ts = bundle.timestamp ?? null
  const finished = election.status === 'closed' || election.status === 'tallied'
  if (!ts) {
    stamp.status = options.requireTimestamp && finished ? 'fail' : 'skipped'
    if (stamp.status === 'fail') stamp.failures.push({ where: 'registrul', message: 'Scrutinul e închis, dar registrul nu are marcă de timp' })
    stamp.details.push(
      !finished
        ? 'Marca de timp se pune la închiderea votului'
        : protocol >= 2
          ? 'Registrul nu are (încă) marcă de timp: autoritatea de marcare a timpului n-a răspuns sau serverul nu o folosește'
          : 'Scrutin de dinainte de versiunea 1.0: fără marcă de timp',
    )
  } else {
    const where = 'marca de timp'
    try {
      if (!Number.isInteger(ts.boardSeq) || ts.boardSeq < 0 || ts.boardSeq > board.length) {
        fail(stamp, where, `Se referă la intrarea #${ts.boardSeq}, care nu există în registru`)
      } else {
        const expectedHead = ts.boardSeq === 0 ? genesisHash(election.id) : board[ts.boardSeq - 1]?.hash
        if (ts.boardHead !== expectedHead) fail(stamp, where, `Hash-ul marcat nu e cel al intrării #${ts.boardSeq} din registru: registrul a fost rescris`)
        if (finished && ts.boardSeq !== board.length) {
          fail(stamp, where, `Marca acoperă ${count(ts.boardSeq, 'buletin', 'buletine')}, registrul de la închidere are ${board.length}`)
        }
      }
      if (stamp.status === 'ok') {
        const statement = boardTimestampStatement(election.id, ts.boardSeq, ts.boardHead)
        if (options.timestamp) {
          const check = await options.timestamp(ts, statement)
          for (const p of check.problems) fail(stamp, where, p)
          stamp.details.push(...check.details)
        } else {
          stamp.status = 'skipped'
          stamp.details.push(
            `Marca se referă la registrul publicat (${count(ts.boardSeq, 'buletin', 'buletine')}); semnătura autorității se verifică pe site și în CLI`,
          )
        }
        const last = ts.boardSeq > 0 ? Date.parse(board[ts.boardSeq - 1]?.receivedAt) : NaN
        const marked = Date.parse(ts.genTime)
        if (Number.isNaN(marked)) fail(stamp, where, 'Ora mărcii nu e validă')
        else if (!Number.isNaN(last) && marked + TIMESTAMP_CLOCK_SKEW_MS < last) {
          fail(stamp, where, 'Ora mărcii e mai veche decât ultimul buletin marcat (cu mai mult de 5 minute, diferența admisă între ceasuri)')
        }
      }
    } catch (err) {
      fail(stamp, where, `Marcă malformată: ${errorText(err)}`)
    }
    options.onProgress?.('timestamp', 1, 1)
  }

  // 2. Semnături și credentiale
  const creds = begin(step('credentials'), board.length)
  const registered = new Set(bundle.registrations.map((r) => r.credentialPubkey))
  if (registered.size !== bundle.registrations.length) fail(creds, 'lista de înregistrări', 'Același credential apare de mai multe ori')
  // autoritatea de înregistrare: fiecare credential înregistrat poartă semnătura ei
  const registrar = election.registrarPublicKey ?? null
  if (registrar) {
    for (const r of bundle.registrations) {
      if (!verifyRegistration(registrar, election.id, r.credentialPubkey, r.registrarSignature)) {
        fail(creds, `înregistrarea ${String(r.credentialPubkey).slice(0, 12)}…`, 'Lipsește semnătura autorității de înregistrare sau nu e validă')
      }
    }
  }
  const revote = election.allowRevote === true
  const seen = new Map<string, number>()
  let replaced = 0
  // criptotextele sunt aleatoare, deci două buletine reale nu au niciodată aceleași criptotexte; repetate,
  // înseamnă un buletin vechi pus din nou pe registru (la revot, ar înlocui votul mai nou al alegătorului)
  const contents = new Map<string, number>()
  const signatures = await work.signatures(election.id, board, (done) => progress('credentials', done, board.length))
  for (let k = 0; k < board.length; k++) {
    const e = board[k]
    const where = `buletinul #${e?.seq ?? k + 1}`
    const credential = e?.credentialPubkey
    if (!registered.has(credential)) fail(creds, where, 'Credentialul nu figurează în lista publică de înregistrări')
    const first = seen.get(credential)
    if (first !== undefined && !revote) fail(creds, where, `Credentialul a mai votat la buletinul #${first}`)
    else if (first !== undefined) replaced++
    else seen.set(credential, e?.seq ?? k + 1)
    if (!signatures[k]) fail(creds, where, 'Semnătura credentialului nu e validă')
    const content = ballotContentKey(e)
    if (content !== null) {
      const copy = contents.get(content)
      if (copy !== undefined) fail(creds, where, `Repetă criptotextele buletinului #${copy}: un buletin vechi a fost pus din nou în registru`)
      else contents.set(content, e?.seq ?? k + 1)
    }
  }
  if (creds.status === 'ok') {
    creds.details.push(
      revote
        ? `${count(board.length, 'semnătură validă', 'semnături valide')}; revotul e permis: ${replaced === 0 ? 'nimeni nu a votat din nou' : `${count(replaced, 'buletin înlocuit', 'buletine înlocuite')} de un vot ulterior al aceluiași credential`}, se numără ultimul`
        : `${count(board.length, 'semnătură validă', 'semnături valide')}, fiecare credential votează o singură dată`,
    )
    creds.details.push(
      `${count(bundle.registrations.length, 'credential înregistrat', 'credentiale înregistrate')}, ${seen.size} ${seen.size === 1 ? 'a votat' : 'au votat'}`,
    )
    const regs = bundle.registrations.length
    if (registrar && regs > 0) {
      creds.details.push(
        regs === 1
          ? 'Înregistrarea e semnată de autoritatea de înregistrare'
          : `Toate cele ${count(regs, '', 'înregistrări')} sunt semnate de autoritatea de înregistrare`,
      )
    }
  }

  // 3. Dovezile ZK
  const proofs = begin(step('proofs'), board.length)
  if (layoutError) {
    fail(proofs, 'opțiunile de pe buletin', layoutError)
  } else if (!params) {
    proofs.status = 'skipped'
    proofs.details.push('Cheia scrutinului lipsește')
  } else {
    const checks = await work.proofs(params, board, (done) => progress('proofs', done, board.length))
    checks.forEach((check, k) => {
      if (check.ok) return
      const where = `buletinul #${board[k]?.seq ?? k + 1}`
      fail(proofs, `${where}${check.candidate !== undefined ? `, ${optionName(check.candidate)}` : ''}`, check.reason)
    })
    if (proofs.status === 'ok') {
      proofs.details.push(
        ranges.length > 1
          ? `${count(board.length, 'buletin', 'buletine')} × ${count(n, 'dovadă 0/1', 'dovezi 0/1')} + câte o dovadă a sumei în fiecare din cele ${count(ranges.length, 'scrutin', 'scrutine')} de pe buletin: toate valide`
          : `${count(board.length, 'buletin', 'buletine')} × ${count(n, 'dovadă 0/1', 'dovezi 0/1')} + dovada sumei: toate valide`,
      )
    }
  }

  // 4. Agregatul (cu revotul, doar din ultimul buletin al fiecărui credential)
  const counted = countedEntries(board, revote)
  const aggregateStep = begin(step('aggregate'), counted.length)
  const published = bundle.tally?.aggregate ?? null
  let recomputed: Ciphertext[] | null = null
  try {
    recomputed = await work.aggregate(n, counted, (done) => progress('aggregate', done, counted.length))
  } catch (err) {
    fail(aggregateStep, 'registrul', err instanceof Error ? err.message : String(err))
  }
  const cancelled = election.status === 'cancelled'
  if (!published) {
    aggregateStep.status = aggregateStep.status === 'fail' ? 'fail' : 'skipped'
    aggregateStep.details.push(
      cancelled ? 'Scrutinul a fost anulat înainte de închidere: nu există agregat' : 'Agregatul nu a fost publicat încă (votul nu e închis)',
    )
  } else if (recomputed) {
    if (published.length !== n) fail(aggregateStep, 'agregat', `Se așteaptă ${n} criptotexte agregate`)
    else
      recomputed.forEach((ct, j) => {
        if (ct.a !== published[j].a || ct.b !== published[j].b) {
          fail(aggregateStep, `candidatul ${optionName(j)}`, 'Agregatul publicat nu e suma criptotextelor din registru')
        }
      })
    if (aggregateStep.status === 'ok') {
      aggregateStep.details.push(
        counted.length === board.length
          ? board.length === 1
            ? 'Singurul buletin coincide cu agregatul publicat'
            : `Suma celor ${count(board.length, '', 'buletine')} coincide cu agregatul publicat`
          : `Suma ${counted.length === 1 ? 'singurului buletin numărat' : `celor ${count(counted.length, '', 'buletine numărate')}`} (ultimul al fiecărui credential, din ${board.length} pe board) coincide cu agregatul publicat`,
      )
    }
  }

  // 5. Decriptarea și rezultatul
  const dec = begin(step('decryption'), election.trustees.length)
  const result = bundle.result
  if (!published || !bundle.tally || !result) {
    dec.status = 'skipped'
    dec.details.push(cancelled ? 'Scrutinul a fost anulat: nu se decriptează și nu se publică rezultat' : 'Rezultatul nu a fost publicat încă')
  } else if (aggregateStep.status === 'fail') {
    fail(dec, 'agregat', 'Rezultatul nu poate fi verificat pe un agregat greșit')
  } else if (threshold !== null && verificationKeys.size === 0) {
    fail(dec, 'trustees', 'Cheile de verificare t-din-n nu pot fi calculate (vezi primul pas)')
  } else {
    const partials = bundle.tally.partials
    // n-din-n: decriptează toți, fiecare cu xᵢ (verificat față de Yᵢ); t-din-n: cel puțin t, cu x'ⱼ (față de Y'ⱼ)
    const contributors = election.trustees
      .map((t, k) => ({ t, index: k + 1, p: partials.find((x) => x.trusteeId === t.id) }))
      .filter((x) => threshold === null || x.p)
    for (const { t, p } of contributors) {
      if (!p) {
        fail(dec, trusteeName(t), 'Lipsește decriptarea parțială')
        continue
      }
      const key = threshold === null ? (t.publicKeyShare ?? '') : verificationKeys.get(t.id)!
      const check = verifyPartialDecryption(election.id, key, published, p)
      if (!check.ok) fail(dec, `${trusteeName(t)}${check.candidate !== undefined ? `, ${optionName(check.candidate)}` : ''}`, check.reason)
    }
    const knownTrustees = new Set(election.trustees.map((t) => t.id))
    if (partials.some((p) => !knownTrustees.has(p.trusteeId)) || new Set(partials.map((p) => p.trusteeId)).size !== partials.length) {
      fail(dec, 'decriptări parțiale', 'Decriptări de la trustees necunoscuți sau dublate')
    }
    if (threshold === null && partials.length !== election.trustees.length)
      fail(dec, 'decriptări parțiale', 'Numărul decriptărilor nu corespunde numărului de trustees')
    if (threshold !== null && contributors.length < threshold) {
      fail(
        dec,
        'decriptări parțiale',
        `${contributors.length === 1 ? 'Este o singură decriptare' : `Sunt ${count(contributors.length, '', 'decriptări')}`}, pragul cere ${threshold}`,
      )
    }
    if (dec.status === 'ok') {
      try {
        // rezultatul publicat are exact opțiunile de pe buletin, fiecare o dată: o opțiune în plus
        // (cu voturi inventate) sau dublată ar trece altfel neobservată, pentru că mai jos se caută doar cele cunoscute
        const known = new Set(candidates.map((c) => c.id))
        const listed = new Set<string>()
        for (const x of result.counts) {
          const id = String(x?.candidateId)
          if (!known.has(id)) fail(dec, 'rezultatul publicat', `Conține opțiunea „${id}”, care nu e pe buletin`)
          else if (listed.has(id)) fail(dec, 'rezultatul publicat', `Opțiunea „${id}” apare de mai multe ori`)
          listed.add(id)
        }
        const ordered = contributors.map((x) => x.p!)
        const coefficients = threshold === null ? undefined : lagrangeCoefficients(contributors.map((x) => x.index))
        const counts = combinePartialDecryptions(published, ordered, counted.length, coefficients)
        counts.forEach((votes, j) => {
          const c = candidates[j]
          const claimed = result.counts.find((x) => x.candidateId === c.id)?.votes
          if (claimed !== votes) fail(dec, `candidatul ${c.name ?? c.id}`, `Rezultatul publicat spune ${claimed ?? '—'}, decriptarea dă ${votes}`)
        })
        if (result.totalBallots !== counted.length) {
          fail(dec, 'total buletine', `Publicat ${result.totalBallots}, numărate în registru ${counted.length}`)
        }
        // fiecare buletin numărat are exact un vot în fiecare scrutin de pe el
        ranges.forEach(([from, to], k) => {
          const sum = counts.slice(from, to).reduce((a, b) => a + b, 0)
          if (sum !== counted.length) {
            fail(dec, ranges.length > 1 ? contestTitle(k) : 'totaluri', `Suma voturilor (${sum}) ≠ numărul de buletine numărate (${counted.length})`)
          }
        })
        if (dec.status === 'ok') {
          dec.details.push(
            threshold === null
              ? `${count(partials.length, 'decriptare cu dovezi valide', 'decriptări cu dovezi valide')}; totaluri: ${counts.join(', ')}`
              : `${count(contributors.length, 'decriptare', 'decriptări')} (pragul: ${threshold} din ${election.trustees.length}) cu dovezi față de Y'ⱼ, combinate prin interpolare Lagrange; totaluri: ${counts.join(', ')}`,
          )
        }
      } catch (err) {
        fail(dec, 'combinare', err instanceof Error ? err.message : String(err))
      }
    }
  }

  // 6. Jurnalul de audit: lanțul lui și, la protocolul 2, angajamentele cheilor înaintea oricărei chei
  const audit = begin(step('audit'), bundle.auditLog?.length ?? 0)
  const log = bundle.auditLog ?? null
  if (!log) {
    if (protocol >= 2) fail(audit, 'jurnalul', 'Serverul nu a publicat jurnalul de audit')
    else {
      audit.status = 'skipped'
      audit.details.push('Scrutin de dinainte de versiunea 1.0: jurnalul nu are lanț de hash-uri')
    }
  } else {
    for (const p of checkAuditChain(election.id, log)) fail(audit, p.where, p.message)
    if (protocol >= 2) {
      const at = (action: string) => log.flatMap((e, k) => (e?.action === action ? [k] : []))
      const commits = at('trustee.commit')
      const reveals = at('trustee.key')
      const committed = new Set(commits.map((k) => String(log[k].actor).replace(/^trustee:/, '')))
      for (const t of election.trustees) {
        if (t.publicKeyShare && !committed.has(t.id)) fail(audit, trusteeName(t), 'Jurnalul nu conține angajamentul cheii lui')
      }
      if (reveals.length && commits.length && Math.min(...reveals) < Math.max(...commits)) {
        fail(audit, `intrarea #${Math.min(...reveals) + 1} din jurnal`, 'O cheie a fost dezvăluită înainte ca toți trustees să-și fi publicat angajamentul')
      }
    }
    if (audit.status === 'ok') {
      audit.details.push(`${count(log.length, 'intrare legată corect', 'intrări legate corect')}; ultima: ${log.at(-1)?.action ?? '—'}`)
      if (protocol >= 2 && log.some((e) => e?.action === 'trustee.commit')) {
        audit.details.push('Toate angajamentele cheilor apar în jurnal înaintea primei chei dezvăluite')
      }
    }
    options.onProgress?.('audit', log.length, log.length)
  }

  return { ok: steps.every((s) => s.status !== 'fail'), steps, head, ballots: board.length }
}
