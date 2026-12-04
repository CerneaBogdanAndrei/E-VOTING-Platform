import { Link, NavLink, Outlet } from 'react-router'
import { server } from '../../api'

export function Layout() {
  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <NavLink to="/" className="brand">
            <span className="brand-mark" aria-hidden>
              {/* urna cu buletinul bifat: același desen ca iconița aplicației de telefon */}
              <svg viewBox="0 0 32 32" width="24" height="24">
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
            </span>
            Vot verificabil
          </NavLink>
          <nav className="nav">
            <NavLink to="/" end>
              Scrutine
            </NavLink>
            <NavLink to="/comisie">Comisie</NavLink>
            <NavLink to="/despre">Cum funcționează</NavLink>
          </nav>
          {server.kind === 'local' && (
            <Link to="/despre#demonstratie" className="mode" title="Serverul rulează în acest browser, cu aceleași reguli și aceeași criptografie">
              Mod demonstrativ
            </Link>
          )}
        </div>
      </header>
      <main className="page">
        <Outlet />
      </main>
    </div>
  )
}
