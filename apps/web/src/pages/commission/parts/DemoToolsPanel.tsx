import { demoTools, type Election } from '../../../api'

type Act = (name: string, fn: () => Promise<unknown>, ok?: (value: unknown) => string) => Promise<void>

/**
 * Doar pe serverul integrat (modul demonstrativ): trustees și alegătorii nu au aici calculatoarele și
 * telefoanele lor, așa că butoanele fac ce ar face CLI-ul trustee și aplicația de vot, cu aceeași criptografie.
 */
export function DemoToolsPanel({ election: e, busy, act }: { election: Election; busy: boolean; act: Act }) {
  if (!demoTools) return null
  const tools = demoTools
  const keysMissing = e.trustees.filter((t) => !t.publicKeyShare).length
  return (
    <div className="card card-dev">
      <h3>Demonstrație: trustees și alegători</h3>
      <p className="hint">
        Pe un server real, trustees își generează cheile și decriptează cu CLI-ul, pe calculatoarele lor, iar alegătorii votează din aplicația de telefon. Aici,
        butoanele fac același lucru, cu aceeași criptografie.
      </p>
      <div className="row gap-s">
        <button
          type="button"
          className="btn"
          disabled={busy || e.status !== 'draft' || keysMissing === 0}
          onClick={() =>
            act(
              'keys',
              () => tools.simulateTrusteeKeys(e.id),
              () => 'Trustees au trimis cheile.',
            )
          }
        >
          Trustees își generează cheile
        </button>
        <button
          type="button"
          className="btn"
          disabled={busy || e.status !== 'open'}
          onClick={() =>
            act(
              'voters',
              () => tools.simulateVoters(e.id, 10),
              (n) => `Au votat ${n} alegători de test.`,
            )
          }
        >
          Votează 10 alegători de test
        </button>
        <button
          type="button"
          className="btn"
          disabled={busy || e.status !== 'closed'}
          onClick={() =>
            act(
              'tally',
              () => tools.simulateTally(e.id),
              () => 'Trustees au decriptat totalul, iar rezultatul e publicat.',
            )
          }
        >
          Trustees decriptează rezultatul
        </button>
      </div>
    </div>
  )
}
