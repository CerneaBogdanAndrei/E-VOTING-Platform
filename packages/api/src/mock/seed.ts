// Scrutinele de demonstrație: unul deschis (cu câteva voturi), unul în configurare
// și unul numărat. Se generează la prima cerere, cu CNP-uri fictive. Datele sunt
// relative la ziua de azi, ca scrutinul deschis să fie mereu în intervalul lui de vot,
// iar orele sunt rotunde, ca la un scrutin real (8:00 – 20:00), nu ora la care s-a pornit aplicația.

import { generateCnp } from '../identity/cnp.js'
import { addEligible, close, simulateKeys, simulateTallyNow, voteRandomly } from './rules.js'
import type { MockContext } from './state.js'

export interface SeedVoters {
  /** Câți alegători au votat deja în scrutinul deschis. */
  open: number
  /** Câți alegători au votat în scrutinul numărat. */
  tallied: number
}

const TRUSTEES = [{ name: 'Comisia electorală' }, { name: 'Observatori independenți' }, { name: 'Reprezentanții candidaților' }]

const HOUR = 3600_000

/** Ziua `days` față de azi, la ora `hour` (ora locală a dispozitivului). */
function dayAt(now: number, days: number, hour: number): Date {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() + days)
  d.setHours(hour)
  return d
}
const at = (now: number, days: number, hour: number) => dayAt(now, days, hour).toISOString()

export function seedDemoElections(ctx: MockContext, seedVoters: SeedVoters, now = Date.now()) {
  const cnps = (n: number) => Array.from({ length: n }, () => generateCnp(ctx.rand))

  // deschis de trei zile, se închide peste patru
  const consiliu = ctx.newState(
    {
      title: 'Reprezentanți studenți – Consiliul Facultății ACIEE',
      opensAt: at(now, -3, 8),
      closesAt: at(now, 4, 20),
      candidates: [
        { name: 'Andrei Munteanu', description: 'Calculatoare, anul III' },
        { name: 'Ioana Dumitrescu', description: 'Automatică, anul II' },
        { name: 'Mihai Stoica', description: 'Electronică, anul IV' },
      ],
      trustees: TRUSTEES,
      allowBlank: true,
    },
    'consiliu-aciee-2026',
  ).state
  addEligible(ctx, consiliu, cnps(150))
  simulateKeys(ctx, consiliu)
  consiliu.data.status = 'open'
  voteRandomly(ctx, consiliu, seedVoters.open, [5, 4, 3, 1], dayAt(now, -2, 9), 26 * HOUR, false)

  // în configurare, se deschide peste cinci zile
  const senat = ctx.newState(
    {
      title: 'Reprezentant studenți – Senatul UDJG',
      opensAt: at(now, 5, 8),
      closesAt: at(now, 7, 18),
      candidates: [
        { name: 'Elena Radu', description: 'Științe Economice, master' },
        { name: 'Vlad Ionescu', description: 'ACIEE, anul IV' },
        { name: 'Cristina Marin', description: 'Litere, anul III' },
      ],
      trustees: TRUSTEES,
    },
    'senat-udjg-2026',
  ).state

  // încheiat și numărat acum trei săptămâni
  const consultare = ctx.newState(
    {
      title: 'Consultare: proiectul finanțat de Liga Studenților',
      opensAt: at(now, -23, 8),
      closesAt: at(now, -21, 18),
      candidates: [
        { name: 'Hackathon studențesc', description: 'Eveniment de 48 de ore, premii' },
        { name: 'Sala de lectură', description: 'Renovare și program prelungit' },
        { name: 'Burse de mobilitate', description: 'Cinci burse pentru conferințe' },
      ],
      trustees: TRUSTEES,
      // o consultare: rezultatul contează oricâți participă
      quorum: { numerator: 0, denominator: 1 },
    },
    'consultare-liga-2026',
  ).state
  addEligible(ctx, consultare, cnps(60))
  simulateKeys(ctx, consultare)
  consultare.data.status = 'open'
  voteRandomly(ctx, consultare, seedVoters.tallied, [3, 5, 2], dayAt(now, -23, 9), 48 * HOUR, false)
  close(consultare)
  simulateTallyNow(ctx, consultare)
  // rezultatul a fost publicat în seara închiderii, nu acum, când se generează demonstrația
  if (consultare.result) consultare.result.publishedAt = at(now, -21, 20)

  for (const s of [consiliu, senat, consultare]) ctx.store.set(s.data.id, s)
}
