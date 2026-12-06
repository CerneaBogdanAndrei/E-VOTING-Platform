// Pagina publică a unui scrutin: participarea și cele cinci tab-uri (rezultat, registru, verificare publică,
// audit Benaloh, parametri). Fiecare tab e în ./tabs; tab-ul ales e în adresă (?tab=...).

import { Link, useParams } from 'react-router'
import { api } from '../../api'
import { BackLink, Countdown, ErrorBox, Loading, Message, StatusBadge, TabPanel, Tabs, Turnout } from '../../components/ui'
import { formatFullDateTime, formatInterval } from '../../lib/format'
import { usePageTitle } from '../../lib/usePageTitle'
import { useAsync } from '../../lib/useAsync'
import { useTabParam } from '../../lib/useTabParam'
import { BenalohTab } from './tabs/BenalohTab'
import { BoardTab } from './tabs/BoardTab'
import { ParametersTab } from './tabs/ParametersTab'
import { ResultTab } from './tabs/ResultTab'
import { VerificationTab } from './tabs/VerificationTab'

const TABS = [
  ['rezultat', 'Rezultat'],
  ['registru', 'Registrul public'],
  ['verificare', 'Verificare publică'],
  ['audit', 'Audit buletin'],
  ['parametri', 'Parametri publici'],
] as const

type Tab = (typeof TABS)[number][0]
const KEYS = TABS.map(([k]) => k)

export function ElectionPublic() {
  const { id = '' } = useParams()
  const election = useAsync(() => api.getElection(id), [id])
  const e = election.data
  // după numărare, rezultatul e ce caută cei mai mulți; până atunci, registrul
  const [tab, setTab] = useTabParam<Tab>(KEYS, e?.status === 'tallied' ? 'rezultat' : 'registru')
  usePageTitle(e?.title)

  if (election.loading && !e) return <Loading />
  if (election.error) return <ErrorBox error={election.error} onRetry={election.reload} />
  if (!e) return null

  return (
    <>
      <BackLink to="/">Scrutine</BackLink>
      <div className="page-head">
        <div>
          <div className="row gap-s">
            <StatusBadge status={e.status} />
            <span className="muted small">{formatInterval(e.opensAt, e.closesAt)}</span>
          </div>
          <h1>{e.title}</h1>
          <Countdown status={e.status} opensAt={e.opensAt} closesAt={e.closesAt} />
        </div>
        <div className="page-actions">
          <Link to={`/scrutin/${e.id}/proces-verbal`} className="btn">
            Proces-verbal
          </Link>
          <button type="button" className="btn" onClick={election.reload}>
            Reîmprospătează
          </button>
        </div>
      </div>

      {e.cancellation && (
        <Message kind="bad">
          Scrutinul a fost anulat de comisie pe {formatFullDateTime(e.cancellation.at)}. Motivul: {e.cancellation.reason}. Buletinele nu se decriptează și nu se
          publică rezultat; registrul rămâne public.
        </Message>
      )}

      <Turnout election={e} />

      <Tabs tabs={TABS} current={tab} onChange={setTab} label="Despre acest scrutin" idPrefix="scrutin" />
      <TabPanel idPrefix="scrutin" current={tab}>
        {tab === 'rezultat' && <ResultTab election={e} />}
        {tab === 'registru' && <BoardTab election={e} />}
        {tab === 'verificare' && <VerificationTab election={e} />}
        {tab === 'audit' && <BenalohTab election={e} />}
        {tab === 'parametri' && <ParametersTab election={e} />}
      </TabPanel>
    </>
  )
}
