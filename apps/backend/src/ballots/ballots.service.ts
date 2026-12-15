// Primirea buletinului: sesiunea alegătorului, intervalul scrutinului, verificarea semnăturii
// și a dovezilor, apoi adăugarea pe bulletin board, serializată prin blocarea rândului scrutinului.

import { ConflictException, ForbiddenException, Inject, Injectable, UnauthorizedException, type OnModuleDestroy } from '@nestjs/common'
import type { BallotReceipt } from '@evoting/api'
import {
  appendEntry,
  ballotHash,
  verifyBallot,
  verifyRegistration,
  type Ballot,
  type BallotCheck,
  type BoardEntry,
  type ElectionParams,
  type ParallelWork,
} from '@evoting/crypto'
import { createNodeWork } from '@evoting/crypto/node'
import { verifySession } from '../common/security.js'
import { bad, obj } from '../common/validate.js'
import { CONFIG, type AppConfig } from '../config.js'
import { Database, isUniqueViolation } from '../db/database.service.js'
import { ElectionsRepository } from '../elections/elections.repository.js'

/** Cu revotul permis, câte voturi poate trimite un credential (ca board-ul să nu poată fi umplut de un singur alegător). */
export const MAX_VOTES_PER_CREDENTIAL = 10

/** Votul se primește doar în intervalul scrutinului, capetele incluse. */
function checkInterval(at: Date, opensAt: Date, closesAt: Date) {
  if (at < opensAt) throw new ConflictException('Votul nu a început încă')
  if (at > closesAt) throw new ConflictException('Votul s-a încheiat')
}

/**
 * Ora intrării noi: ceasul serverului, dar niciodată mai devreme decât intrarea anterioară.
 * Cu mai multe instanțe, ceasurile lor pot diferi cu câteva milisecunde; ordinea de pe board
 * rămâne cea care contează, iar orele rămân crescătoare.
 */
export function boardTime(now: Date, previous: Pick<BoardEntry, 'receivedAt'> | undefined): Date {
  const last = previous ? Date.parse(previous.receivedAt) : NaN
  return Number.isNaN(last) || now.getTime() >= last ? now : new Date(last)
}

@Injectable()
export class BallotsService implements OnModuleDestroy {
  /** Firele de validare (BALLOT_WORKERS > 0), pornite la primul vot. */
  private work: ParallelWork | null = null

  constructor(
    private readonly db: Database,
    private readonly elections: ElectionsRepository,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}

  /** Semnătura și dovezile: pe un fir liber din bazin, sau în firul principal (BALLOT_WORKERS=0). */
  private check(params: ElectionParams, ballot: Ballot): Promise<BallotCheck> | BallotCheck {
    if (this.config.ballotWorkers <= 0) return verifyBallot(params, ballot)
    this.work ??= createNodeWork(this.config.ballotWorkers)
    return this.work.checkBallot(params, ballot)
  }

  async onModuleDestroy() {
    await this.work?.close()
    this.work = null
  }

  async cast(electionId: string, sessionToken: string | null, body: unknown): Promise<BallotReceipt> {
    const session = sessionToken ? verifySession(this.config.sessionSecret, sessionToken) : null
    if (!session) throw new UnauthorizedException('Sesiune lipsă sau expirată; autentifică-te din nou')
    // buletinul se reconstruiește doar din câmpurile cunoscute; forma lor o verifică verifyBallot
    const raw = obj(body, 'buletinul')
    const ballot: Ballot = {
      electionId: raw.electionId as string,
      credentialPubkey: raw.credentialPubkey as string,
      ciphertexts: raw.ciphertexts as Ballot['ciphertexts'],
      proofs: raw.proofs as Ballot['proofs'],
      signature: raw.signature as string,
    }
    if (session.electionId !== electionId || ballot.electionId !== electionId) throw new ForbiddenException('Sesiunea sau buletinul aparțin altui scrutin')
    if (session.credentialPubkey !== ballot.credentialPubkey) throw new ForbiddenException('Sesiunea aparține altui credential')

    // dovezile se verifică înainte de tranzacție: durează câteva zeci de ms și nu țin board-ul blocat
    const params = await this.elections.params(electionId)
    if (params.status !== 'open') throw new ConflictException('Scrutinul nu este deschis')
    checkInterval(new Date(), params.opensAt, params.closesAt)
    const check = await this.check(params, ballot)
    if (!check.ok) throw bad(`Buletin respins: ${check.reason}`)

    try {
      const entry = await this.db.transaction(async (client) => {
        const e = await this.elections.lock(client, electionId)
        if (e.status !== 'open') throw new ConflictException('Scrutinul nu este deschis')
        // înregistrat? a votat? ultima intrare? într-un singur drum până la bază (scrutinul e blocat între timp)
        const {
          registered,
          registrarSignature,
          votes,
          duplicate,
          last: previous,
        } = await this.elections.castState(client, electionId, ballot.credentialPubkey, ballotHash(ballot))
        if (!registered) throw new ForbiddenException('Credential neînregistrat la acest scrutin')
        // un credential apărut în bază fără semnătura autorității de înregistrare nu votează
        if (e.registrar_pubkey && !verifyRegistration(e.registrar_pubkey, electionId, ballot.credentialPubkey, registrarSignature)) {
          throw new ForbiddenException('Credentialul nu e semnat de autoritatea de înregistrare')
        }
        if (votes > 0 && !e.allow_revote) throw new ConflictException('Acest credential a votat deja')
        // același buletin trimis din nou (o reîncercare după un răspuns pierdut) nu intră a doua oară: la revot, verificatorul
        // public ar lua altfel copia drept un buletin vechi pus din nou în registru
        if (duplicate) throw new ConflictException('Acest buletin a fost deja primit: un buletin nou se criptează din nou, cu alte numere aleatoare')
        if (votes >= MAX_VOTES_PER_CREDENTIAL) throw new ConflictException(`Un credential poate vota de cel mult ${MAX_VOTES_PER_CREDENTIAL} ori`)
        // Ora se ia abia acum, cu rândul scrutinului blocat: intrările primesc ore în ordinea lor
        // de pe board, cum cere verificatorul. Luată înainte de blocare, două voturi simultane
        // ar putea intra în ordine inversă orelor lor.
        const receivedAt = boardTime(new Date(), previous)
        checkInterval(receivedAt, e.opens_at, e.closes_at)
        const next = appendEntry(electionId, previous, ballot, receivedAt.toISOString())
        await client.query(
          `INSERT INTO ballots (election_id, seq, credential_pubkey, ciphertexts, proofs, signature, ballot_hash, prev_hash, hash, received_at, round)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [
            electionId,
            next.seq,
            next.credentialPubkey,
            JSON.stringify(next.ciphertexts),
            JSON.stringify(next.proofs),
            next.signature,
            next.ballotHash,
            next.prevHash,
            next.hash,
            next.receivedAt,
            votes + 1,
          ],
        )
        return next
      })
      return { seq: entry.seq, trackingCode: entry.hash, ballotHash: entry.ballotHash, receivedAt: entry.receivedAt }
    } catch (err) {
      // cursa a două voturi simultane cu același credential: constrângerea UNIQUE o oprește pe a doua
      if (isUniqueViolation(err, 'ballots_credential_round')) throw new ConflictException('Acest credential a votat deja')
      throw err
    }
  }
}
