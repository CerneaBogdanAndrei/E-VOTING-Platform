import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { server } from '../../api'
import { themeLabel, useTheme } from '../../lib/theme'
import { Icon } from '../ui'
import { ErrorBoundary } from './ErrorBoundary'

/** Marca: urna cu buletinul bifat, același desen ca iconița aplicației de telefon. */
function BrandMark({ size = 26 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="7.2" fill="currentColor" />
      <g transform="translate(16 16) scale(1.15) translate(-16 -16)">
        <rect x="6.4" y="17.2" width="19.2" height="8.4" rx="1.7" fill="#fff" />
        <rect x="10.5" y="6" width="11" height="13.8" rx="1.5" fill="currentColor" />
        <rect x="8.9" y="18.5" width="14.2" height="1.4" rx=".7" fill="#142a80" />
        <rect x="11.2" y="6.4" width="9.6" height="12.8" rx="1" fill="#fff" />
        <rect x="11.2" y="19.2" width="9.6" height=".7" fill="#142a80" />
        <path d="M13.5 12.9l1.9 1.9 3.4-4.1" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  )
}

function ThemeToggle() {
  const { pref, next } = useTheme()
  const icon = pref === 'dark' ? 'moon' : pref === 'light' ? 'sun' : 'auto'
  const label = `Tema: ${themeLabel[pref]}. Schimbă tema`
  return (
    <button type="button" className="theme-toggle" onClick={next} aria-label={label} title={label}>
      <Icon name={icon} size={18} />
    </button>
  )
}

export function Layout() {
  // pagina unui scrutin (și procesul-verbal) ține de „Scrutine”: meniul arată în ce parte a site-ului ești
  const { pathname } = useLocation()
  const inElection = pathname.startsWith('/scrutin/')
  return (
    <div className="app">
      <a href="#continut" className="skip">
        Sari la conținut
      </a>
      <header className="topbar">
        <div className="topbar-inner">
          <NavLink to="/" className="brand">
            <span className="brand-mark">
              <BrandMark />
            </span>
            Vot verificabil
          </NavLink>
          <nav className="nav" aria-label="Meniul principal">
            <NavLink to="/" end className={({ isActive }) => (isActive || inElection ? 'active' : undefined)}>
              Scrutine
            </NavLink>
            <NavLink to="/comisie">Comisie</NavLink>
            <NavLink to="/despre">Cum funcționează</NavLink>
          </nav>
          <div className="topbar-end">
            {server.kind === 'local' && (
              <Link to="/despre#demonstratie" className="mode" title="Serverul rulează în acest browser, cu aceleași reguli și aceeași criptografie">
                Mod demonstrativ
              </Link>
            )}
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className="page" id="continut" tabIndex={-1}>
        {/* pe fiecare pagină (panoul comisiei, scrutinul, verificarea): o eroare rămâne în pagina ei, iar navigarea merge */}
        <ErrorBoundary resetKey={pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
      <footer className="footer">
        <div className="footer-inner">
          <Link to="/confidentialitate">Confidențialitate</Link>
          <Link to="/despre#licente">Licențe</Link>
          <span>Vot verificabil end-to-end</span>
        </div>
      </footer>
    </div>
  )
}
