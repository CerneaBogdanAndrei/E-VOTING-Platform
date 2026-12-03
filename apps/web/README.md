# @evoting/web

Panoul comisiei (creare, modificare și ștergere de scrutine, membri cu roluri, token-uri trustees, import eligibili, deschidere/închidere, jurnal de audit) și pagina publică (bulletin board, rezultat, verificare publică în browser, audit Benaloh, procesul-verbal de tipărit). React 19 + Vite + React Router; teste cu Vitest, jsdom și Testing Library.

```bash
npm run dev -w @evoting/web                                  # serverul integrat, http://localhost:5173
VITE_API_URL=http://localhost:3000 npm run dev -w @evoting/web   # backend real (sau pune VITE_API_URL în .env.local)
npm run build -w @evoting/web && npm run lint -w @evoting/web
npm test -w @evoting/web                                     # 17 teste, pe serverul integrat (după npm run build:packages)
```

## Structura

| Folder / fișier | Ce conține |
| --- | --- |
| `src/main.tsx`, `src/App.tsx` | Pornirea și lista rutelor; paginile comisiei sunt copiii unei singure rute `comisie`, învelite într-un singur `AdminGate`. |
| `src/api/` | Serverul (`VITE_API_URL` sau cel integrat, în browser, cu datele în `localStorage`), `demoTools`, `resetDemo`, token-ul comisiei în `sessionStorage`, identitatea autentificată (`useAdmin`, `canEdit`). |
| `src/components/layout/` | `Layout` (bara de sus, cu „Mod demonstrativ” pe serverul integrat), `AdminGate` (intrarea în panoul comisiei: token-ul verificat o dată, uitat doar la 401, „Încearcă din nou” la o eroare de rețea; pe serverul integrat, „Intră în demonstrație”). |
| `src/components/ui/` | Componente mici: `StatusBadge`, `Hash`, `Stat`, `Countdown` („se închide peste…”), `Feedback` (`Loading`, `ErrorBox`, `Message`). |
| `src/pages/Home.tsx`, `About.tsx` | Lista scrutinelor și „Cum funcționează”. |
| `src/pages/commission/` | `CommissionList`, `CommissionNew`, `CommissionEdit`, `ElectionForm` (formularul comun), `CommissionMembers`, `CommissionElection` și bucățile ei în `parts/` (`Steps`, `TrusteeTokens`, `EligibleImport`, `BoardHead`, `AuditLog`, `DemoToolsPanel`). |
| `src/pages/election/` | `ElectionPublic` și tab-urile ei în `tabs/` (`BoardTab`, `ResultTab`, `VerificationTab`, `BenalohTab`, `ParametersTab`), plus `ProcesVerbal` (`/scrutin/:id/proces-verbal`). |
| `src/lib/` | `format.ts` (re-exportă formatările comune din `@evoting/api`), `useAsync.ts`, `verify-workers.ts` și `verify.worker.ts` (verificarea publică în paralel, pe Web Workers), `trusteeTokens.ts` (token-urile trustees păstrate până la confirmare). |
| `src/styles/` | CSS pe module, importate în ordine de `index.css` (`tokens`, `base`, `layout`, `cards`, `forms`, `feedback`, `tables`, `results`, `verification`, `responsive`, `print`). |
| `test/`, `vitest.config.ts`, `tsconfig.test.json` | Testele automate: `public.test.tsx` (7) și `commission.test.tsx` (10); `render.tsx` pornește site-ul întreg la o adresă dată, `setup.ts` curăță după fiecare test. |
| `Dockerfile`, `nginx.conf` | Build-ul cu Vite, servit de nginx. |

Vezi [docs/DOCUMENTATIE.md](../../docs/DOCUMENTATIE.md).
