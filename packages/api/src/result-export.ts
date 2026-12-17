// Exportul rezultatului unui scrutin (panoul comisiei, „Export rezultate”), în JSON și CSV: metadatele scrutinului,
// opțiunile cu voturile și procentele, hash-ul registrului (ultima intrare) și marca de timp, dacă există. Totul vine
// din pachetul de audit, deci dintr-un singur instantaneu: rezultatul, registrul și marca se potrivesc între ele.
// Fișierul nu conține nimic despre alegători (nici credentiale): oricine îl poate primi.

import type { AuditBundleResponse, Candidate } from './contract/index.js'
import { contestGroups } from './contests.js'
import { quorumState } from './quorum.js'

export const RESULT_EXPORT_FORMAT = 'evoting-result/v1'

export interface ResultExportOption {
  name: string
  description: string
  kind: Candidate['kind']
  votes: number
  /** Din buletinele numărate, cu două zecimale (0 dacă nu s-a numărat niciunul). */
  percent: number
}

export interface ResultExport {
  format: typeof RESULT_EXPORT_FORMAT
  exportedAt: string
  election: {
    id: string
    title: string
    status: string
    opensAt: string
    closesAt: string
    protocolVersion: number
    requireNfc: boolean
    activeAuthentication: string
    allowRevote: boolean
    quorum: { numerator: number; denominator: number; required: number; reached: boolean }
    /** t din n; null = toți trustees. */
    threshold: number | null
    trustees: number
    eligible: number
    registered: number
    voters: number
    ballots: number
    cancellation: { at: string; reason: string } | null
  }
  result: { publishedAt: string; totalBallots: number } | null
  contests: { title: string; position: number; options: ResultExportOption[] }[]
  /** Registrul public la momentul exportului: ultima intrare și hash-ul ei (codul de urmărire). */
  board: { seq: number; head: string }
  /** Marca de timp RFC 3161 de la închidere (null dacă scrutinul nu are una). */
  timestamp: { tsaUrl: string; genTime: string; boardSeq: number; boardHead: string } | null
}

const percentOf = (votes: number, total: number) => (total === 0 ? 0 : Math.round((votes / total) * 10_000) / 100)

export function buildResultExport(bundle: Pick<AuditBundleResponse, 'election' | 'result' | 'head' | 'timestamp'>, now = new Date()): ResultExport {
  const e = bundle.election
  const result = bundle.result
  const votes = new Map(result?.counts.map((c) => [c.candidateId, c.votes]) ?? [])
  const total = result?.totalBallots ?? 0
  const quorum = quorumState(e)
  return {
    format: RESULT_EXPORT_FORMAT,
    exportedAt: now.toISOString(),
    election: {
      id: e.id,
      title: e.title,
      status: e.status,
      opensAt: e.opensAt,
      closesAt: e.closesAt,
      protocolVersion: e.protocolVersion,
      requireNfc: e.requireNfc,
      activeAuthentication: e.activeAuthentication,
      allowRevote: e.allowRevote,
      quorum: { numerator: e.quorum.numerator, denominator: e.quorum.denominator, required: quorum.required, reached: quorum.reached },
      threshold: e.threshold,
      trustees: e.trustees.length,
      eligible: e.stats.eligible,
      registered: e.stats.registered,
      voters: e.stats.voters,
      ballots: e.stats.ballots,
      cancellation: e.cancellation,
    },
    result: result ? { publishedAt: result.publishedAt, totalBallots: result.totalBallots } : null,
    contests: contestGroups(e).map((g) => ({
      title: g.contest.title,
      position: g.contest.position,
      options: g.candidates.map((c) => {
        const v = votes.get(c.id) ?? 0
        return { name: c.name, description: c.description, kind: c.kind, votes: v, percent: percentOf(v, total) }
      }),
    })),
    board: { seq: bundle.head.seq, head: bundle.head.hash },
    timestamp: bundle.timestamp
      ? { tsaUrl: bundle.timestamp.tsaUrl, genTime: bundle.timestamp.genTime, boardSeq: bundle.timestamp.boardSeq, boardHead: bundle.timestamp.boardHead }
      : null,
  }
}

export const resultExportJson = (x: ResultExport) => `${JSON.stringify(x, null, 2)}\n`

/** O celulă CSV (RFC 4180): între ghilimele dacă are virgulă, ghilimele sau rânduri noi; ghilimelele se dublează. */
const cell = (value: string | number | boolean | null) => {
  const text = value === null ? '' : String(value)
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}
const line = (values: (string | number | boolean | null)[]) => values.map(cell).join(',')

/**
 * CSV în două blocuri, despărțite de un rând gol: întâi metadatele (`camp,valoare`), apoi rezultatul, câte un rând
 * pentru fiecare opțiune. Procentele cu punct zecimal, ca orice program să le citească drept numere. Rândurile se
 * termină cu CRLF (RFC 4180); fișierul începe cu BOM, ca Excel să recunoască diacriticele (UTF-8).
 */
export function resultExportCsv(x: ResultExport): string {
  const e = x.election
  const meta: [string, string | number | boolean | null][] = [
    ['format', x.format],
    ['exportat_la', x.exportedAt],
    ['scrutin_id', e.id],
    ['titlu', e.title],
    ['stare', e.status],
    ['deschidere', e.opensAt],
    ['inchidere', e.closesAt],
    ['protocol', e.protocolVersion],
    ['doar_nfc', e.requireNfc],
    ['active_authentication', e.activeAuthentication],
    ['revot', e.allowRevote],
    ['cvorum', e.quorum.numerator === 0 ? 'fara' : `${e.quorum.numerator}/${e.quorum.denominator} + 1`],
    ['cvorum_necesar', e.quorum.required],
    ['cvorum_atins', e.quorum.reached],
    ['prag_trustees', e.threshold === null ? `toti (${e.trustees})` : `${e.threshold} din ${e.trustees}`],
    ['eligibili', e.eligible],
    ['inregistrati', e.registered],
    ['au_votat', e.voters],
    ['buletine_pe_registru', e.ballots],
    ['buletine_numarate', x.result?.totalBallots ?? null],
    ['rezultat_publicat_la', x.result?.publishedAt ?? null],
    ['anulat_la', e.cancellation?.at ?? null],
    ['motivul_anularii', e.cancellation?.reason ?? null],
    ['registru_ultima_pozitie', x.board.seq],
    ['registru_hash', x.board.head],
    ['marca_timp_autoritate', x.timestamp?.tsaUrl ?? null],
    ['marca_timp_ora', x.timestamp?.genTime ?? null],
    ['marca_timp_pozitie', x.timestamp?.boardSeq ?? null],
    ['marca_timp_hash', x.timestamp?.boardHead ?? null],
  ]
  const rows = [line(['camp', 'valoare']), ...meta.map(([k, v]) => line([k, v])), '', line(['scrutin', 'optiune', 'tip', 'voturi', 'procent'])]
  for (const c of x.contests) {
    for (const o of c.options) rows.push(line([c.title, o.name, o.kind === 'blank' ? 'vot alb' : 'candidat', o.votes, o.percent.toFixed(2)]))
  }
  return `\uFEFF${rows.join('\r\n')}\r\n`
}

/** Numele fișierului: rezultat-<ID scrutin>.csv sau .json. */
export const resultExportFileName = (electionId: string, format: 'csv' | 'json') => `rezultat-${electionId}.${format}`
