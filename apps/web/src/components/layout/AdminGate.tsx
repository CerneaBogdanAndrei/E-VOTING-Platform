import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Outlet } from 'react-router'
import { ApiError, api, apiMode, type AdminIdentity } from '../../api'
import { AdminContext, getAdminToken, setAdminToken } from '../../api/admin'

/**
 * Rutele comisiei cer un token: ADMIN_TOKEN al serverului sau token-ul unui membru.
 * Cu backend-ul simulat nu e nevoie de el. Identitatea (nume, rol) ajunge în AdminContext.
 *
 * Gate-ul învelește toate paginile comisiei (ruta-părinte din App), deci token-ul se verifică o dată,
 * nu la fiecare pagină: /admin/check are limita strictă de cereri, iar navigarea prin panou nu trebuie
 * s-o consume. Token-ul se uită doar când serverul îl respinge (401); o eroare de rețea sau „prea multe
 * cereri” (429) nu deloghează pe nimeni: se poate încerca din nou cu același token.
 */
export function AdminGate({ children }: { children?: ReactNode }) {
  const [state, setState] = useState<'checking' | 'ok' | 'login' | 'error'>(() => (apiMode.kind === 'mock' || getAdminToken() ? 'checking' : 'login'))
  const [identity, setIdentity] = useState<AdminIdentity>()
  const [token, setToken] = useState('')
  const [error, setError] = useState<string>()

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
  if (state === 'checking') return <div className="state">Se verifică accesul…</div>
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
          {apiMode.kind === 'http' && (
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
          )}
        </div>
      </div>
    )
  }
  return (
    <div className="login">
      <h1>Panoul comisiei</h1>
      <p className="lead">Introdu token-ul comisiei (ADMIN_TOKEN al serverului sau token-ul tău de membru).</p>
      <form className="card" onSubmit={submit}>
        <label className="field">
          <span>Token</span>
          <input className="input mono" type="password" autoComplete="current-password" value={token} onChange={(e) => setToken(e.target.value)} required />
        </label>
        {error && (
          <div role="alert" className="alert alert-bad mt-s">
            {error}
          </div>
        )}
        <button className="btn btn-primary mt-s" disabled={!token.trim()}>
          Intră
        </button>
        <p className="hint mt-s">Token-ul rămâne doar în acest tab. Încercările greșite repetate sunt blocate temporar de server.</p>
      </form>
    </div>
  )
}
