import { Link } from 'react-router'
import { api } from '../../api'
import { canEdit, logoutAdmin, useAdmin } from '../../api/admin'
import { ErrorBox, Loading, StatusBadge } from '../../components/ui'
import { usePageTitle } from '../../lib/usePageTitle'
import { formatInterval, roleLabel } from '../../lib/format'
import { useAsync } from '../../lib/useAsync'

export function CommissionList() {
  const admin = useAdmin()
  usePageTitle('Panoul comisiei')
  const { data, error, loading, reload } = useAsync(() => api.listElections(), [])

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Panoul comisiei</h1>
          <p className="lead">
            {admin.name}, {roleLabel[admin.role]}.{' '}
            {canEdit(admin)
              ? 'Creează scrutine, importă lista eligibililor și deschide sau închide votul.'
              : 'Vezi scrutinele, statisticile și jurnalul de audit, fără să poți schimba ceva.'}
          </p>
        </div>
        <div className="page-actions">
          <Link to="/comisie/membri" className="btn">
            Membri
          </Link>
          <button type="button" className="btn" onClick={() => void logoutAdmin(api.adminLogout)}>
            Ieșire
          </button>
          {canEdit(admin) && (
            <Link to="/comisie/nou" className="btn btn-primary">
              Scrutin nou
            </Link>
          )}
        </div>
      </div>

      {loading && !data && <Loading />}
      {error && <ErrorBox error={error} onRetry={reload} />}

      {data && data.length === 0 && (
        <div className="state">
          <span className="state-title">Niciun scrutin încă</span>
          {canEdit(admin) ? 'Începe cu „Scrutin nou”: titlul, intervalul, candidații și trustees.' : 'Comisia n-a creat încă niciun scrutin.'}
        </div>
      )}
      {data && data.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Scrutin</th>
                <th>Stare</th>
                <th className="hide-sm">Interval</th>
                <th className="num">Eligibili</th>
                <th className="num hide-sm">Înregistrați</th>
                <th className="num">Buletine</th>
              </tr>
            </thead>
            <tbody>
              {data.map((e) => (
                <tr key={e.id}>
                  <td>
                    <Link to={`/comisie/${e.id}`} className="strong-link">
                      {e.title}
                    </Link>
                  </td>
                  <td>
                    <StatusBadge status={e.status} />
                  </td>
                  <td className="muted nowrap hide-sm">{formatInterval(e.opensAt, e.closesAt)}</td>
                  <td className="num">{e.stats.eligible}</td>
                  <td className="num hide-sm">{e.stats.registered}</td>
                  <td className="num">{e.stats.ballots}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
