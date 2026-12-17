// Pagina unui scrutin pentru comisie: starea, acțiunile (deschide/închide/anulează/modifică/șterge), trustees,
// candidații, importul eligibililor, hash-ul de publicat independent și jurnalul.
// Bucățile mari sunt în ./parts.

import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { ACTIVE_AUTHENTICATION_LABEL, api, demoTools, quorumLabel, quorumState, thresholdLabel, type TrusteeToken } from '../../api'
import { canEdit, useAdmin } from '../../api/admin'
import { BackLink, ContestList, Countdown, ErrorBox, Hash, Loading, Message, Stat, StatusBadge, type MessageKind } from '../../components/ui'
import { usePageTitle } from '../../lib/usePageTitle'
import { formatFullDateTime, formatInterval, percent, plural } from '../../lib/format'
import { forgetTrusteeTokens, loadTrusteeTokens, saveTrusteeTokens } from '../../lib/trusteeTokens'
import { useAsync } from '../../lib/useAsync'
import { AuditLog } from './parts/AuditLog'
import { BoardHead } from './parts/BoardHead'
import { EligibleImport } from './parts/EligibleImport'
import { ElectronicVoters } from './parts/ElectronicVoters'
import { IdentityPurge } from './parts/IdentityPurge'
import { DemoToolsPanel } from './parts/DemoToolsPanel'
import { Steps } from './parts/Steps'
import { AutoDecrypt } from './parts/AutoDecrypt'
import { PendingActions } from './parts/PendingActions'
import { ResultExport } from './parts/ResultExport'
import { TrusteeTokens } from './parts/TrusteeTokens'

export function CommissionElection() {
  const { id = '' } = useParams()
  const admin = useAdmin()
  const navigate = useNavigate()
  const election = useAsync(() => api.getElection(id), [id])
  usePageTitle(election.data ? `Comisie: ${election.data.title}` : 'Panoul comisiei')
  const location = useLocation()
  const fromCreate = (location.state as { trusteeTokens?: TrusteeToken[] } | null)?.trusteeTokens
  // token-urile vin o singură dată, de la pagina de creare; rămân în acest tab până la „Am transmis”
  const [trusteeTokens, setTrusteeTokens] = useState<TrusteeToken[] | undefined>(() => {
    if (fromCreate) saveTrusteeTokens(id, fromCreate)
    return fromCreate ?? loadTrusteeTokens(id)
  })
  useEffect(() => {
    // scoase din istoricul browserului: altfel ar reapărea după „Am transmis” la o reîncărcare
    if (fromCreate) navigate(location.pathname, { replace: true, state: null })
  }, [fromCreate, location.pathname, navigate])
  const forgetTokens = () => {
    forgetTrusteeTokens(id)
    setTrusteeTokens(undefined)
  }
  const [busy, setBusy] = useState<string>()
  const [message, setMessage] = useState<{ kind: MessageKind; text: string }>()
  const [confirmDelete, setConfirmDelete] = useState(false)
  // închiderea e ireversibilă (agregatul se publică, nu se mai poate vota), deci cere confirmare, ca ștergerea
  const [confirmClose, setConfirmClose] = useState(false)
  // anularea: tot ireversibilă, cu motivul scris de comisie (apare public și în jurnal)
  const [cancelReason, setCancelReason] = useState<string>()
  // confirmarea dublă: cererile se reîncarcă după fiecare acțiune
  const [actionsVersion, setActionsVersion] = useState(0)

  /** Rulează o acțiune, afișează rezultatul și reîncarcă scrutinul. */
  const act = async (name: string, fn: () => Promise<unknown>, ok?: (value: unknown) => string) => {
    setBusy(name)
    setMessage(undefined)
    try {
      const value = await fn()
      if (ok) setMessage({ kind: 'ok', text: ok(value) })
      election.reload()
      setActionsVersion((n) => n + 1)
    } catch (err) {
      setMessage({ kind: 'bad', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setBusy(undefined)
    }
  }

  const remove = async () => {
    setBusy('delete')
    try {
      await api.deleteElection(id)
      navigate('/comisie')
    } catch (err) {
      setMessage({ kind: 'bad', text: err instanceof Error ? err.message : String(err) })
      setBusy(undefined)
      setConfirmDelete(false)
    }
  }

  if (election.loading && !election.data) return <Loading />
  if (election.error) return <ErrorBox error={election.error} onRetry={election.reload} />
  const e = election.data!
  const editable = canEdit(admin)
  const keysMissing = e.trustees.filter((t) => !t.publicKeyShare).length
  // t-din-n: după chei, părțile (runda 2) și confirmările (runda 3) fiecărui trustee
  const dealingsMissing = e.threshold === null ? 0 : e.trustees.filter((t) => !t.dkg).length
  const confirmationsMissing = e.threshold === null ? 0 : e.trustees.filter((t) => !t.dkgConfirmed).length
  const quorum = quorumState(e)
  const cancellable = editable && (e.status === 'open' || e.status === 'closed')

  return (
    <>
      <BackLink to="/comisie">Panoul comisiei</BackLink>
      <div className="page-head">
        <div>
          <div className="row gap-s">
            <StatusBadge status={e.status} />
            <span className="muted small">{formatInterval(e.opensAt, e.closesAt)}</span>
            <span className="muted small mono hide-sm">{e.id}</span>
          </div>
          <h1>{e.title}</h1>
          <Countdown status={e.status} opensAt={e.opensAt} closesAt={e.closesAt} />
        </div>
        <div className="page-actions">
          <Link to={`/scrutin/${e.id}`} className="btn">
            Pagina publică
          </Link>
          <Link to={`/scrutin/${e.id}/proces-verbal`} className="btn">
            Proces-verbal
          </Link>
          {editable && e.status === 'draft' && (
            <>
              <Link to={`/comisie/${e.id}/editare`} className="btn">
                Modifică
              </Link>
              {confirmDelete ? (
                <>
                  <button type="button" className="btn btn-danger" disabled={!!busy} onClick={remove}>
                    Da, șterge definitiv
                  </button>
                  <button type="button" className="btn" onClick={() => setConfirmDelete(false)}>
                    Nu
                  </button>
                </>
              ) : (
                <button type="button" className="btn" disabled={!!busy} onClick={() => setConfirmDelete(true)}>
                  Șterge
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary"
                disabled={!!busy}
                onClick={() =>
                  act(
                    'open',
                    () => api.openElection(e.id),
                    () => 'Votul este deschis.',
                  )
                }
              >
                Deschide votul
              </button>
            </>
          )}
          {editable && e.status === 'open' && !confirmClose && (
            <button type="button" className="btn btn-danger" disabled={!!busy} onClick={() => setConfirmClose(true)}>
              Închide votul
            </button>
          )}
          {editable && e.status === 'open' && confirmClose && (
            <>
              <span className="muted small">Închiderea e definitivă: nimeni nu mai poate vota.</span>
              <button
                type="button"
                className="btn btn-danger"
                disabled={!!busy}
                onClick={() =>
                  (admin.dualControl
                    ? act(
                        'close',
                        () => api.requestAction(e.id, { action: 'close' }),
                        () => 'Cererea de închidere a fost trimisă. Votul se închide când o aprobă alt membru al comisiei.',
                      )
                    : act(
                        'close',
                        () => api.closeElection(e.id),
                        () => 'Votul este închis. Urmează decriptarea de către trustees.',
                      )
                  ).finally(() => setConfirmClose(false))
                }
              >
                {admin.dualControl ? 'Da, cere închiderea' : 'Da, închide votul acum'}
              </button>
              <button type="button" className="btn" onClick={() => setConfirmClose(false)}>
                Nu
              </button>
            </>
          )}
          {cancellable && cancelReason === undefined && !confirmClose && (
            <button type="button" className="btn" disabled={!!busy} onClick={() => setCancelReason('')}>
              Anulează scrutinul
            </button>
          )}
        </div>
      </div>

      {cancellable && cancelReason !== undefined && (
        <form
          className="card card-danger"
          onSubmit={(ev) => {
            ev.preventDefault()
            ;(admin.dualControl
              ? act(
                  'cancel',
                  () => api.requestAction(e.id, { action: 'cancel', reason: cancelReason }),
                  () => 'Cererea de anulare a fost trimisă. Scrutinul se anulează când o aprobă alt membru al comisiei.',
                )
              : act(
                  'cancel',
                  () => api.cancelElection(e.id, cancelReason),
                  () => 'Scrutinul a fost anulat. Nu se mai votează și nu se publică rezultat.',
                )
            ).finally(() => setCancelReason(undefined))
          }}
        >
          <h3>Anularea scrutinului</h3>
          <p className="hint">
            Anularea e definitivă: votul se oprește, buletinele nu se mai decriptează și nu se publică rezultat. Registrul și înregistrările rămân publice, ca
            oricine să vadă ce s-a anulat. Motivul apare pe pagina publică, în procesul-verbal și în jurnal.
          </p>
          <label className="field">
            <span>Motivul anulării</span>
            <textarea
              className="input"
              rows={2}
              maxLength={500}
              value={cancelReason}
              onChange={(ev) => setCancelReason(ev.target.value)}
              placeholder="ex. Lista de candidați conținea o eroare"
              required
            />
          </label>
          <div className="row gap-s">
            <button className="btn btn-danger" disabled={!!busy || cancelReason.trim().length < 5}>
              {admin.dualControl ? 'Da, cere anularea' : 'Da, anulează definitiv'}
            </button>
            <button type="button" className="btn" onClick={() => setCancelReason(undefined)}>
              Nu
            </button>
          </div>
        </form>
      )}

      {!editable && <Message kind="warn">Ești observator: vezi tot, dar nu poți schimba nimic.</Message>}
      {message && <Message kind={message.kind}>{message.text}</Message>}

      {e.cancellation && (
        <Message kind="bad">
          Scrutin anulat pe {formatFullDateTime(e.cancellation.at)}. Motivul: {e.cancellation.reason}
        </Message>
      )}

      <Steps election={e} />

      {editable && (
        <PendingActions
          election={e}
          version={actionsVersion}
          onChange={() => {
            election.reload()
            setActionsVersion((n) => n + 1)
          }}
        />
      )}

      {trusteeTokens && <TrusteeTokens election={e} tokens={trusteeTokens} onDone={forgetTokens} onKeysReady={election.reload} />}

      <div className="stats">
        <Stat label="Eligibili" value={e.stats.eligible} />
        <Stat label="Înregistrați" value={e.stats.registered} hint={percent(e.stats.registered, e.stats.eligible)} />
        <Stat
          label="Au votat"
          value={e.stats.voters}
          hint={`participare ${percent(e.stats.voters, e.stats.eligible)}${e.stats.ballots > e.stats.voters ? `, ${plural(e.stats.ballots, 'buletin', 'buletine')} cu revoturi` : ''}`}
        />
        {e.quorum.numerator > 0 ? (
          <Stat label={`Cvorum (${quorumLabel(e.quorum)})`} value={quorum.required} hint={quorum.reached ? 'atins' : `mai trebuie ${quorum.missing}`} />
        ) : (
          <Stat label="Cvorum" value="—" hint="fără cvorum" />
        )}
      </div>

      <div className="grid-2">
        <div className="card">
          <h3>Trustees</h3>
          <p className="hint">
            Decriptarea cere {thresholdLabel(e.threshold, e.trustees.length)}.{' '}
            {keysMissing > 0
              ? `${keysMissing === 1 ? 'Lipsește o cheie' : `Lipsesc ${plural(keysMissing, 'cheie', 'chei')}`}. Fiecare trustee rulează CLI-ul: publică întâi angajamentul cheii, apoi, după ce le au toți, trimite doar Yᵢ; cheia secretă rămâne la el. Sau, în modul rapid, panoul generează toate cheile deodată.`
              : dealingsMissing > 0
                ? `Cheile au sosit; urmează părțile criptate (evoting-trustee share): mai lipsesc de la ${plural(dealingsMissing, 'trustee', 'trustees')}.`
                : confirmationsMissing > 0
                  ? `Părțile au sosit; fiecare trustee le verifică (evoting-trustee confirm): mai lipsesc ${plural(confirmationsMissing, 'confirmare', 'confirmări')}.`
                  : 'Toate cheile au fost primite, iar cheia scrutinului e publicată.'}
          </p>
          <ul className="list-plain">
            {e.trustees.map((t) => (
              <li key={t.id} className="trustee">
                <span>{t.name}</span>
                <span className="row gap-s">
                  {t.publicKeyShare ? (
                    <Hash value={t.publicKeyShare} />
                  ) : e.protocolVersion >= 2 && !t.keyCommitment ? (
                    <span className="badge badge-warn">așteaptă angajamentul</span>
                  ) : (
                    <span className="badge badge-warn">{e.protocolVersion >= 2 ? 'angajament publicat, așteaptă cheia' : 'așteaptă cheia'}</span>
                  )}
                  {e.threshold !== null &&
                    t.publicKeyShare &&
                    e.status === 'draft' &&
                    (t.dkgConfirmed ? (
                      <span className="badge badge-ok">părți confirmate</span>
                    ) : t.dkg ? (
                      <span className="badge badge-warn">așteaptă confirmarea</span>
                    ) : (
                      <span className="badge badge-warn">așteaptă părțile</span>
                    ))}
                  {(e.status === 'closed' || e.status === 'tallied') &&
                    (t.partialDecryptionSubmitted ? (
                      <span className="badge badge-ok">decriptare trimisă</span>
                    ) : e.status === 'tallied' ? (
                      <span className="badge badge-draft">nu a fost nevoie</span>
                    ) : (
                      <span className="badge badge-warn">așteaptă decriptarea</span>
                    ))}
                </span>
              </li>
            ))}
          </ul>
          {e.publicKey && (
            <div className="kv">
              <span>Cheia scrutinului</span>
              <Hash value={e.publicKey} head={12} tail={8} />
            </div>
          )}
        </div>

        <div className="card">
          <h3>Opțiuni de vot</h3>
          <ContestList election={e} />
          <p className="hint mt-s">
            Înregistrare:{' '}
            {e.requireNfc
              ? `doar cu cartea electronică (NFC), scanarea optică e refuzată; Active Authentication: ${ACTIVE_AUTHENTICATION_LABEL[e.activeAuthentication].toLowerCase()}.`
              : 'prin scanarea buletinului (OCR) sau prin NFC.'}{' '}
            {e.allowRevote ? 'Revotul e permis: contează ultimul vot.' : 'Un singur vot per alegător.'}
          </p>
        </div>
      </div>

      {(e.status === 'draft' || e.status === 'open') && editable && <EligibleImport election={e} onImported={election.reload} />}

      {e.status === 'closed' && editable && <AutoDecrypt election={e} onDone={election.reload} />}

      {e.status === 'tallied' && <ResultExport election={e} />}

      {(e.status === 'closed' || e.status === 'tallied') && editable && !e.purgedAt && <ElectronicVoters election={e} />}

      {(e.status === 'tallied' || e.status === 'cancelled') && editable && (
        <IdentityPurge
          election={e}
          dualControl={admin.dualControl}
          onPurged={() => {
            election.reload()
            setActionsVersion((n) => n + 1)
          }}
        />
      )}

      {e.status !== 'draft' && <BoardHead election={e} />}

      <AuditLog election={e} />

      {demoTools && editable && <DemoToolsPanel election={e} busy={!!busy} act={act} />}
    </>
  )
}
