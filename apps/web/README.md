# @evoting/web

Panoul comisiei (intrarea pe sesiuni, creare, modificare și ștergere de scrutine, membri cu roluri, token-uri trustees, import eligibili, deschidere/închidere cu confirmarea dublă, „Export rezultate” în CSV și JSON, jurnal de audit) și pagina publică (registrul public, rezultat, verificare publică în browser, audit Benaloh, procesul-verbal de tipărit). React 19 + Vite + React Router; teste cu Vitest, jsdom și Testing Library.

Aspectul e cel al aplicației de telefon: fontul Atkinson Hyperlegible, paleta „cerneală pe hârtie”, tema luminoasă și cea întunecată (după Material Design: #121212, albastrul desaturat; butonul din bara de sus), amprenta de culoare a hash-urilor (`Fingerprint`, aceeași ca în aplicație), varianta de telefon (de la 720 px în jos) și ștampila „VERIFICAT” când verificarea publică trece. Accesibilitate: „Sari la conținut”, focus vizibil, tab-uri WAI-ARIA cu săgețile, contrast WCAG AA în ambele teme.

```bash
npm run dev -w @evoting/web                                  # serverul integrat, http://localhost:5173
VITE_API_URL=http://localhost:3000 npm run dev -w @evoting/web   # backend real (sau pune VITE_API_URL în .env.local)
npm run build -w @evoting/web && npm run lint -w @evoting/web
npm test -w @evoting/web                                     # 33 de teste, pe serverul integrat (după npm run build:packages)
```

## Structura

| Folder / fișier | Ce conține |
| --- | --- |
| `src/main.tsx`, `src/App.tsx` | Pornirea și lista rutelor; paginile comisiei sunt copiii unei singure rute `comisie`, învelite într-un singur `AdminGate`. |
| `src/api/` | Serverul (`VITE_API_URL` sau cel integrat, în browser, cu datele în `localStorage`), `demoTools`, `resetDemo`, token-ul comisiei în `sessionStorage`, identitatea autentificată (`useAdmin`, `canEdit`). |
| `src/components/layout/` | `Layout` („Sari la conținut”, bara de sus cu meniul, „Mod demonstrativ” pe serverul integrat și butonul temei), `AdminGate` (intrarea în panoul comisiei: token-ul verificat o dată, uitat doar la 401, „Încearcă din nou” la o eroare de rețea; același formular pe serverul integrat, cu token-ul `demonstratie` completat). |
| `src/components/ui/` | Componente mici: `StatusBadge`, `Hash` (copiază și fără HTTPS), `Stat`, `Countdown` („se închide peste…”), `ContestList`, `Feedback` (`Loading`, `ErrorBox`, `Message`), `Icon` (iconițele desenate), `BackLink`, `Turnout` (participarea cu cvorumul), `Stamp` (ștampila „VERIFICAT”), `Tabs` și `TabPanel` (WAI-ARIA), `Fingerprint` (amprenta de culoare a unui hash), `CopyButton` („Copiază” lângă token-uri și comenzi). |
| `src/pages/Home.tsx`, `About.tsx` | Pagina de start (ideea, ultimele buletine de pe registru, scrutinele pe etape) și „Cum funcționează”, cu licențele la final (`src/lib/licente.generated.ts`, generat de `scripts/third-party-licenses.mjs`). |
| `src/pages/commission/` | `CommissionList`, `CommissionNew`, `CommissionEdit`, `ElectionForm` (formularul comun), `CommissionMembers`, `CommissionElection` și bucățile ei în `parts/` (`Steps`, `TrusteeTokens`, `EligibleImport`, `ElectronicVoters`, `BoardHead`, `AuditLog`, `DemoToolsPanel`). |
| `src/pages/election/` | `ElectionPublic` (tab-ul ales e în adresă, `?tab=`) și tab-urile ei în `tabs/` (`BoardTab`, `ResultTab`, `VerificationTab`, `BenalohTab`, `ParametersTab`), plus `ProcesVerbal` (`/scrutin/:id/proces-verbal`). |
| `src/lib/` | `format.ts` (re-exportă formatările comune din `@evoting/api`), `useAsync.ts`, `verify-workers.ts` și `verify.worker.ts` (verificarea publică în paralel, pe Web Workers), `trusteeTokens.ts` (token-urile trustees păstrate până la confirmare), `theme.ts` (tema), `useTabParam.ts` (tab-ul din adresă), `usePageTitle.ts` (titlul paginii). |
| `src/styles/` | CSS pe module, importate în ordine de `index.css` (`tokens`, `base`, `layout`, `cards`, `home`, `forms`, `feedback`, `tables`, `results`, `verification`, `utilities`, `responsive`, `print`). |
| `src/assets/fonts/` | Atkinson Hyperlegible Next și Mono (aceleași fișiere ca în aplicație, licența OFL). |
| `test/`, `vitest.config.ts`, `tsconfig.test.json` | Testele automate: `public.test.tsx` (9) și `commission.test.tsx` (13); `render.tsx` pornește site-ul întreg la o adresă dată, `setup.ts` curăță după fiecare test. |
| `Dockerfile`, `nginx.conf` | Build-ul cu Vite, servit de nginx, cu antetele de securitate (Content-Security-Policy strictă, `frame-ancestors 'none'`, HSTS și celelalte; aceleași ca în `infra/Caddyfile`). |
| `public/tema.js` | Tema, pusă înainte de prima afișare; e fișier separat fiindcă CSP-ul nu permite scripturi scrise în pagină. |

Vezi [docs/DOCUMENTATIE.md](../../docs/DOCUMENTATIE.md).
