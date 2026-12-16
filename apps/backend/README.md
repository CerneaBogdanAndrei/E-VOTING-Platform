# @evoting/backend

Serverul: NestJS 12 + PostgreSQL (16 local, 17 pe Supabase), SQL scris de mână prin `pg` (fără ORM, ca fiecare interogare să fie vizibilă). Un folder per modul.

## Comenzi

```bash
cp .env.example .env            # completează CNP_HMAC_KEY (openssl rand -hex 32) și ADMIN_TOKEN (openssl rand -hex 24)
npm run build -w @evoting/backend
npm run dev -w @evoting/backend         # aplică migrările și pornește pe :3000
npm run migrate -w @evoting/backend     # doar migrările
npm run backup -w @evoting/backend      # copia bazei cu pg_dump din Docker, în backups/ (fără PostgreSQL instalat)
npm run registrar-key -w @evoting/backend   # cheile autorității de înregistrare (REGISTRAR_SECRET_KEY / REGISTRAR_PUBLIC_KEY)
npm run csca -w @evoting/backend -- --ml LISTA.ml --root RADACINA.cer --country RO --out csca   # vezi csca/README.md
npm run sql -w @evoting/backend         # regenerează sql/schema.sql (toată schema, de lipit în SQL Editor-ul Supabase)
npm run test-pki -w @evoting/backend -- pki   # PKI de test pentru cipuri NFC simulate (CSCA_DIR=pki/csca)
TEST_DATABASE_URL=postgres://evoting:evoting@localhost:5433/evoting_test npm test -w @evoting/backend
```

Rolul procesului: `EVOTING_ROLE=all` (implicit), `registrar` (doar înregistrarea, cu `REGISTRAR_SECRET_KEY`) sau `ballot-box` (urna, cu `REGISTRAR_PUBLIC_KEY`). `BALLOT_WORKERS=auto` validează voturile pe toate nucleele. Variabilele de mediu sunt explicate în `.env.example` și în [docs/GHID-COMPLET.md, 10.4](../../docs/GHID-COMPLET.md#104-cu-serverul-real-pe-calculatorul-tău).

## Structura

| Folder | Ce conține |
| --- | --- |
| `migrations/` | `001_init.sql` (primele nouă tabele, trigger-ul append-only pe `ballots`), `002_rls.sql` (Row Level Security), `003_settings_members_challenges.sql` (votul alb, membrii comisiei, provocările), `004_require_nfc.sql` („doar NFC”), `005_append_only.sql` (board, decriptări și rezultat append-only), `006_quorum_cancel.sql` (cvorumul, anularea), `007_contests.sql` (scrutinele de pe buletin), `008_revote.sql` (revotul, `ballots.round`), `009_threshold.sql` (t-din-n), `010_registrar.sql` (autoritatea de înregistrare), `011_rate_limits.sql` (contoarele limitării stricte de rată, comune instanțelor). |
| `certs/`, `csca/` | CA-ul public al Supabase (conexiunea verifică singură baza) și certificatele CSCA ale României (vezi `csca/README.md`). |
| `sql/` | `schema.sql`: toate migrările într-un singur script, de lipit în SQL Editor-ul Supabase (generat cu `npm run sql`; un test verifică să fie la zi). |
| `src/config.ts`, `main.ts`, `app.ts`, `app.module.ts`, `registrar-key-cli.ts` | Configurarea din mediu, pornirea, construirea aplicației Nest (cu `helmet`, CORS, `trust proxy`), lista modulelor. |
| `src/db/` | Pool-ul și tranzacțiile, rezistente la conexiuni căzute (`database.service.ts`), opțiunile conexiunii: SSL cu certificatul verificat (Supabase singur, cu `certs/`; altfel `DATABASE_CA`), `DATABASE_PASSWORD`, `DATABASE_POOL_MAX` (`pg-options.ts`), migrările (`migrate.ts`, `migrate-cli.ts`), scriptul SQL al schemei (`schema-sql.ts`), copia de siguranță (`backup.ts`, `backup-cli.ts`). |
| `src/common/` | `security.ts` (token-uri, comparație în timp constant, sesiuni HMAC), `throttle.ts` (limitarea de rată: generală în memorie, strictă pentru rutele `@Sensitive()` cu contoarele în tabela `rate_limits`), `validate.ts`. |
| `src/admin/` | Autentificarea comisiei: `admin.guard.ts` (`AdminGuard` pentru orice membru, `CommissionGuard` pentru rolul `comisie`, `@Admin()`), `admin.controller.ts` (`/admin/check`, `/admin/members`), `members.service.ts`. |
| `src/audit/` | Jurnalul de audit. |
| `src/elections/` | `elections.controller.ts` (toate rutele `/elections`), `elections.repository.ts` (citirile publice, pachetul de audit și în flux NDJSON, `lock`, `castState`, `params` cu împărțirea pe scrutine), `elections.service.ts` (creare cu scrutine multiple, cvorum, revot, prag și cheia autorității; modificare, ștergere, import, deschidere, închidere, anulare), `auto-close.service.ts`, `election.rows.ts`. |
| `src/trustees/` | Token-urile trustees, cheile Yᵢ cu dovada Schnorr și, la t-din-n, părțile (`submitDealing`) și confirmarea sau contestația (`confirmShares`). |
| `src/registration/` | Înregistrarea prin OCR sau NFC și re-înregistrarea înainte de vot; semnează credentialul cu cheia autorității de înregistrare. |
| `src/auth/` | Provocarea semnată (în tabela `auth_challenges`) și sesiunea alegătorului (`auth.service.ts`), rutele `/auth/*` (`auth.controller.ts`). |
| `src/ballots/` | Primirea buletinului pe board (`cast`): semnătura și dovezile pe un fir liber (`BALLOT_WORKERS`), credentialul semnat de autoritate, revotul (cel mult 10 voturi), ora primirii după blocarea board-ului. |
| `src/tally/` | Decriptările parțiale (față de Yᵢ sau, la t-din-n, Y′ⱼ) și publicarea rezultatului (cu Lagrange la t-din-n). |
| `src/nfc/` | `passive-auth.ts` (verificarea SOD-ului, și a DG14/DG15), `chip-auth.ts` (Active Authentication: semnătura cipului, ECDSA sau RSA ISO 9796-2), `passive-auth.service.ts` (certificatele CSCA din `csca/` și `CSCA_DIR`), `master-list.ts` (CSCA Master List, ICAO 9303-12), `test-pki.ts` (PKI și cipuri de test, și cu chei anti-clonare). |
| `src/system/` | `/health`, care verifică și baza (503 dacă nu răspunde în 5 s). |
| `test/` | 81 de teste. Pe PostgreSQL (57): `election-flow.e2e.test.ts` (17), `timestamps.e2e.test.ts` (5: marca de timp, jurnalul append-only, buletinele auditate), `privacy.e2e.test.ts` (3: pseudonimul per scrutin, ștergerea datelor de identitate), `interval.e2e.test.ts` (5), `commission.e2e.test.ts` (8, și cvorumul, anularea, cine a votat electronic, cipul original), `database.e2e.test.ts` (6), `rate-limit.e2e.test.ts` (5, și contoarele comune instanțelor), `cli.e2e.test.ts` (2, și t-din-n), `advanced.e2e.test.ts` (6: scrutine multiple, revot și buletinul retrimis, t-din-n cu contestație, autoritatea de înregistrare, roluri separate, fire și flux). Fără bază (24): `pg-options.test.ts` (7), `chip-auth.test.ts` (4), `config.test.ts` (5), `schema-sql.test.ts` (2), `health.test.ts` (2), `backup.test.ts` (2), `master-list.test.ts` (2). `helpers.ts` golește baza de test: niciodată pe Supabase! |

Rutele, tabelele și regulile de stare: [docs/DOCUMENTATIE.md §7](../../docs/DOCUMENTATIE.md#7-backend-ul-tabele-rute-reguli) și [docs/GHID-COMPLET.md, Părțile 6–7](../../docs/GHID-COMPLET.md#partea-6-baza-de-date-cele-cincisprezece-tabele).
