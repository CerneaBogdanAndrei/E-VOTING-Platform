import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Outlet } from 'react-router'
import { ApiError, DEMO_ADMIN_TOKEN, api, server, type AdminIdentity } from '../../api'
import { AdminContext, getAdminToken, setAdminToken } from '../../api/admin'
import { usePageTitle } from '../../lib/usePageTitle'
import { Icon, Loading } from '../ui'

/**
 * Rutele comisiei cer un token: ADMIN_TOKEN al serverului sau token-ul unui membru (afișat o singură dată, la
 * crearea lui). Intrarea arată și funcționează la fel pe serverul real și pe cel integrat (modul demonstrativ):
 * acolo, token-ul administratorului e DEMO_ADMIN_TOKEN, deja completat, iar membrii creați în panou intră cu
 * token-ul lor. Identitatea (nume, rol) ajunge în AdminContext.
 *
 * Gate-ul învelește toate paginile comisiei (ruta-părinte din App), deci token-ul se verifică o dată,
 * nu la fiecare pagină: /admin/check are limita strictă de cereri, iar navigarea prin panou nu trebuie
 * s-o consume. Token-ul se uită doar când serverul îl respinge (401); o eroare de rețea sau „prea multe
 * cereri” (429) nu deloghează pe nimeni: se poate încerca din nou cu același token.
 */
export function AdminGate({ children }: { children?: ReactNode }) {
  const [state, setState] = useState<'checking' | 'ok' | 'login' | 'error'>(() => (getAdminToken() ? 'checking' : 'login'))
  const [identity, setIdentity] = useState<AdminIdentity>()
  const [token, setToken] = useState(server.kind === 'local' ? DEMO_ADMIN_TOKEN : '')
  const [error, setError] = useState<string>()
  usePageTitle('Panoul comisiei', state !== 'ok')

  useEffect(() => {
    if (state !== 'checking') return
    let cancelled = false
    api.checkAdmin().then(
      (id) => {
        if (cancelled) return
        setIdentity(id)
        setState('ok')
      },
      (err: unknown) => {
        if (cancelled) return
        setError(err instanceof Error ? err.message : String(err))
        if (err instanceof ApiError && err.status === 401) {
          setAdminToken(null)
          setState('login')
        } else setState('error')
      },
    )
    return () => {
      cancelled = true
    }
  }, [state])

  const submit = (ev: FormEvent) => {
    ev.preventDefault()
    setError(undefined)
    setAdminToken(token.trim())
    setState('checking')
  }

  const retry = () => {
    setError(undefined)
    setState('checking')
  }

  if (state === 'ok' && identity) return <AdminContext.Provider value={identity}>{children ?? <Outlet />}</AdminContext.Provider>
  if (state === 'checking') return <Loading text="Se verifică accesul…" />
  if (state === 'error') {
    return (
      <div className="login">
        <h1>Panoul comisiei</h1>
        <div role="alert" className="alert alert-bad">
          Accesul nu a putut fi verificat: {error}
        </div>
        <div className="row gap-s mt-s">
          <button type="button" className="btn btn-primary" onClick={retry}>
            Încearcă din nou
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setAdminToken(null)
              setError(undefined)
              setState('login')
            }}
          >
            Intră cu alt token
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="login">
      <form className="card login-card" onSubmit={submit}>
        <span className="login-icon" aria-hidden="true">
          <Icon name="lock" size={24} strokeWidth={1.8} />
        </span>
        <h1>Panoul comisiei</h1>
        <p className="lead">Intră cu token-ul tău de acces: al administratorului (ADMIN_TOKEN) sau cel primit când ai fost adăugat în comisie.</p>
        <label className="field mt">
          <span>Token de acces</span>
          <input
            className="input mono"
            type="password"
            autoComplete="current-password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            required
            aria-describedby="login-help"
          />
        </label>
        {error && (
          <div role="alert" className="alert alert-bad">
            {error}
          </div>
        )}
        <button className="btn btn-primary btn-lg login-submit" disabled={!token.trim()}>
          Intră
        </button>
        <p className="hint mt-s" id="login-help">
          {server.kind === 'local'
            ? `Mod demonstrativ: token-ul administratorului („${DEMO_ADMIN_TOKEN}”) e deja completat. Membrii adăugați din panou intră cu token-ul lor, iar un observator vede totul, fără să poată schimba ceva.`
            : 'Token-ul rămâne doar în acest tab. Încercările greșite repetate sunt blocate temporar de server.'}
        </p>
      </form>
    </div>
  )
}
