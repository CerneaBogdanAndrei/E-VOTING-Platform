import { Link, Route, Routes } from 'react-router'
import { AdminGate } from './components/layout/AdminGate'
import { Layout } from './components/layout/Layout'
import { About } from './pages/About'
import { CommissionEdit } from './pages/commission/CommissionEdit'
import { CommissionElection } from './pages/commission/CommissionElection'
import { CommissionList } from './pages/commission/CommissionList'
import { CommissionMembers } from './pages/commission/CommissionMembers'
import { CommissionNew } from './pages/commission/CommissionNew'
import { ElectionPublic } from './pages/election/ElectionPublic'
import { ProcesVerbal } from './pages/election/ProcesVerbal'
import { Home } from './pages/Home'
import { Privacy } from './pages/Privacy'

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="scrutin/:id" element={<ElectionPublic />} />
        <Route path="scrutin/:id/proces-verbal" element={<ProcesVerbal />} />
        {/* un singur AdminGate pentru tot panoul: token-ul se verifică o dată, nu la fiecare pagină */}
        <Route path="comisie" element={<AdminGate />}>
          <Route index element={<CommissionList />} />
          <Route path="nou" element={<CommissionNew />} />
          <Route path="membri" element={<CommissionMembers />} />
          <Route path=":id" element={<CommissionElection />} />
          <Route path=":id/editare" element={<CommissionEdit />} />
        </Route>
        <Route path="despre" element={<About />} />
        <Route path="confidentialitate" element={<Privacy />} />
        <Route
          path="*"
          element={
            <div className="state">
              <span className="state-title">Pagina nu există</span>
              Adresa poate fi greșită sau scrutinul a fost șters. <Link to="/">Înapoi la scrutine</Link>
            </div>
          }
        />
      </Route>
    </Routes>
  )
}
