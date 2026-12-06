import { useNavigate, useParams } from 'react-router'
import { api } from '../../api'
import { BackLink, ErrorBox, Loading } from '../../components/ui'
import { usePageTitle } from '../../lib/usePageTitle'
import { useAsync } from '../../lib/useAsync'
import { ElectionForm } from './ElectionForm'

/** Modificarea unui scrutin în configurare: titlu, interval, scrutinele de pe buletin, vot alb, „doar NFC”, revot și cvorum. */
export function CommissionEdit() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const election = useAsync(() => api.getElection(id), [id])
  usePageTitle('Modifică scrutinul')

  if (election.loading && !election.data) return <Loading />
  if (election.error) return <ErrorBox error={election.error} onRetry={election.reload} />
  const e = election.data!

  return (
    <>
      <BackLink to={`/comisie/${e.id}`}>{e.title}</BackLink>
      <div className="page-head">
        <h1>Modifică scrutinul</h1>
      </div>
      {e.status !== 'draft' ? (
        <div className="state">Scrutinul se poate modifica doar în configurare.</div>
      ) : (
        <ElectionForm
          initial={e}
          submitLabel="Salvează modificările"
          onSubmit={async ({ title, opensAt, closesAt, candidates, contests, allowBlank, requireNfc, allowRevote, quorum }) => {
            // trustees și pragul nu se trimit: nu se pot schimba după creare (au token-uri emise). Restul da, inclusiv
            // scrutinele multiple de pe buletin, revotul și cvorumul (înainte se pierdeau la salvare).
            await api.updateElection(e.id, { title, opensAt, closesAt, candidates, contests, allowBlank, requireNfc, allowRevote, quorum })
            navigate(`/comisie/${e.id}`)
          }}
        />
      )}
    </>
  )
}
