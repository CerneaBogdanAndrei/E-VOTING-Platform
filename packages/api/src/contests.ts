// Scrutinele de pe același buletin: gruparea opțiunilor pe scrutine și forma datelor de la comisie.

import { ApiError, type Candidate, type CandidateInput, type Contest, type CreateElectionInput, type Election } from './contract/index.js'

/** Sufixul ID-ului opțiunii „vot alb”. */
export const BLANK_ID = 'alb'

export interface ContestGroup {
  contest: Contest
  /** Opțiunile scrutinului, în ordinea de pe buletin (votul alb, dacă există, la final). */
  candidates: Candidate[]
}

/** Opțiunile grupate pe scrutine, în ordinea de pe buletin. */
export function contestGroups(e: Pick<Election, 'contests' | 'candidates'>): ContestGroup[] {
  return [...e.contests]
    .sort((a, b) => a.position - b.position)
    .map((contest) => ({
      contest,
      candidates: e.candidates.filter((c) => c.contest === contest.position).sort((a, b) => a.position - b.position),
    }))
}

/** Câte opțiuni are fiecare scrutin (pentru criptografie); un singur element la un scrutin obișnuit. */
export const contestSizes = (e: Pick<Election, 'contests' | 'candidates'>) => contestGroups(e).map((g) => g.candidates.length)

export const MAX_CONTESTS = 10

/**
 * Scrutinele cerute de comisie: `contests` (mai multe pe buletin) sau `candidates` (unul singur, cu titlul
 * scrutinului). Validează forma; numărul de candidați per scrutin îl verifică serverul.
 */
export function contestsInput(input: Pick<CreateElectionInput, 'candidates' | 'contests'>, title: string): { title: string; candidates: CandidateInput[] }[] {
  if (input.contests !== undefined) {
    if (input.candidates !== undefined) throw new ApiError(400, 'Trimite fie `candidates` (un scrutin), fie `contests` (mai multe), nu amândouă')
    if (!Array.isArray(input.contests) || input.contests.length < 1) throw new ApiError(400, 'Lista scrutinelor de pe buletin e goală')
    if (input.contests.length > MAX_CONTESTS) throw new ApiError(400, `Cel mult ${MAX_CONTESTS} scrutine pe același buletin`)
    return input.contests.map((c, k) => {
      const t = typeof c?.title === 'string' ? c.title.trim() : ''
      if (!t) throw new ApiError(400, `Scrutinul ${k + 1} de pe buletin nu are titlu`)
      if (t.length > 200) throw new ApiError(400, `Titlul scrutinului ${k + 1} e prea lung (cel mult 200 de caractere)`)
      if (!Array.isArray(c.candidates)) throw new ApiError(400, `Scrutinul „${t}” nu are lista de candidați`)
      return { title: t, candidates: c.candidates }
    })
  }
  if (!Array.isArray(input.candidates)) throw new ApiError(400, 'Lipsește lista de candidați')
  return [{ title, candidates: input.candidates }]
}

/**
 * Scrutinele de pe buletin și opțiunile lor, cu pozițiile pe tot buletinul; votul alb, dacă e cerut, e ultima
 * opțiune a fiecărui scrutin. Cu un singur scrutin, ID-urile rămân cele de până acum (`…-c1`, `…-alb`).
 */
export function buildBallot(
  electionId: string,
  contests: { title: string; candidates: CandidateInput[] }[],
  allowBlank: boolean | undefined,
): { contests: Contest[]; candidates: Candidate[] } {
  const many = contests.length > 1
  const candidates: Candidate[] = []
  contests.forEach((contest, k) => {
    if (contest.candidates.length < 2)
      throw new ApiError(400, many ? `Scrutinul „${contest.title}” are nevoie de cel puțin doi candidați` : 'Sunt necesari cel puțin doi candidați')
    const prefix = many ? `${electionId}-s${k + 1}` : electionId
    contest.candidates.forEach((c, i) =>
      candidates.push({ id: `${prefix}-c${i + 1}`, name: c.name, description: c.description, position: candidates.length, kind: 'candidate', contest: k }),
    )
    if (allowBlank) candidates.push({ id: `${prefix}-${BLANK_ID}`, name: 'Vot alb', description: '', position: candidates.length, kind: 'blank', contest: k })
  })
  return { contests: contests.map((c, k) => ({ id: `${electionId}-s${k + 1}`, title: c.title, position: k })), candidates }
}
