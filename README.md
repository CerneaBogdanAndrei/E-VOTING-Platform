# Vot electronic verificabil

Sistem de vot online în care fiecare alegător își poate verifica votul, iar oricine poate verifica rezultatul, fără ca vreun vot individual să fie decriptat. Este proiectul de licență pentru UDJG (ACIEE); scenariul principal sunt alegerile studențești.

- **Criptografie:** ElGamal exponențial pe ristretto255, dovezi zero-knowledge Chaum-Pedersen (0/1 și suma = 1, și pe mai multe scrutine pe același buletin), numărare homomorfă, decriptare de către trustees n-din-n sau **t-din-n** (generare distribuită a cheii, Pedersen/Feldman), bulletin board cu lanț de hash-uri, revot opțional („ultimul vot contează”).
- **Identitate:** înregistrare cu buletinul, prin OCR pe zona MRZ sau prin NFC pe CEI, cu Passive Authentication până la certificatele CSCA ale României (incluse). O **autoritate de înregistrare separată de urnă** semnează fiecare credential. Serverul păstrează doar `HMAC(k, CNP)`.
- **Verificare:** cod de urmărire pentru fiecare alegător, provocarea Benaloh și un verificator public (în browser și CLI) care reface toate dovezile. Protocolul e descris complet în [docs/SPECIFICATIE.md](docs/SPECIFICATIE.md), cu vectori de test, iar un **al doilea verificator, în Python**, scris doar după specificație, dă aceleași rezultate.

## Documentația

Toată documentația e în [docs/](docs/):

| Document | Pentru ce |
| --- | --- |
| [docs/GHID-COMPLET.md](docs/GHID-COMPLET.md) | **Începe de aici.** Tot proiectul explicat de la zero, într-un singur fișier: ideile, tehnologiile și de ce, fiecare fișier, drumul unui vot prin cod, baza de date, rutele, securitatea, cum pornești totul, testele, întrebări pentru susținere. |
| [docs/DIAGRAME.md](docs/DIAGRAME.md) | Diagramele (Mermaid): arhitectura, stările scrutinului, votul, cheia t-din-n, numărarea, schema bazei. |
| [docs/DOCUMENTATIE.md](docs/DOCUMENTATIE.md) | Documentația completă, pas cu pas: teorie, pornire, securitate, evaluare. |
| [docs/ANALIZA.md](docs/ANALIZA.md) | Ce e bun, ce lipsește, ce s-a rezolvat și planul de dezvoltare. |
| [docs/SPECIFICATIE.md](docs/SPECIFICATIE.md) | Specificația protocolului, de sine stătătoare: din ea se poate scrie un verificator fără să citești codul. Vectorii de test: [docs/test-vectors.json](docs/test-vectors.json). |
| [docs/AUDIT-CRIPTOGRAFIC.md](docs/AUDIT-CRIPTOGRAFIC.md) | Auditul codului criptografic: ce s-a verificat, ce s-a găsit, ce s-a reparat, plus verificarea independentă. |
| [docs/evaluare/](docs/evaluare/) | Măsurătorile brute (JSON): simulările cu 100–10.000 de alegători, verificarea în paralel, Supabase, telefonul. |
| [CHANGELOG.md](CHANGELOG.md) | Ce s-a schimbat în fiecare versiune. |
| [LICENSE](LICENSE), [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) | Licența proiectului (MIT) și licențele componentelor terțe (JMRTD și SCUBA sub LGPL-2.1, fonturile sub OFL-1.1, pachetele npm). |

Fiecare pachet și aplicație are un `README.md` cu harta fișierelor lui.

## Structura

```
packages/crypto/    criptografia, folosită de toate componentele
packages/api/       contractul HTTP (contract/), clientul (client/), serverul integrat (mock/),
                    CNP, MRZ și DG1 (identity/), pașii alegătorului (voter.ts)
apps/backend/       NestJS + PostgreSQL (urna și autoritatea de înregistrare, EVOTING_ROLE), un folder per modul:
                    admin, elections, trustees, registration, auth, ballots, tally, nfc, audit, system
apps/web/           panoul comisiei (scrutine, membri) și pagina publică (React): pages/commission, pages/election, components, styles
apps/mobile/        aplicația alegătorului (Expo / React Native): app/ (ecranele), components/, lib/, module Kotlin NFC și OCR
tools/trustee/      CLI-ul trustee-ului: keygen, share, confirm (t-din-n), decrypt, status
tools/verifier/     verificatorul public: verify, audit-ballot
tools/verifier-python/  verificatorul independent, în Python, scris doar după docs/SPECIFICATIE.md
tools/simulator/    alegeri simulate cu alegători sintetici și metrici
demos/attacks/      cele cinci demonstrații de atac
demos/macheta/      macheta inițială (MODP-2048), păstrată pentru istoric
docs/               documentația și măsurătorile (evaluare/)
infra/              Caddyfile: HTTPS și antetele de securitate pentru Docker Compose
scripts/            versiunea (version.mjs), CHANGELOG-ul, licențele terților, cheia de semnare Android,
                    npm audit pe proiect și pe aplicația mobilă, vectorii de test (toate verificate în CI)
```

## Pornire rapidă

```bash
npm install && npm run build
npm run lint && npm run format:check
npm test                                   # 84 + 71 de teste unitare, 98 pentru server (67 end-to-end pe PostgreSQL), 33 pentru site

npm run dev -w @evoting/web                # site-ul, cu serverul integrat: http://localhost:5173
cd apps/mobile && npm ci && npm test             # aplicația mobilă: 33 de teste (pe telefon, APK-ul de mai jos)

pip install -r tools/verifier-python/requirements.txt   # verificatorul independent (Python 3.10+)
python -m unittest discover -s tools/verifier-python/tests   # 39 de teste pe docs/test-vectors.json

cp .env.example .env && docker compose up --build # tot sistemul, ca în producție: https://localhost (API la /api)
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build   # demo: și web :8080, API :3000, cipuri de test
```

**Aplicația pe telefon (Android cu NFC):** ultima versiune stabilă, semnată cu cheia proiectului, de pe telefon: [`releases/latest/download/vot-verificabil.apk`](https://github.com/CerneaBogdanAndrei/E-VOTING-Platform/releases/latest/download/vot-verificabil.apk). Un APK de test din orice commit se publică la cerere (Actions → Android APK → Run workflow → „publicare: test”) la [`releases/download/apk/vot-verificabil.apk`](https://github.com/CerneaBogdanAndrei/E-VOTING-Platform/releases/download/apk/vot-verificabil.apk).

**O versiune nouă:** `node scripts/version.mjs set X.Y.Z`, intrarea în `CHANGELOG.md`, commit, apoi `git tag vX.Y.Z && git push origin vX.Y.Z`: workflow-ul „Lansare” publică Release-ul cu APK-ul semnat. Cheia de semnare se generează o singură dată, cu `node scripts/generate-release-keystore.mjs`, și se pune în GitHub Secrets (scriptul afișează pașii).

La `https://localhost`, browserul cere o confirmare: certificatul e unul local, emis de Caddy pentru demo. Pașii pe larg, inclusiv pe Windows, sunt în [docs/GHID-COMPLET.md, Partea 10](docs/GHID-COMPLET.md#partea-10-cum-pornești-și-folosești-totul-pas-cu-pas).

Testele end-to-end au nevoie de un PostgreSQL de test. Cu Docker:

```bash
docker run -d --name evoting-test -p 5433:5432 -e POSTGRES_USER=evoting -e POSTGRES_PASSWORD=evoting -e POSTGRES_DB=evoting_test postgres:16-alpine
TEST_DATABASE_URL=postgres://evoting:evoting@localhost:5433/evoting_test npm test
```

Fără `TEST_DATABASE_URL`, testele serverului sunt sărite, nu picate. Pașii detaliați, cu backend-ul real, trustees și verificarea, sunt în [docs/DOCUMENTATIE.md](docs/DOCUMENTATIE.md#3-pornire).

## Baza de date în Supabase

1. Creezi proiectul pe [supabase.com](https://supabase.com). Parola bazei de date o păstrezi doar la tine, nu o trimiți nimănui.
2. **Tabelele:** în panoul Supabase, **SQL Editor** → **New query** → lipești tot fișierul
   [`apps/backend/sql/schema.sql`](apps/backend/sql/schema.sql) → **Run**. E toată schema (cele 18 tabele, constrângerile,
   trigger-ele append-only, Row Level Security), generată din migrări cu `npm run sql -w @evoting/backend`. Pasul e
   opțional: la prima pornire, serverul creează singur aceleași tabele (sau `npm run migrate -w @evoting/backend`).
3. Butonul **Connect** → **Direct** → **Session pooler** → copiezi adresa (portul 5432).
4. În `apps/backend/.env` (nu se urcă pe GitHub) pui:
   ```
   DATABASE_URL=postgresql://postgres.<ref>@aws-1-eu-west-1.pooler.supabase.com:5432/postgres
   DATABASE_PASSWORD=<parola bazei>
   DATABASE_SSL=on
   DATABASE_POOL_MAX=10
   CNP_HMAC_KEY=<openssl rand -hex 32>
   ADMIN_TOKEN=<openssl rand -hex 24>
   SESSION_SECRET=<openssl rand -hex 32>
   ```
   Parola stă separat de adresă, deci caracterele speciale din ea nu trebuie codificate. **`CNP_HMAC_KEY` se păstrează**
   cât timp există baza, altfel lista de eligibili nu mai poate fi folosită.
5. `npm run build -w @evoting/backend && npm run dev -w @evoting/backend`; `http://localhost:3000/health` răspunde
   `{"ok":true,"database":true,…}`. Pașii, măsurătorile și de ce Supabase și nu Firebase:
   [docs/GHID-COMPLET.md, 9.25 și 10.6](docs/GHID-COMPLET.md#106-baza-de-date-în-supabase).

Nu rula testele pe Supabase: ele golesc baza.

SSL-ul se activează automat pentru orice server care nu e local (`DATABASE_SSL=off` îl oprește). În Docker Compose,
unde baza locală din container nu are SSL, pune `DATABASE_SSL=on` în `.env` când folosești Supabase. Migrarea
`002_rls.sql` pornește Row Level Security pe toate tabelele, ca datele să nu fie accesibile prin API-ul REST
public al Supabase; backend-ul se conectează ca proprietar și nu e afectat.
