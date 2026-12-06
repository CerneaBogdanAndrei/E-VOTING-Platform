// Membrii comisiei: fiecare primește un token propriu (afișat o singură dată) și un rol.

import { useState, type FormEvent } from 'react'
import { api, type AdminRole, type CreatedMember } from '../../api'
import { canEdit, useAdmin } from '../../api/admin'
import { BackLink, CopyButton, ErrorBox, Loading, Message, type MessageKind } from '../../components/ui'
import { usePageTitle } from '../../lib/usePageTitle'
import { formatDateTime, roleLabel } from '../../lib/format'
import { useAsync } from '../../lib/useAsync'

export function CommissionMembers() {
  const admin = useAdmin()
  usePageTitle('Membrii comisiei')
  const members = useAsync(() => api.listMembers(), [])
  const [name, setName] = useState('')
  const [role, setRole] = useState<AdminRole>('comisie')
  const [created, setCreated] = useState<CreatedMember>()
  const [message, setMessage] = useState<{ kind: MessageKind; text: string }>()
  const [busy, setBusy] = useState(false)
  // revocarea e definitivă (token-ul nu mai poate fi reactivat), deci cere a doua apăsare, ca ștergerea unui scrutin
  const [confirmRevoke, setConfirmRevoke] = useState<string>()

  const submit = async (ev: FormEvent) => {
    ev.preventDefault()
    setBusy(true)
    setMessage(undefined)
    try {
      setCreated(await api.createMember({ name: name.trim(), role }))
      setName('')
      members.reload()
    } catch (err) {
      setMessage({ kind: 'bad', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setBusy(false)
    }
  }

  const revoke = async (id: string, memberName: string) => {
    setMessage(undefined)
    setBusy(true)
    try {
      await api.revokeMember(id)
      setMessage({ kind: 'ok', text: `Token-ul lui ${memberName} a fost revocat: nu mai poate intra în panou.` })
      members.reload()
    } catch (err) {
      setMessage({ kind: 'bad', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setBusy(false)
      setConfirmRevoke(undefined)
    }
  }

  return (
    <>
      <BackLink to="/comisie">Panoul comisiei</BackLink>
      <div className="page-head">
        <div>
          <h1>Membrii comisiei</h1>
          <p className="lead">
            Fiecare membru intră cu token-ul lui, iar jurnalul de audit reține cine a făcut ce. Observatorii văd tot, dar nu pot schimba nimic.
          </p>
        </div>
      </div>

      {canEdit(admin) && (
        <form className="card" onSubmit={submit}>
          <h3>Membru nou</h3>
          <div className="grid-2">
            <label className="field">
              <span>Nume</span>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="ex. Maria Pop" required />
            </label>
            <label className="field">
              <span>Rol</span>
              <select className="input" value={role} onChange={(e) => setRole(e.target.value as AdminRole)}>
                <option value="comisie">comisie (poate face orice)</option>
                <option value="observator">observator (doar citire)</option>
              </select>
            </label>
          </div>
          <button className="btn btn-primary" disabled={busy || !name.trim()}>
            {busy ? 'Se creează…' : 'Creează membrul'}
          </button>
          {created && (
            <div className="card card-warn mt-s">
              <h3>Token-ul lui {created.name}: afișat o singură dată</h3>
              <p className="hint">Trimite-l pe un canal separat. Serverul păstrează doar hash-ul lui.</p>
              <div className="copy-field">
                <code className="code-block">{created.token}</code>
                <CopyButton text={created.token} />
              </div>
            </div>
          )}
        </form>
      )}

      {message && <Message kind={message.kind}>{message.text}</Message>}
      {members.loading && !members.data && <Loading />}
      {members.error && <ErrorBox error={members.error} onRetry={members.reload} />}
      {members.data && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Nume</th>
                <th>Rol</th>
                <th className="hide-sm">Creat</th>
                <th>Stare</th>
                {canEdit(admin) && <th />}
              </tr>
            </thead>
            <tbody>
              {members.data.length === 0 && (
                <tr>
                  <td colSpan={5} className="muted">
                    Niciun membru încă; doar token-ul rădăcină (ADMIN_TOKEN).
                  </td>
                </tr>
              )}
              {members.data.map((m) => (
                <tr key={m.id}>
                  <td>{m.name}</td>
                  <td>{roleLabel[m.role]}</td>
                  <td className="muted nowrap hide-sm">{formatDateTime(m.createdAt)}</td>
                  <td>{m.revokedAt ? <span className="badge badge-warn">revocat</span> : <span className="badge badge-ok">activ</span>}</td>
                  {canEdit(admin) && (
                    <td className="num">
                      {!m.revokedAt && confirmRevoke !== m.id && (
                        <button type="button" className="btn btn-small" disabled={busy} onClick={() => setConfirmRevoke(m.id)}>
                          Revocă
                        </button>
                      )}
                      {!m.revokedAt && confirmRevoke === m.id && (
                        <span className="row gap-s row-end">
                          <button type="button" className="btn btn-small btn-danger" disabled={busy} onClick={() => revoke(m.id, m.name)}>
                            Da, revocă definitiv
                          </button>
                          <button type="button" className="btn btn-small" onClick={() => setConfirmRevoke(undefined)}>
                            Nu
                          </button>
                        </span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
