# Sistem de vot electronic verificabil: documentație pas cu pas

Documentul explică ce face sistemul, cum îl pornești și cum se desfășoară un scrutin de la configurare la verificarea publică. Explică apoi ce se întâmplă în interior la fiecare pas, cu formulele și fișierele din cod. Ultimele secțiuni arată cum s-a testat totul și ce limitări rămân.

> Scenariul principal: alegerile studențești de la UDJG (reprezentanți în Consiliul facultății și în Senat). Totul e scris în TypeScript, într-un monorepo. Criptografia există o singură dată, în `packages/crypto`, și e folosită de server, aplicația mobilă, site, CLI-ul de trustee și verificator. Protocolul e descris complet în [`SPECIFICATIE.md`](SPECIFICATIE.md), după care a fost scris, separat, un al doilea verificator, în Python (`tools/verifier-python`, §5.8.1).

## Cuprins

1. [Ideea pe scurt](#1-ideea-pe-scurt)
2. [Arhitectura și structura repository-ului](#2-arhitectura-și-structura-repository-ului)
3. [Pornire](#3-pornire)
4. [Un scrutin complet, pas cu pas](#4-un-scrutin-complet-pas-cu-pas)
5. [Ce se întâmplă în interior: criptografia](#5-ce-se-întâmplă-în-interior-criptografia)
6. [Identitatea: CNP, MRZ și NFC](#6-identitatea-cnp-mrz-și-nfc)
7. [Backend-ul: tabele, rute, reguli](#7-backend-ul-tabele-rute-reguli)
8. [Modelul de amenințare și cum e acoperit](#8-modelul-de-amenințare-și-cum-e-acoperit)
9. [Demonstrațiile de atac](#9-demonstrațiile-de-atac)
10. [Teste și evaluare](#10-teste-și-evaluare)
11. [Limitări și ce rămâne de făcut](#11-limitări-și-ce-rămâne-de-făcut)
12. [Comparație cu Helios și Belenios](#12-comparație-cu-helios-și-belenios)
13. [Glosar](#13-glosar)

---

## 1. Ideea pe scurt

Alegătorul își criptează votul pe telefon, iar totul se publică criptat pe un *bulletin board*. Voturile se adună fără să fie decriptate individual (proprietatea homomorfă), iar trustees decriptează doar totalul. Oricine poate verifica matematic, cu un program public, că:

- **votul e criptat cum a vrut alegătorul**: provocarea Benaloh;
- **e înregistrat cum a fost trimis**: codul de urmărire și lanțul de hash-uri;
- **e numărat cum a fost înregistrat**: agregatul recalculabil și dovezile de decriptare.

Aceasta e **verificabilitatea end-to-end**. Celelalte obiective din plan sunt:

| Obiectiv | Cum e atins |
| --- | --- |
| Secretul votului | Se decriptează doar totalurile. Cheia e împărțită între toți trustees (n-din-n). |
| Eligibilitate, un vot per persoană | Listă de eligibili, o înregistrare per HMAC(CNP), un vot per credential. |
| Protecția CNP-ului | Serverul stochează doar `HMAC-SHA256(k, CNP)`, cu cheia k ținută în afara bazei de date. |
| Voturi valide | Dovezi zero-knowledge: fiecare criptotext e 0 sau 1, iar suma e exact 1. |

Limitări asumate (din plan): rezistența la constrângere și la cumpărarea voturilor, încrederea în telefonul alegătorului și alegerile naționale nu sunt acoperite.

---

## 2. Arhitectura și structura repository-ului

```
                    ┌────────────────────────┐
  Alegător ───────▶ │ apps/mobile (Expo/RN)  │──┐
  (telefon)         │ + module Kotlin NFC/OCR│  │
                    └────────────────────────┘  │   HTTP/JSON
  Comisie,          ┌────────────────────────┐  │  ┌──────────────────────┐   ┌────────────┐
  observatori ────▶ │ apps/web (React/Vite)  │──┼─▶│ apps/backend (NestJS)│──▶│ PostgreSQL │
                    └────────────────────────┘  │  └──────────────────────┘   └────────────┘
  Trustee ────────▶   tools/trustee (CLI)  ─────┤
  Auditor ────────▶   tools/verifier (CLI) ─────┤
                      tools/verifier-python ────┘  (Python, doar după SPECIFICATIE.md)
                         ▲
        toate folosesc packages/crypto (+ packages/api pentru contractul HTTP)
```

Toate componentele vorbesc doar cu backend-ul. O dovadă generată pe telefon e verificată de **exact același cod** pe server, în browser și în verificatorul CLI.

```
packages/crypto/     ElGamal pe ristretto255, dovezi ZK, board, numărare, verificatorul public, verificarea în paralel (+ 56 de teste)
packages/api/        contractul HTTP (contract/), clientul (client/), serverul integrat (mock/), CNP, MRZ, DG1 (identity/),
                     formatările comune (format.ts) (+ 29 de teste)
apps/backend/        NestJS + PostgreSQL, un folder per modul: admin, elections, trustees, registration, auth, ballots,
                     tally, nfc, audit, system; migrations/ și sql/schema.sql (+ 37 de teste e2e și 10 fără bază)
apps/web/            panoul comisiei (scrutine, membri) și pagina publică: board, rezultat, verificare publică, audit Benaloh
apps/mobile/         aplicația alegătorului (Expo + Expo Router) și modulele native modules/evoting-nfc, modules/evoting-ocr
tools/trustee/       CLI: generarea cheii xᵢ (opțional criptată cu parolă), decriptarea parțială
tools/verifier/      CLI: verificarea publică completă, auditul Benaloh
tools/verifier-python/  verificatorul independent, în Python, scris doar după docs/SPECIFICATIE.md (+ 40 de teste unittest)
tools/simulator/     alegeri simulate cap-coadă cu alegători sintetici și metrici de performanță
demos/attacks/       cele cinci demonstrații de atac
demos/macheta/       macheta inițială (MODP-2048, într-un singur fișier HTML), păstrată pentru istoric
docs/                documentația: acest document, GHID-COMPLET.md, SPECIFICATIE.md (protocolul), test-vectors.json, ANALIZA.md, DIAGRAME.md,
                     AUDIT-CRIPTOGRAFIC.md, evaluare/
scripts/             versiunea, CHANGELOG-ul, licențele, npm audit, cheia de semnare, vectorii de test (test-vectors.mjs)
infra/Caddyfile      reverse proxy-ul HTTPS pentru Docker Compose
docker-compose.yml   PostgreSQL + backend + web + Caddy (HTTPS), pentru demo
```

Tehnologiile, conform planului:

| Componentă | Tehnologie |
| --- | --- |
| Criptografie | TypeScript, `@noble/curves` (ristretto255, Ed25519), `@noble/hashes` (SHA-256/512, HMAC) |
| Backend | NestJS 12, PostgreSQL 16 (driverul `pg`, SQL scris de mână), `pkijs`/`asn1js` pentru SOD |
| Web | React 19, Vite, React Router |
| Mobil | React Native 0.86, Expo SDK 57, Expo Router, `expo-secure-store`, `expo-camera`; Kotlin cu JMRTD 0.8.9 și ML Kit |
| CLI | Node.js ≥ 22 |
| Infrastructură | Docker Compose, nginx, Caddy (HTTPS), GitHub Actions |
| Calitate | `oxlint`, `prettier`, `node:test` |

---

## 3. Pornire

### 3.1 Cerințe

- Node.js 22.12 sau mai nou și npm 10.
- PostgreSQL 16, local sau prin Docker. Nu e nevoie de el pentru modul demonstrativ.
- Pentru telefon: un Android cu NFC și APK-ul construit de GitHub (Release-ul `apk`, §3.6).
- Opțional, pentru verificatorul independent: Python 3.10+ cu `cryptography` și `asn1crypto` (`pip install -r tools/verifier-python/requirements.txt`).

### 3.2 Instalare și teste

```bash
npm install                 # instalează toate pachetele monorepo-ului (fără aplicația mobilă)
npm run build               # construiește pachetele, backend-ul, CLI-urile și site-ul
npm run lint && npm run format:check
npm test                    # 86 + 71 de teste unitare, 99 pentru server (68 end-to-end pe PostgreSQL), 34 pentru site (Vitest)
(cd apps/mobile && npm ci && npm test)  # 33 pentru aplicația mobilă (jest-expo)
node scripts/test-vectors.mjs --check   # docs/test-vectors.json corespunde implementării
python -m unittest discover -s tools/verifier-python/tests   # 40 pentru verificatorul independent
```

Testele end-to-end folosesc baza `postgres://evoting:evoting@localhost:5432/evoting_test`, sau variabila `TEST_DATABASE_URL`. Dacă baza nu e disponibilă, sunt sărite cu un mesaj. Testele **golesc** baza la fiecare rulare. Cel mai simplu, cu Docker:

```bash
docker run -d --name evoting-test -p 5433:5432 -e POSTGRES_USER=evoting -e POSTGRES_PASSWORD=evoting -e POSTGRES_DB=evoting_test postgres:16-alpine
TEST_DATABASE_URL=postgres://evoting:evoting@localhost:5433/evoting_test npm test
```

Sau, cu un PostgreSQL instalat local:

```bash
sudo -u postgres psql -c "CREATE ROLE evoting LOGIN PASSWORD 'evoting' CREATEDB"
sudo -u postgres psql -c "CREATE DATABASE evoting OWNER evoting"
sudo -u postgres psql -c "CREATE DATABASE evoting_test OWNER evoting"
```

### 3.3 Fără server: serverul integrat

Fără nicio configurare, site-ul și aplicația mobilă folosesc serverul integrat (`packages/api/src/mock/`), afișat ca „Mod demonstrativ”. Are aceleași reguli ca serverul și **criptografie reală**: chei de trustee cu dovezi, buletine verificate, agregat și decriptări parțiale. Datele se păstrează în browser (`localStorage`) sau pe telefon (un fișier al aplicației). Are trei scrutine de demonstrație și o casetă de demonstrație care ține locul trustees și al alegătorilor; în aplicație, orice buletin valid se poate înscrie, iar votul se poate încheia și număra la cerere.

```bash
npm run dev -w @evoting/web            # http://localhost:5173
# aplicația: APK-ul din Release-ul „apk” de pe GitHub (§3.6)
```

### 3.4 Cu backend-ul real

```bash
cd apps/backend
cp .env.example .env
# completează CNP_HMAC_KEY (openssl rand -hex 32) și ADMIN_TOKEN (openssl rand -hex 24)
npm run build -w @evoting/backend
npm run test-pki -w @evoting/backend -- pki   # opțional: PKI de test pentru cipuri NFC simulate
npm run dev                                    # aplică migrările și pornește pe :3000
```

Apoi îndrepți clienții spre server:

- web: `VITE_API_URL=http://localhost:3000` în `apps/web/.env.local`, apoi `npm run dev -w @evoting/web`;
- mobil: `EXPO_PUBLIC_API_URL=http://<IP-ul calculatorului>:3000` în `apps/mobile/.env.local`. Pe telefon, `localhost` e telefonul însuși.

Cu baza pe **Supabase**: tabelele se creează lipind `apps/backend/sql/schema.sql` în SQL Editor (sau le creează serverul la pornire), iar în `.env` intră adresa Session pooler-ului, `DATABASE_PASSWORD`, `DATABASE_SSL=on` și `DATABASE_POOL_MAX=10` (pașii în `GHID-COMPLET.md`, 10.6).

Variabilele de mediu ale serverului (`apps/backend/src/config.ts`):

| Variabila | Implicit | Rol |
| --- | --- | --- |
| `DATABASE_URL`, `CNP_HMAC_KEY`, `ADMIN_TOKEN` | obligatorii | Baza de date; cheia HMAC (≥ 32 de octeți hex); token-ul rădăcină al comisiei (≥ 16 caractere). |
| `SESSION_SECRET` | generat la pornire | Semnează sesiunile alegătorilor; necesar pentru reporniri fără sesiuni pierdute și pentru mai multe instanțe. |
| `CSCA_DIR` | – | Certificatele CSCA de încredere (fără el, NFC e refuzat). |
| `CORS_ORIGINS` | toate originile | Originile permise în browser; în producție, serverul avertizează dacă lipsește. |
| `RATE_LIMIT`, `SENSITIVE_RATE_LIMIT` | `on`, 30 | Limitarea de rată și limita strictă pe minut, per IP. |
| `AUTO_CLOSE_INTERVAL_MS` | 60000 | Cât de des închide serverul scrutinele ajunse la `closesAt` (0 = deloc). |
| `TRUST_PROXY` | 0 | Numărul de proxy-uri din față (Caddy = 1), ca IP-ul real să vină din `X-Forwarded-For`. |
| `DATABASE_SSL`, `DATABASE_CA` | automat, – | SSL spre bază (pornit implicit pentru servere nelocale); cu CA-ul dat, certificatul bazei se verifică. |
| `DATABASE_PASSWORD`, `DATABASE_POOL_MAX` | –, 20 | Parola bazei separat de adresă (fără codificarea caracterelor speciale); câte conexiuni ține serverul (10 pe Supabase gratuit). |
| `PORT`, `NODE_ENV` | 3000, – | Portul; `production` pornește avertismentele de configurare. |

### 3.5 Docker Compose (cu HTTPS)

```bash
cp .env.example .env     # completează CNP_HMAC_KEY, ADMIN_TOKEN și SESSION_SECRET
docker compose up --build
# https://localhost (site, API la /api, prin Caddy)   direct: web http://localhost:8080, API http://localhost:3000
```

Compose pornește patru containere: PostgreSQL, backend-ul (care aplică singur migrările și, pentru demo, generează un PKI de test în volumul `pki`), site-ul servit de nginx și **Caddy**, reverse proxy-ul HTTPS (`infra/Caddyfile`). Pentru `localhost`, Caddy emite un certificat local, deci browserul cere o confirmare la prima vizită; certificatul rădăcină se poate instala din `docker compose cp proxy:/data/caddy/pki/authorities/local/root.crt .`. Pentru un domeniu real: `SITE_ADDRESS`, `PUBLIC_API_URL` și `CORS_ORIGINS` în `.env`, iar din `Caddyfile` se scoate `tls internal`; Caddy obține singur certificatul Let's Encrypt.

Pe 18 noiembrie 2026, tot sistemul a fost pornit astfel și un scrutin complet a trecut prin HTTPS, cu limitarea de rată activă: creare, chei, import, înregistrare, vot, închidere, decriptare, rezultat corect și verificare publică. Răspunsurile API-ului au antetele de securitate (`Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`), iar HTTP e redirecționat spre HTTPS.

### 3.6 Aplicația mobilă cu NFC și OCR

Aplicația se încearcă doar ca APK, construit pe serverele GitHub (`.github/workflows/android-apk.yml`, cu Android SDK) la fiecare schimbare a aplicației sau a pachetelor comune, și publicat în Release-ul `apk`. Pe telefon se deschide link-ul fix `https://github.com/CerneaBogdanAndrei/E-VOTING-Platform/releases/download/apk/vot-verificabil.apk`. Expo Go nu se mai folosește (din 15 decembrie), pentru că nu are modulele native.

Pe web și în teste, aplicația trece automat pe variante de rezervă:

- **OCR:** introducerea manuală a rândurilor MRZ, cu aceleași verificări.
- **NFC și blocarea cu amprentă:** doar în development build și în APK; profilul se poate face și de mână (nume și CNP).

Aplicația vorbește cu serverul ales în **Profil → Server**: cel integrat (implicit) sau serverul instituției, cu „Testează conexiunea”. Pe internet acceptă doar HTTPS; HTTP numai pe adrese din rețeaua locală (de exemplu `http://192.168.1.20:3000`, serverul de pe calculator). `EXPO_PUBLIC_API_URL` (sau `api_url` la construirea APK-ului) dă doar serverul implicit.

---

## 4. Un scrutin complet, pas cu pas

Exemplul de mai jos rulează pe backend-ul real. Același flux merge și în modul demonstrativ, cu butoanele demonstrative în locul CLI-urilor.

### Pasul 1: comisia creează scrutinul

1. Pe site, **Comisie**: introduci token-ul comisiei (`ADMIN_TOKEN`, „rădăcina”) sau token-ul tău de membru. Rămâne doar în tab-ul curent, iar încercările greșite repetate primesc `429`.
2. *(Opțional)* **Membri**: creezi membri ai comisiei cu nume și rol: `comisie` (poate face orice) sau `observator` (vede tot, inclusiv jurnalul, dar nu schimbă nimic). Fiecare primește un token propriu, afișat o singură dată; serverul păstrează doar `SHA-256(token)` (tabela `commission_members`). Un membru se poate revoca. Jurnalul de audit reține numele (`comisie:Maria Pop`).
3. **Scrutin nou**: titlu, interval, candidați (ordinea definește poziția în vectorul de vot), opțional **votul alb** (o opțiune în plus, ultima) și trustees.
4. După creare, pagina afișează **o singură dată** comanda fiecărui trustee, cu token-ul lui. Serverul păstrează doar `SHA-256(token)` (tabela `trustees.token_hash`).
5. Cât timp scrutinul e în configurare, comisia îi poate modifica titlul, intervalul, candidații și votul alb, sau îl poate șterge. Trustees nu se schimbă (au primit deja token-urile).

În cod: `ElectionsService.create`, `update`, `remove` (`apps/backend/src/elections/elections.service.ts`), `MembersService` și guard-urile din `apps/backend/src/admin/`, rutele `POST /elections`, `PATCH` și `DELETE /elections/:id`, `/admin/members`.

### Pasul 2: fiecare trustee își generează cheia

Pe calculatorul trustee-ului:

```bash
npx evoting-trustee keygen --api http://localhost:3000 --election <ID> --trustee <ID>-t1 --token <TOKEN>
```

- CLI-ul alege local un scalar aleator xᵢ și îl salvează în `<trustee>.trustee-key.json`, cu permisiuni 600. Fișierul se scrie înainte de trimitere, ca cheia să nu se poată pierde, și nu se suprascrie niciodată.
- Cu `--encrypt` (parola cerută în terminal) sau `--password` / `TRUSTEE_KEY_PASSWORD`, cheia secretă din fișier e criptată: cheia de criptare se derivează din parolă cu **scrypt**, iar xᵢ se criptează cu **AES-256-GCM**, care detectează și orice modificare a fișierului. `decrypt` cere apoi parola (`tools/trustee/src/key-file.ts`).
- Pe server pleacă doar **Yᵢ = xᵢG** și o **dovadă Schnorr** că trustee-ul cunoaște xᵢ, legată de scrutin și de trustee.
- Serverul verifică dovada. Când au trimis toți, publică cheia scrutinului **Y = Y₁ + … + Yₙ**.

În cod: `tools/trustee/src/commands/keygen.ts`, `generateTrusteeKey` și `verifyTrusteeKey` (`packages/crypto/src/trustee.ts`), `TrusteesService.submitKey` (`apps/backend/src/trustees/trustees.service.ts`).

### Pasul 3: lista eligibililor și deschiderea votului

1. Comisia importă un CSV cu un CNP pe linie (de exemplu din evidența universității).
2. Serverul validează fiecare CNP (format, dată, județ, cifra de control), calculează `HMAC-SHA256(k, CNP)` și **aruncă imediat valoarea în clar**. În răspuns apar doar numerele liniilor invalide, mascate. Importul e permis și după deschidere (un student înmatriculat târziu se poate înregistra imediat).
3. **Deschide votul** e permis doar dacă toate cheile trustees au sosit, lista nu e goală și data închiderii nu a trecut. Comisia poate deschide înainte de `opensAt`, dar votul tot se primește doar în intervalul `[opensAt, closesAt]`.

În cod: `ElectionsService.importEligible`, `cnpHmac` (`packages/crypto/src/hash.ts`), `checkCnp` (`packages/api/src/identity/cnp.ts`).

### Pasul 4: alegătorul se înregistrează

Aplicația are un **profil din buletin**: la prima pornire, alegătorul își citește buletinul o singură dată, prin una din cele două variante de mai jos, iar aplicația îl păstrează criptat (SecureStore). La fiecare scrutin, **Votează** face singur înscrierea: o pereche de chei nouă, doar pentru acel scrutin, trimisă împreună cu CNP-ul (varianta A) sau cu DG1 și SOD (varianta B). Fără cont cu email și parolă: contul e chiar buletinul.

**A. Scanarea buletinului (OCR), nivel de încredere „optic”:**

1. Camera fotografiază zona MRZ, iar modulul nativ recunoaște textul pe telefon. Imaginea nu pleacă de pe dispozitiv.
2. Parserul MRZ alege rândurile, corectează confuziile tipice (O/0, I/1) și **verifică cifrele de control ICAO** (număr document, data nașterii, expirare, cifra compusă).
3. Din MRZ se reconstituie CNP-ul (§6.2). Alegătorul vede datele extrase și confirmă.
4. Telefonul generează o pereche de chei **Ed25519 de credential** și o păstrează în SecureStore (criptată cu o cheie din Android Keystore).
5. Aplicația trimite CNP-ul și cheia publică. Serverul calculează HMAC(CNP), verifică eligibilitatea și unicitatea, apoi salvează credentialul.

**B. Cartea electronică de identitate (NFC), nivel „criptografic”:**

1. Alegătorul introduce CAN-ul (6 cifre de pe fața CEI).
2. Modulul nativ (JMRTD) deschide canalul **PACE** cu CAN-ul și citește **DG1** (MRZ-ul) și **SOD** (hash-urile semnate de stat). Poza (DG2) nu se citește.
3. Serverul face **Passive Authentication**: semnătura SOD-ului până la certificatul CSCA de încredere și hash-ul DG1 (§6.3).
4. Serverul extrage CNP-ul din DG1 și continuă ca la varianta A.

**Re-înregistrarea.** Dacă alegătorul își schimbă telefonul (sau șterge aplicația) înainte să voteze, se înregistrează din nou: serverul șterge credentialul vechi și provocările lui și păstrează noul credential (`replacedPrevious: true`, `voter.reregister` în jurnal). Două reguli: după vot nu se mai poate, iar o înregistrare NFC nu poate fi înlocuită de una OCR (nivel de încredere mai mic).

În cod: `apps/mobile/src/app/profil-nou/` (`scanare.tsx`, `nfc.tsx`, `manual.tsx`), `registerWithProfile` (`apps/mobile/src/lib/profile.tsx`), `RegistrationService.registerOcr`, `registerNfc` și `register` (`apps/backend/src/registration/registration.service.ts`), `verifyPassiveAuth` (`apps/backend/src/nfc/passive-auth.ts`).

### Pasul 5: votul

1. Alegătorul alege candidatul și apasă **Continuă**; pe ecranul de verificare a alegerii, votul se criptează singur.
2. Telefonul criptează vectorul de voturi: câte un criptotext ElGamal pentru fiecare candidat (1 pentru cel ales, 0 pentru ceilalți). Generează câte o **dovadă 0/1** per criptotext și o **dovadă că suma e 1**, apoi **semnează** buletinul cu cheia de credential. Durează ~20 ms pe PC și ~200 ms pe un telefon Android real (§10).
3. *(Opțional)* **Verifică întâi criptarea (Benaloh):** aplicația dezvăluie r-urile, verifică local și oferă datele de audit pentru o verificare independentă pe site (tab-ul „Audit buletin”) sau cu CLI-ul. Buletinul auditat **se aruncă** și votul se recriptează cu r noi.
4. **Trimite votul** (confirmat cu amprenta, fața sau PIN-ul telefonului, dacă alegătorul a pornit blocarea aplicației):
   - aplicația cere o provocare (`POST /auth/challenge`), o semnează cu credentialul și primește o sesiune de 10 minute (`POST /auth/verify`);
   - trimite buletinul (`POST /elections/:id/ballots`);
   - serverul verifică: scrutin deschis și ora în intervalul `[opensAt, closesAt]`, semnătură și dovezi valide (în afara tranzacției), apoi, cu rândul scrutinului blocat, credential înregistrat și care n-a mai votat;
   - ia ora primirii abia după blocare, ca orele să urmeze ordinea de pe board (și niciodată mai devreme decât intrarea anterioară), adaugă buletinul pe board și întoarce **codul de urmărire**.

În cod: `apps/mobile/src/app/scrutin/[id]/vot.tsx`, `encryptBallot` și `verifyBallot` (`packages/crypto/src/ballot.ts`), `BallotsService.cast` (`apps/backend/src/ballots/ballots.service.ts`).

### Pasul 6: alegătorul își verifică votul

Imediat după trimitere, aplicația caută singură votul în registrul public; după numărare, îl verifică din nou singură, cu verificatorul public pe tot scrutinul („Votul tău a fost numărat”, `finalCheck`); oricând mai târziu, din **Voturile mele** → **Verifică votul** (sau pe site, în tab-ul „Registrul public”, după codul de urmărire). Telefonul recalculează local hash-ul buletinului și hash-ul intrării. Le compară cu codul și cu amprenta păstrată la trimitere. Așa confirmă că buletinul de pe board e **exact** cel trimis de pe acel telefon.

În cod: `checkOwnEntry` (`packages/crypto/src/board.ts`), `verifyOwnBallot` (`packages/api/src/voter.ts`).

### Pasul 7: închiderea și hash-ul publicat independent

1. În timpul votului, comisia publică periodic hash-ul ultimei intrări (`SEQ:HASH`, afișat în panou) pe un canal independent, de exemplu site-ul facultății. Dacă serverul ar rescrie ulterior istoria, verificatorul ar observa nepotrivirea.
2. **Închiderea:** la `closesAt`, serverul închide singur scrutinul (`AutoCloseService`, la fiecare minut; în jurnal, actorul `server` cu `automatic: true`); comisia îl poate închide și mai devreme, manual. În ambele cazuri, serverul calculează criptotextele **agregate** per candidat și le publică (`elections.aggregate`, `GET /elections/:id/tally`).

### Pasul 8: trustees decriptează

```bash
npx evoting-trustee decrypt --key <trustee>.trustee-key.json --token <TOKEN>
```

1. CLI-ul descarcă board-ul și **verifică singur** totul: lanțul, semnăturile, dovezile și dacă agregatul e chiar suma board-ului. Altfel, un server rău-intenționat i-ar putea cere să decripteze un buletin individual.
2. CLI-ul calculează Dᵢⱼ = xᵢAⱼ pentru fiecare candidat, cu o dovadă Chaum-Pedersen.
3. Serverul verifică dovada. După ultimul trustee, combină decriptările, află totalurile prin baby-step giant-step și publică rezultatul.

### Pasul 9: verificarea publică

Oricine, fără niciun drept, poate verifica în două moduri:

- pe site, în tab-ul **Verificare publică** → **Verifică tot**: rulează în browser;
- din linia de comandă:

```bash
npx evoting-verify --api http://localhost:3000 --election <ID> --head <SEQ:HASH publicat>
npx evoting-verify --api http://localhost:3000 --election <ID> --save arhiva.json   # arhivă pentru verificare offline
npx evoting-verify --bundle arhiva.json
```

Verificatorul reface șase pași (§5.8) și spune exact unde pică. Codul de ieșire e 0 doar dacă trec toți.

---

## 5. Ce se întâmplă în interior: criptografia

Tot codul e în `packages/crypto/src/`. Notație aditivă: punctele grupului se adună, iar „xG” înseamnă G adunat cu el însuși de x ori.

### 5.1 Grupul: ristretto255

- **Ristretto255** (RFC 9496) e un grup de **ordin prim** q ≈ 2²⁵², construit peste Curve25519. Nu are cofactor, deci orice element valid decodat aparține grupului de lucru și dispar capcanele de cofactor ale Ed25519 brut.
- Punctele și scalarii circulă ca hex de 32 de octeți. Decodarea e strictă: `pointFromHex` respinge codificările invalide, iar `scalarFromHex` respinge valorile ≥ q (`group.ts`).
- Numerele aleatoare au 64 de octeți, reduși modulo q, deci abaterea de la uniform e neglijabilă. Scalarii secreți se înmulțesc în timp constant (`mulSecret`), iar datele publice, la verificare, mai rapid (`mulPublic`).

### 5.2 Cheia scrutinului (n-din-n)

Fiecare trustee i are xᵢ secret și Yᵢ = xᵢG public. Cheia scrutinului e

```
Y = Y₁ + … + Yₙ = (x₁ + … + xₙ)·G
```

Nimeni nu cunoaște x = Σxᵢ: decriptarea cere toți trustees. Dovada **Schnorr** a cheii arată că trustee-ul cunoaște xᵢ:

```
k aleator, T = kG, c = H(context, G, Yᵢ, T), s = k + c·xᵢ
verificare: T' = sG − cYᵢ și c == H(context, G, Yᵢ, T')
```

Contextul e (ID-ul scrutinului, ID-ul trustee-ului), deci dovada nu se poate refolosi. Fișiere: `trustee.ts`, `proofs.ts`.

**Varianta t-din-n** (opțională, din 3 dec.): cheia se generează distribuit (Pedersen, angajamente Feldman). Trustee-ul i alege fᵢ(z) = xᵢ + aᵢ₁z + … + aᵢ,ₜ₋₁zᵗ⁻¹, publică Cᵢₖ = aᵢₖG și, pentru fiecare j, fᵢ(j) + H(scrutin, i, j, xᵢYⱼ) (părțile criptate cu cheia Diffie-Hellman comună). Trustee-ul j verifică fᵢ(j)G = Σₖ Cᵢₖjᵏ și confirmă, sau publică xⱼYᵢ cu o dovadă Chaum-Pedersen (contestația, verificabilă de oricine). Rezultă x′ⱼ = Σᵢ fᵢ(j) și Y′ⱼ = x′ⱼG = Σᵢ Σₖ Cᵢₖjᵏ (public). Decriptarea: Dⱼ = x′ⱼA cu dovadă față de Y′ⱼ, iar din oricare t:

```
x·A = Σⱼ λⱼ·Dⱼ,     λⱼ = Πₘ≠ⱼ m / (m − j)  mod q
```

Cheia scrutinului rămâne Y = ΣYᵢ. Fișier: `dkg.ts`.

### 5.3 Criptarea votului (ElGamal exponențial)

Pentru fiecare candidat j, cu mⱼ ∈ {0, 1} și un rⱼ aleator nou:

```
Enc(mⱼ) = (Aⱼ, Bⱼ) = (rⱼ·G,  mⱼ·G + rⱼ·Y)
```

Fiind randomizat, același vot dă de fiecare dată alt criptotext (demonstrația 2). Mesajul stă „în exponent”, deci suma a două criptotexte criptează suma mesajelor. Pe asta se bazează numărarea. Fișier: `elgamal.ts`.

### 5.4 Dovezile zero-knowledge ale buletinului

Toate sunt Σ-protocoale făcute neinteractive prin **Fiat-Shamir**, cu SHA-512 redus modulo q (`hashToScalar`, `hash.ts`). Fiecare parte din hash e prefixată cu lungimea ei, ca împărțirea să nu fie ambiguă.

**a) Fiecare criptotext conține 0 sau 1: dovada disjunctivă Cramer-Damgård-Schoenmakers.**

Pentru (A, B), ramura j ∈ {0, 1} afirmă că (A, B − jG) = (rG, rY), adică B − jG e criptarea lui 0:

- ramura adevărată (m) se dovedește normal: k aleator, T₁ = kG, T₂ = kY;
- ramura falsă se **simulează**: se aleg întâi cⱼ și sⱼ, apoi T₁ = sⱼG − cⱼA și T₂ = sⱼY − cⱼ(B − jG);
- provocarea totală c = H(context, Y, A, B, toate T-urile) e fixată de hash. Se pune cₘ = c − c_falsă și sₘ = k + cₘ·r.

Verificatorul recalculează T-urile din (c₀, c₁, s₀, s₁) și cere c₀ + c₁ = H(…). Cum c e fixat de hash, prover-ul poate simula **cel mult o** ramură, deci criptotextul e cu adevărat 0 sau 1. Dovada nu spune care.

**b) Suma voturilor e exact 1: Chaum-Pedersen.**

Perechea (ΣAⱼ, ΣBⱼ − G) trebuie să cripteze 0, adică ΣAⱼ = R·G și ΣBⱼ − G = R·Y, cu același R = Σrⱼ:

```
k aleator, T₁ = kG, T₂ = kY, c = H(context, G, Y, U, V, T₁, T₂), s = k + c·R
```

**c) Contextul Fiat-Shamir** al unui buletin e (ID-ul scrutinului, cheia Y, numărul de candidați, credentialul alegătorului, poziția candidatului). O dovadă copiată în alt scrutin sau pentru alt credential nu mai verifică. Testele confirmă asta în `packages/crypto/test/ballot.test.ts` și în e2e.

Ce prind dovezile, testat explicit:

| Buletin | Ce pică |
| --- | --- |
| Vot 2 pentru un candidat | dovada 0/1 |
| Vot −1 | dovada 0/1 |
| Două voturi (suma 2) | dovada sumei; dovezile 0/1 trec |
| Buletin gol (suma 0) | dovada sumei |
| „Viclean” +2 / −1 (suma 1) | dovezile 0/1; dovada sumei trece |
| Dovezi refolosite în alt scrutin | dovezile, chiar cu semnătura refăcută |
| Buletin copiat și semnat de alt credential | dovezile, pentru că contextul conține credentialul |

### 5.4.1 Mai multe scrutine pe același buletin

Opțiunile stau scrutin după scrutin; dovezile 0/1 rămân per opțiune, iar dovada sumei se face pentru fiecare scrutin k separat, pe suma criptotextelor lui, cu contextul extins (`contests:<împărțirea>` și `contest:k`). Cu un singur scrutin, buletinul e identic cu cel vechi (`proofs.sum`); cu mai multe, `proofs.sums`. Fișier: `ballot.ts` (`contestLayout`).

### 5.5 Credentialul și autentificarea

- Credentialul e o pereche **Ed25519**, generată pe telefon (`credential.ts`).
- Buletinul se semnează peste `SHA-256(JSON canonic al {electionId, credentialPubkey, ciphertexts, proofs})`. JSON-ul canonic are cheile sortate, deci dă același hash în orice limbaj (`encoding.ts`).
- Autentificarea: serverul trimite un nonce de 32 de octeți. Telefonul semnează `evoting/v1/auth|scrutin|credential|nonce`, iar serverul emite o sesiune HMAC fără stare, valabilă 10 minute. Provocarea stă în tabela `auth_challenges` (deci supraviețuiește unei reporniri și e văzută de toate instanțele serverului), expiră în 2 minute și se consumă la prima încercare, prin `DELETE … RETURNING` (`auth/auth.service.ts`, `common/security.ts`).

### 5.6 Bulletin board-ul

Fiecare intrare k conține:

```
ballotHash = SHA-256(JSON canonic al buletinului semnat)
hashₖ      = SHA-256(JSON canonic al {electionId, seq, prevHash, ballotHash, receivedAt})
prevHashₖ  = hashₖ₋₁   (prima intrare: un hash „genesis” derivat din ID-ul scrutinului)
```

- **Codul de urmărire** e hashₖ. Depinde de tot istoricul, deci o modificare a unui buletin anterior l-ar schimba.
- În PostgreSQL, tabela `ballots` are un **trigger** care respinge `UPDATE` și `DELETE`.
- Adăugarea pe board e serializată prin `SELECT … FOR UPDATE` pe rândul scrutinului, iar un vot dublu e oprit și de constrângerea `UNIQUE (election_id, credential_pubkey)`. Testul trimite două voturi simultane cu același credential și doar unul intră.
- `receivedAt` se ia **după** blocare și nu poate fi mai devreme decât al intrării anterioare (`boardTime`, `ballots.service.ts`), deci orele de pe board urmează ordinea intrărilor chiar și cu voturi simultane sau cu mai multe instanțe ale serverului. Testul trimite 16 voturi deodată și verifică orele și verificatorul.

Fișiere: `board.ts`, `migrations/001_init.sql`.

### 5.7 Numărarea homomorfă și decriptarea

La închidere, pentru fiecare candidat j:

```
(Aⱼ, Bⱼ) = (Σₖ Aₖⱼ,  Σₖ Bₖⱼ) = Enc(Tⱼ)
```

Fiecare trustee publică Dᵢⱼ = xᵢAⱼ, cu o dovadă Chaum-Pedersen că log_G(Yᵢ) = log_Aⱼ(Dᵢⱼ), adică a folosit aceeași cheie. Apoi:

```
Tⱼ·G = Bⱼ − Σᵢ Dᵢⱼ
```

Tⱼ ≤ numărul de buletine, deci se află prin **baby-step giant-step** în O(√T): ~250 ms pentru 1.000.000 (demonstrația 3). Fișier: `tally.ts`.

### 5.7.1 Revotul și autoritatea de înregistrare

**Revotul** (setare per scrutin): un credential poate vota de mai multe ori (cel mult 10), toate buletinele rămân pe board, iar agregatul se face din ultimul buletin al fiecărui credential (`countedEntries`, `board.ts`; pe server `DISTINCT ON (credential_pubkey) … ORDER BY seq DESC`).

**Autoritatea de înregistrare**: semnează Ed25519 mesajul `evoting/v1/registration|<scrutin>|<credential>` pentru fiecare înregistrare (`signRegistration`, `credential.ts`). Urna are doar cheia publică (`REGISTRAR_PUBLIC_KEY`, publicată pe scrutin) și refuză credentialele nesemnate; verificatorul verifică toate semnăturile.

### 5.8 Verificatorul public

`verifyElection` (`verify.ts`) primește tot ce publică serverul (`GET /elections/:id/audit-bundle`) și reface, în ordine:

| Pas | Ce verifică |
| --- | --- |
| 0. Cheile | Dovada Schnorr a fiecărui Yᵢ și Y = ΣYᵢ |
| 1. Lanțul | Pozițiile 1..n, prevHash, ballotHash recalculat, hash-ul intrării; orele primirii valide, crescătoare și în intervalul `[opensAt, closesAt]`; opțional hash-ul publicat independent |
| 2. Credentialele | Fiecare credential e înregistrat (lista publică, fără identitate), votează o singură dată, semnătura e validă |
| 3. Dovezile ZK | Dovezile 0/1 și ale sumei, pentru fiecare buletin |
| 4. Agregatul | Recalculat de la zero și comparat cu cel publicat |
| 5. Decriptarea | Dovezile fiecărui trustee, combinarea, totalurile publicate și suma lor față de numărul de buletine |

Fiecare eroare are un loc exact: „buletinul #42”, „trustee-ul t2, candidatul B” etc. Verificatorul cedează periodic controlul (`yieldEvery`), ca browserul să rămână receptiv. (Tabelul arată pașii principali; versiunea 1.0 a adăugat angajamentele cheilor la pasul 0, marca de timp RFC 3161 după lanț și jurnalul de audit la final, deci opt pași în total, cu regulile exacte în `SPECIFICATIE.md` §16.)

### 5.8.1 Specificația și verificatorul independent

[`SPECIFICATIE.md`](SPECIFICATIE.md) descrie protocolul de sine stătător: codificarea scalarilor și a punctelor, JSON-ul canonic (cu ordinea UTF-16 a cheilor), codificarea cu lungimi și `hashToScalar`, Ed25519 strict, fiecare dovadă cu domeniul și contextul ei, registrul, DKG-ul t-din-n, numărarea, jurnalul, marca de timp, pachetul de audit și regulile celor opt pași. [`test-vectors.json`](test-vectors.json), generat de `scripts/test-vectors.mjs` din implementarea reală (determinist), are vectori pentru fiecare funcție, două scrutine complete și 30 de variante modificate, cu starea așteptată a fiecărui pas.

`tools/verifier-python` e un al doilea verificator, scris doar după specificație, în Python, fără cod comun cu primul (ristretto255 și Ed25519 scrise de la zero; `cryptography` și `asn1crypto` doar pentru CMS și X.509). Pe toți vectorii dă exact aceleași rezultate, pas cu pas, ca verificatorul în TypeScript; în CI verifică și un scrutin complet desfășurat pe serverul real și pe PostgreSQL (exit 0 pe pachetul real, 1 pe unul modificat, 2 pe date care nu sunt un pachet de audit). La scriere a găsit trei probleme mici, reparate (`AUDIT-CRIPTOGRAFIC.md`, secțiunea 4).

### 5.9 Provocarea Benaloh

`auditBallot` (`ballot.ts`) primește criptotextele, opțiunea declarată și r-urile, recalculează `Enc(mⱼ, rⱼ)` și compară. O aplicație compromisă care criptează alt candidat e prinsă de oricine verifică. Cum aplicația nu știe dinainte dacă buletinul va fi auditat sau trimis, trișatul are șanse mari să fie observat. Buletinul auditat nu se trimite niciodată.

---

## 6. Identitatea: CNP, MRZ și NFC

### 6.1 CNP-ul

- Validare completă (`packages/api/src/identity/cnp.ts`): 13 cifre, prima cifră (sex și secol), dată existentă, județ 01–52 sau 70, cifra de control cu cheia 279146358279.
- Serverul păstrează doar `HMAC-SHA256(k, CNP)`. Cheia k (`CNP_HMAC_KEY`) stă în mediul serverului, niciodată în baza de date. Testul e2e caută fiecare CNP în toate tabelele și nu-l găsește.
- De ce HMAC și nu SHA-256: spațiul CNP-urilor e mic, deci SHA-256 se sparge prin căutare (demonstrația 1). Exemplul măsurat: un CNP găsit în 68 ms dacă se știe data nașterii; toți cei născuți în 2000–2007 în ~18 minute pe un singur nucleu.
- Jurnalul de audit nu conține HMAC-uri, ca un credential să nu poată fi legat de o persoană prin jurnal.

### 6.2 MRZ-ul (OCR)

`packages/api/src/identity/mrz.ts` acceptă trei formate (MRZ-urile de test se construiesc în `mrz-build.ts`):

| Format | Document | Structură |
| --- | --- | --- |
| TD2 | cartea de identitate „veche” | 2 × 36 de caractere |
| TD1 | CEI | 3 × 30 de caractere |
| TD3 | pașaport | 2 × 44 de caractere |

- Cifrele de control ICAO (ponderi 7-3-1, modulo 10) se verifică pe fiecare câmp și pe cifra compusă. Testate pe exemplele din documentul ICAO 9303.
- **Extragerea CNP-ului** (întrebare deschisă în plan, de confirmat pe documente reale):
  - **TD2:** câmpul opțional de 7 caractere conține prima cifră a CNP-ului și ultimele șase, deci CNP = S + AALLZZ (data nașterii din MRZ) + JJNNNC;
  - **TD1:** CNP-ul se caută ca 13 cifre în câmpurile opționale; dacă apare ca la TD2, se reconstituie la fel.
  - Parserul acceptă doar un CNP valid **și** cu aceeași dată de naștere ca MRZ-ul.
- Pe telefon, modulul `evoting-ocr` (Kotlin, ML Kit, model inclus, fără rețea) întoarce textul brut, iar JavaScript-ul face restul. ML Kit e alternativa din plan la Tesseract; motorul se poate schimba fără să atingă parserul.

### 6.3 NFC și Passive Authentication

- **Pe telefon** (`apps/mobile/modules/evoting-nfc`, Kotlin + JMRTD 0.8.9): `enableReaderMode`, apoi IsoDep → PACE cu `PACEKeySpec.createCANKey(can)`, cu parametrii din EF.CardAccess. Urmează citirea EF.DG1 și EF.SOD; DG2 nu se citește. Se folosește doar CAN-ul, niciodată PIN-ul, care ar putea bloca cardul.
- **Pe server** (`verifyPassiveAuth`):
  1. Despachetează EF.SOD (eticheta 0x77) până la CMS SignedData și LDSSecurityObject.
  2. Compară hash-ul DG1 primit cu cel semnat. Un DG1 modificat pică aici.
  3. Verifică atributele semnate (`messageDigest`, `contentType`) și semnătura Document Signer-ului.
  4. Verifică faptul că DSC-ul e emis și semnat de un **CSCA de încredere** (directorul `CSCA_DIR`) și că ambele certificate sunt în perioada de valabilitate.
  
  Semnăturile se verifică prin OpenSSL (`node:crypto`), care suportă ECDSA pe P-256 și pe curbele brainpool, plus RSA PKCS#1 și RSA-PSS.
- **PKI-ul de test** (`apps/backend/src/nfc/test-pki.ts`) creează un CSCA „de laborator”, un DSC și cipuri simulate (DG1 + SOD semnat), folosite de teste și de simulator. Serverul îl acceptă doar dacă certificatul lui e pus explicit în `CSCA_DIR`. Pentru documente reale, în `CSCA_DIR` se pune certificatul CSCA al României (disponibilitatea lui e o întrebare deschisă din plan).

---

## 7. Backend-ul: tabele, rute, reguli

### 7.1 Cele optsprezece tabele (`apps/backend/migrations/`)

Migrările `006`–`010` (3 dec.) adaugă cvorumul și anularea, tabela `contests`, revotul, pragul t-din-n și autoritatea de înregistrare; `011`–`016` limitarea de rată și protocolul 2 (jurnalul cu lanț, marca de timp, buletinele auditate, ștergerea datelor de identitate); `017` sesiunile comisiei și confirmarea dublă; `018` politica Active Authentication și provocările pentru cip. Migrarea `001_init.sql` creează primele nouă tabele și trigger-ul append-only, `002_rls.sql` pornește Row Level Security, `003_settings_members_challenges.sql` adaugă coloana `candidates.kind` și tabelele `commission_members` și `auth_challenges`, `004_require_nfc.sql` adaugă setarea „doar NFC”, iar `005_append_only.sql` oprește `TRUNCATE` pe board și face append-only și decriptările parțiale și rezultatul. Migrările se aplică automat la pornire, o singură dată fiecare (`schema_migrations`, cu un lock de tranzacție, deci merg și prin pooler-ul Supabase). Toată schema, într-un singur script de lipit în SQL Editor-ul Supabase, e `apps/backend/sql/schema.sql` (generat cu `npm run sql -w @evoting/backend`; un test verifică să fie identic cu migrările).

| Tabelă | Conținut | Observații |
| --- | --- | --- |
| `elections` | titlu, stare, interval, cheia publică Y, `require_nfc`, `active_auth` (politica Active Authentication), cvorumul, `allow_revote`, `threshold`, `registrar_pubkey`, anularea, agregatul, `protocol_version`, ștergerea datelor de identitate | stări: draft → open → closed → tallied, plus `cancelled` (finală, trigger) |
| `contests` | titlul și poziția scrutinelor de pe buletin | unul singur la un scrutin obișnuit |
| `candidates` | nume, descriere, poziție, `kind` (`candidate` sau `blank`), `contest` | poziția = indicele în vectorul de vot; votul alb e ultimul în fiecare scrutin |
| `trustees` | nume, hash-ul token-ului, angajamentul cheii (protocolul 2), Yᵢ, dovada Schnorr; la t-din-n angajamentele, părțile criptate, confirmarea, Y′ⱼ | niciodată xᵢ sau o parte în clar |
| `eligible_voters` | `cnp_hmac` (la protocolul 2, pseudonimul CNP-ului la acel scrutin) | populată la import; golită definitiv la ștergerea datelor de identitate (GDPR) |
| `registrations` | `cnp_hmac` (unic), credential (unic), metodă, nivel de încredere, semnătura autorității de înregistrare | singura legătură cu identitatea e HMAC-ul |
| `ballots` | criptotexte, dovezi, semnătură, ballot_hash, prev_hash, hash, received_at, `round` | append-only (trigger-e pentru `UPDATE`, `DELETE`, `TRUNCATE`); runda 2+ doar cu revot (trigger) |
| `partial_decryptions` | Dᵢⱼ și dovezile | un rând per trustee; append-only |
| `results` | totaluri, număr de buletine | public; append-only |
| `audit_log` | actor, acțiune, payload, oră, lanțul de hash-uri (`seq`, `prev_hash`, `entry_hash`) | acțiunile comisiei (cu numele membrului), ale trustees și ale serverului; append-only, cu lanțul calculat de un trigger (migrarea 013) |
| `commission_members` | nume, rol (`comisie` / `observator`), hash-ul token-ului, data revocării | token-ul în clar se arată o singură dată |
| `auth_challenges` | credentialul, nonce-ul, expirarea | provocările de autentificare, consumate la prima folosire |
| `commission_sessions` | SHA-256 al token-ului de sesiune, membrul, rolul, expirarea, închiderea | sesiunile panoului: 30 de minute fără activitate (`ADMIN_SESSION_MINUTES`), cel mult 12 ore (migrarea 017) |
| `pending_actions` | scrutinul, acțiunea (`close`, `cancel`, `purge`), motivul, cine a cerut, cine a hotărât, starea, expirarea | confirmarea dublă: cine aprobă nu poate fi cel care a cerut (`CHECK`); o cerere în așteptare pe acțiune (migrarea 017) |
| `nfc_challenges` | scrutinul, nonce-ul de 8 octeți, expirarea, folosirea | provocările pentru Active Authentication: de unică folosință, 5 minute, fără date despre persoană (migrarea 018) |
| `board_timestamps` | marca de timp RFC 3161 a registrului de la închidere | definitivă odată primită (migrarea 014) |
| `audited_ballots` | buletinele auditate (Benaloh), după codul scurt | fără credential și fără identitate (migrarea 015) |
| `rate_limits` | cheia (SHA-256 al rutei și al IP-ului), numărul de cereri, fereastra, blocarea | limitarea strictă de rată, comună instanțelor (migrarea 011, 15 dec.) |

### 7.2 Rutele

| Metodă | Rută | Cine | Protecție |
| --- | --- | --- | --- |
| GET | `/elections`, `/elections/:id` | oricine | – |
| GET | `/elections/:id/board`, `/board/page?page=&size=`, `/board/:hash`, `/board/credential/:cheie`, `/board-head` | oricine | – |
| GET | `/elections/:id/registrations`, `/tally`, `/result`, `/audit-bundle`, `/audit-bundle/stream` (NDJSON; cu jurnalul și marca de timp) | oricine | – |
| GET | `/elections/:id/audited-ballots/:cod` (buletinul auditat, Benaloh) | oricine | – |
| POST | `/elections` (cu `candidates` sau `contests`, `allowBlank`, `requireNfc`, `activeAuthentication`, `quorum`, `allowRevote`, `threshold`) | comisia | rolul `comisie` |
| PATCH, DELETE | `/elections/:id` (doar în `draft`) | comisia | rolul `comisie` |
| POST | `/elections/:id/eligible` (text/csv), `/eligible/remove` (text/csv), `/electronic-voters` (text/csv, doar după închidere), `/open`, `/close`, `/cancel`, `/purge` (GDPR, după perioada de contestații, cu `{ confirm }`; `/close`, `/cancel` și `/purge` dau 409 cu confirmarea dublă pornită) | comisia | rolul `comisie` |
| GET, POST | `/elections/:id/actions` (cererile confirmării duble; cererea `{ action, reason?, confirm? }`), `/actions/:actionId/approve`, `/actions/:actionId/reject` | comisia | citirea: orice rol; restul: rolul `comisie`, iar aprobarea doar alt membru decât cel care a cerut |
| GET | `/elections/:id/audit-log`, `/admin/members` | comisia | orice rol (și observatorii) |
| POST | `/admin/login` (token-ul membrului sau `ADMIN_TOKEN` → sesiunea `cs_…`), `/admin/logout` | comisia | intrarea cu limită strictă; ieșirea cu sesiunea |
| GET | `/admin/check` (identitatea, `dualControl`, expirarea sesiunii) | comisia | orice rol (sesiunea) |
| POST, DELETE | `/admin/members`, `/admin/members/:id` | comisia | rolul `comisie` (creare cu limită strictă) |
| POST | `/elections/:id/trustees/commit` (angajamentul, protocolul 2), `/trustees`, `/trustees/dealing`, `/trustees/confirm` (t-din-n) | CLI trustee sau panoul (modul rapid) | token trustee, limită strictă |
| POST | `/elections/:id/tally/partial` | CLI trustee | token trustee, limită strictă |
| POST | `/elections/:id/register/ocr`, `/register/nfc`, `/register/nfc/challenge` (provocarea pentru Active Authentication) | aplicația (la autoritatea de înregistrare, dacă rulează separat) | limită strictă |
| POST | `/auth/challenge`, `/auth/verify` | aplicația | limită strictă |
| POST | `/elections/:id/ballots` | aplicația | sesiune semnată |
| POST | `/elections/:id/audited-ballots` (buletinul auditat, doar cu votul deschis) | aplicația | limită strictă |
| GET | `/health` (verifică și baza; 503 dacă nu răspunde; versiunile: `protocolVersion`, `minAppVersion`, `serverVersion`) | monitorizare, aplicația | – |

Limitarea de rată:

- limita generală e de 600 de cereri pe minut per IP;
- limita strictă e `SENSITIVE_RATE_LIMIT`, implicit 30 pe minut;
- `RATE_LIMIT=off` doar pentru simulări de încărcare, când toți alegătorii vin de pe aceeași adresă.

### 7.3 Regulile de stare

| Acțiune | Permisă când |
| --- | --- |
| Modificarea și ștergerea scrutinului, trimiterea cheilor de trustee | `draft` |
| Importul eligibililor | `draft` sau `open` |
| Deschiderea | `draft`, cu toate cheile primite (la t-din-n și părțile confirmate), lista nevidă și `closesAt` în viitor |
| Înregistrarea | `draft` sau `open`; re-înregistrarea doar înainte de vot și fără a coborî nivelul de încredere |
| Votul | `open` și ora curentă în `[opensAt, closesAt]`; un vot nou doar la scrutinele cu revot |
| Închiderea | `open`: manual, de comisie, sau automat, de server, la `closesAt` |
| Decriptarea parțială | `closed`, după publicarea agregatului |
| Anularea | `open` sau `closed`, cu motiv; finală |
| Rezultatul | publicat automat după ultima decriptare necesară (toți sau t din n); starea devine `tallied` |

Politica de revot e o setare a scrutinului: implicit **un singur vot per credential**, sau „ultimul vot contează” (§5.7.1).

Serializarea: votul, deschiderea, închiderea și modificarea listei blochează exclusiv rândul scrutinului (`FOR UPDATE`); înregistrarea îl blochează partajat (`FOR SHARE`), deci înregistrările unor persoane diferite merg în paralel. Sub blocare, votul face 4 drumuri până la bază (blocarea, o singură citire pentru înregistrat / a votat / ultima intrare, inserarea, COMMIT), ceea ce contează cu o bază la distanță (Supabase, §10.2).

Răspunsurile au antetele de securitate puse de `helmet` (HSTS, `nosniff`, `X-Frame-Options`, `Referrer-Policy`, fără `X-Powered-By`).

---

## 8. Modelul de amenințare și cum e acoperit

| Amenințare | Măsură implementată | Unde se vede |
| --- | --- | --- |
| Serverul modifică sau șterge buletine | lanț de hash-uri, trigger append-only, hash publicat independent, cod de urmărire | e2e „administrator rău-intenționat”, demonstrația 5 |
| Vot invalid (2 voturi, vot negativ) | dovezi ZK verificate de server și de verificator | `ballot.test.ts`, e2e |
| Rezultat falsificat | agregat recalculabil, dovezi de decriptare | `verifier.test.ts` („rezultat falsificat”) |
| Un trustee decriptează un vot individual | cheie n-din-n sau t-din-n; CLI-ul verifică agregatul înainte să decripteze | `trustee.ts`, `dkg.ts`, `tools/trustee` |
| Un trustee își pierde cheia sau lipsește | pragul t-din-n (opțional) | `dkg.test.ts`, `advanced.e2e`, `cli.e2e` |
| Un trustee trimite o parte greșită la generarea cheii | verificarea față de angajamentele Feldman, contestația publică | `dkg.test.ts`, `advanced.e2e` |
| Un trustee trimite o decriptare falsă | dovadă Chaum-Pedersen per Dᵢⱼ | e2e, `trustee.test.ts` |
| Furtul bazei expune CNP-uri | HMAC cu cheie în afara bazei | e2e „CNP-urile nu apar”, demonstrația 1 |
| Buletin fals (MRZ printat) | nivel „optic” marcat separat; NFC cu Passive Authentication | e2e NFC (DG1 modificat, CSCA străin, semnătură alterată) |
| Cip clonat | Active Authentication (DG15, semnătura cipului verificată de server; la scrutinele „doar NFC”, peste provocarea serverului, de unică folosință) și Chip Authentication (DG14, făcută de telefon) | `nfc/chip-auth.ts`, modulul NFC, `active-auth.e2e`; de confirmat ce oferă CEI-ul real; certificatele CSCA ale României sunt incluse (`apps/backend/csca/`) |
| Document Signer compromis (revocat de stat) | CRL-ul emitentului în Passive Authentication (`PA_DSC_REVOKED`); `npm run crl` | `crl.test.ts`, `election-flow.e2e` |
| Reutilizarea unei dovezi sau a unui buletin | Fiat-Shamir legat de scrutin și credential, semnătura credentialului | `ballot.test.ts`, e2e |
| Brute force pe autentificare | limitare de rată, comparații în timp constant | e2e „limitarea de rată”, demonstrația 4 |
| Aplicație compromisă criptează alt vot | provocarea Benaloh | `ballot.test.ts`, ecranul de audit |
| Ballot stuffing de către server | autoritatea de înregistrare separată semnează fiecare credential; urna refuză credentialele nesemnate, verificatorul le prinde | `advanced.e2e` („inserat direct în bază”), `contests.test.ts` |
| Buletin strecurat după închidere sau antedatat | serverul refuză votul în afara intervalului și închide singur la `closesAt`; verificatorul cere ore crescătoare și în interval | `interval.e2e`, `verifier.test.ts` („timpii primirii”) |
| Acțiuni anonime în comisie, observator care modifică | membri cu token propriu și rol, numele în jurnal, revocare | `commission.e2e` |
| Un singur membru (sau un token furat) închide, anulează sau șterge datele | sesiuni cu expirare; confirmarea dublă (alt membru aprobă) | `commission-security.e2e` |
| Trafic interceptat | HTTPS prin Caddy, HSTS (`helmet`) | Compose verificat cap-coadă |
| Fișierul de cheie al unui trustee furat | criptat cu parolă (scrypt + AES-256-GCM), opțional | `cli.e2e` |
| Înlocuirea credentialului altcuiva prin re-înregistrare | doar înainte de vot, nu sub nivelul de încredere existent, vizibilă în jurnal; la nivelul optic, riscul rămâne pentru cine are datele MRZ ale persoanei | `election-flow.e2e`; acoperire **parțială** |
| Toți trustees se înțeleg să decripteze un buletin | nicio măsură tehnică: trustees din tabere diferite | presupunere: cel puțin un trustee onest |
| Constrângere, cumpărarea voturilor | revotul („ultimul vot contează”), opțional | limitare parțial asumată |

---

## 9. Demonstrațiile de atac

Toate rulează pe sistemul propriu, cu CNP-uri fictive valide ca format.

```bash
npm run build -w @evoting/attacks
npm run cnp -w @evoting/attacks            # 1. SHA-256 vs HMAC pe CNP
npm run deterministic -w @evoting/attacks  # 2. ghicirea votului: RSA „de manual” vs ElGamal
npm run bsgs -w @evoting/attacks           # 3. baby-step giant-step vs căutarea cheii
node demos/attacks/dist/api-bruteforce.js --api http://localhost:3000   # 4. cu RATE_LIMIT=on
DATABASE_URL=... node demos/attacks/dist/tamper-board.js --election <ID> --seq 42   # 5.
```

Rezultate obținute la rulare:

| Demonstrație | Rezultat |
| --- | --- |
| 1. CNP | SHA-256: CNP găsit după 18.909 încercări în 68 ms (≈ 278.000 hash-uri/s). HMAC fără cheie: 0 potriviri. |
| 2. Vot ghicit | RSA fără padding: votul aflat prin comparație. ElGamal: 0 potriviri, fiecare criptare e diferită. |
| 3. BSGS vs cheie | Totaluri până la 1.000.000 aflate în ≤ 260 ms. Căutarea naivă a cheii: ~10⁶³ ani. |
| 4. API | Primele 30 de cereri primesc 401, următoarele 429. |
| 5. Board modificat | Verificatorul arată buletinul #42 la lanț, semnătură, dovezi și agregat; după restaurare, trece din nou. |

---

## 10. Teste și evaluare

### 10.1 Teste automate (`npm test`)

| Suită | Teste | Ce acoperă |
| --- | --- | --- |
| `packages/crypto` | 86 | `protocol-v2` (10: codificarea cu lungimi, pseudonimul, angajamentele cheilor, jurnalul cu lanț, marca de timp în verificator, toleranța ceasurilor, scrutinul în configurare), `encoding`, `elgamal`, `ballot` (15, și semnăturile stricte, cheile cu componentă de ordin mic), `trustee`, `verifier` (19, și buletinul vechi pus din nou la revot), `parallel` (10, și `checkBallot`), `dkg` (7: părți, contestații, oricare t din n, Lagrange), `contests` (9: scrutine multiple, revot, autoritatea de înregistrare) |
| `packages/api` | 71 | `http` (2: timeout-ul, codul stabil al erorilor), `final-check` (1), `version` (2: compatibilitatea aplicației), `result-export` (3: JSON, CSV, `/health` integrat), `chip` (5: și provocarea pentru Active Authentication, DG15 lipsă), `keyfile` (5: fișierul de cheie v3 cu AAD, ceremonia automată), `timestamp` (5: RFC 3161, un răspuns real FreeTSA), `audited-ballot` (2), `privacy` (2), `format` (și amprenta de culoare), `mock` (19: și cine a votat electronic, cvorumul, anularea, scrutinele multiple, revotul, t-din-n, autoritatea, datele păstrate între porniri, înscrierea deschisă, votul numărat la cerere), `chip` (4: rezultatul Chip Authentication și Active Authentication), `benchmark` (3), `cnp` (5), `mrz`, `dg1` |
| `apps/backend` | 99 | Fără bază (31): `crl` (6: CRL-urile în Passive Authentication, descărcarea cu cache), `health` (3: și versiunile), `pg-options` (7, și certificatul Supabase), `chip-auth` (4: Active Authentication, ECDSA și RSA ISO 9796-2), `config` (5: setările obligatorii în producție, PKI-ul de test refuzat în producție), `schema-sql`, `health`, `backup` (2), `master-list` (2). Pe PostgreSQL real (68): verificatorul independent în Python pe un scrutin complet (1), sesiunile comisiei și confirmarea dublă (3), Active Authentication cu provocarea serverului (5), fluxul complet (18, și DSC-ul revocat, exportul, `/health`), marca de timp RFC 3161 și jurnalul append-only, buletinele auditate, pseudonimul și ștergerea datelor de identitate, intervalul, comisia (și cvorumul, anularea, cine a votat electronic), baza „ca în producție”, limitarea de rată (și contoarele comune instanțelor, `RATE_LIMIT=off`), CLI-urile (și t-din-n), `advanced` (6: scrutine multiple, revot, t-din-n cu contestație, autoritatea de înregistrare, roluri separate, fire și flux NDJSON) |

| `apps/web` | 34 | Vitest + `resilience` (2: „Confidențialitate”, ErrorBoundary); + jsdom + Testing Library: `security-headers` (3: antetele de securitate, aceleași în nginx și Caddy, pagina fără scripturi scrise în ea), `public` (13, și auditul după cod, și revotul în căutarea după cod, și pagina de start pe etape, tab-urile WAI-ARIA în adresă, urna sigilată, ștampila „VERIFICAT”, verdictul pe un scrutin încă deschis), `commission` (13, și intrarea în panou, formularul cu scrutine multiple, revot și prag, modificarea care le păstrează, anularea, membrii cu revocarea confirmată) |
| `tools/verifier-python` | 40 | unittest: toți vectorii de test (primitivele cu RFC 9496 și RFC 8032, codificările, dovezile, DKG, fișierul de cheie, mărcile de timp FreeTSA și de test, cele 2 scrutine și cele 30 de variante, pas cu pas ca verificatorul în TypeScript) și linia de comandă (codurile 0/1/2, JSON, NDJSON, `--head`, Benaloh) |
| `apps/mobile` | 33 | jest-expo + React Native Testing Library: ștergerea profilului pe toate serverele, seiful cheilor și FLAG_SECURE, verificarea finală automată, răspunsul pierdut și „Reîncearcă”, actualizarea, „Confidențialitate”, acțiunea următoare după stare, profilul din buletin și înscrierea dintr-o atingere, adresa serverului, gruparea scrutinelor, erorile pe înțeles, scrutinele multiple, ștampila pe buletin, aspectul (zi și noapte), verificarea alegerii, „Ce primește serverul” și „Ai votat!”, participarea cu cvorumul, rezultatul, `useAsync`, amintirile |

Pe lângă acestea, verificări manuale:

- **Site:** testat cu Playwright, contra backend-ului real și în mod simulat; pe 18 nov., din nou cap-coadă în Chrome (comisie, membri și roluri, import, trustees cu CLI-ul, vot, închidere cu confirmare, decriptare, verificare pe unul și pe 16 fire, Benaloh).
- **Aplicația mobilă** (pe lângă cele 23 de teste automate):
  - verificarea de tipuri;
  - bundle-ul Android compilat în bytecode Hermes;
  - fluxul complet al alegătorului, testat cu Playwright pe build-ul web (scanare MRZ de test, înregistrare, criptare, Benaloh, trimitere, verificare, persistența sesiunii).

### 10.2 Performanță (simulatorul)

**Validarea pe server pe mai multe nuclee** (3 dec., `BALLOT_WORKERS`, 400 de alegători, concurență 16, i7-10700F, `docs/evaluare/scalare-validare-03-dec.json`): 17,8 → 35,0 buletine/s; votul dus-întors, mediana 487 → 98 ms, p95 572 → 290 ms.

**Pe telefonul real** (3 dec., ecranul „Măsurători”, Samsung SM-S948B, buletin cu 4 opțiuni, 50 de repetări, `docs/evaluare/telefon-03-dec.json`): criptarea cu dovezi și semnătură, mediana 200 ms (p95 216 ms, maxim 410 ms); verificarea buletinului 291 ms; auditul Benaloh 29 ms; buletinul are 2.189 de octeți.


Comanda pentru reproducere:

```bash
RATE_LIMIT=off npm run dev -w @evoting/backend
npx evoting-simulate --admin-token <TOKEN> --voters 1000 --nfc 0.2 --pki apps/backend/pki --report raport.json
```

Toate măsurătorile sunt pe un singur calculator, unde clientul, serverul și PostgreSQL împart același CPU. 3 candidați, 3 trustees, 8 alegători în paralel. Rapoartele complete sunt în `docs/evaluare/`.

| Metrică | 100 de alegători | 1.000 de alegători | 10.000 de alegători |
| --- | --- | --- | --- |
| Criptare + dovezi per buletin (client, Node) | 20,8 ms | 19,2 ms | 19,5 ms |
| Trimitere + validare (dus-întors, sub încărcare) | 218 ms | 209 ms | 230 ms |
| Buletine pe secundă | 17,4 | 19,5 | 19,0 |
| Închidere (calculul agregatului) | 115 ms | 718 ms | 7,8 s |
| Decriptare parțială per trustee | 16 ms | 13 ms | 13 ms |
| Verificare publică completă | 2,5 s | 25,8 s | 239 s (4 min) |
| Verificare per buletin | 24,9 ms | 25,8 ms | 23,9 ms |
| Rezultat = voturile simulate | da | da | da |

**Interpretare:**

- Verificarea publică și închiderea cresc liniar cu numărul de buletine: ~24 ms per buletin la verificare, iar agregatul pentru 10.000 de buletine (30.000 de criptotexte decodate și adunate) se calculează în 7,8 s. Decriptarea parțială nu depinde de numărul de buletine (~13 ms per trustee), pentru că se aplică doar celor 3 criptotexte agregate.
- Validarea unui buletin pe server (semnătură + dovezi) durează ~25 ms de CPU. Un singur proces Node validează deci ~40 de buletine pe secundă. Pentru alegerile unei facultăți e suficient: 10.000 de voturi într-o zi înseamnă sub 0,2 voturi pe secundă în medie.
- Timpul de criptare de pe un telefon Android real e o metrică din plan care rămâne de măsurat pe dispozitiv. În browser, pe build-ul web al aplicației, criptarea a durat ~9 ms.
- **Verificarea în paralel** (18 nov.): semnăturile, dovezile și agregatul se împart pe toate nucleele (`evoting-verify --workers N`, Web Workers pe site). Pe 1.000 de buletine, pe un PC cu 8 nuclee fizice (16 logice): ~30 s pe un fir, ~6 s pe 16 fire (de ~5 ori mai rapid), cu raport identic (`docs/evaluare/verificare-paralela-18-nov.json`; tabelul complet în `GHID-COMPLET.md`, Partea 12).

**Cu baza pe Supabase** (2 decembrie; serverul pe PC, baza în eu-west-1, planul gratuit; 40 de alegători, câte 4 deodată; `docs/evaluare/supabase-02-dec.json`): fiecare drum până la bază ia ~55 ms, deci contează câte drumuri face votul cât timp scrutinul e blocat. După reducerea lor de la 6 la 4 și blocarea partajată la înregistrare: **1,53 → 2,71 buletine/s**, trimiterea 873 → 555 ms, înregistrarea 1.123 → 416 ms; rezultatul exact și verificatorul trecut, ambele dăți.

**Remăsurat pe 18 noiembrie**, pe codul final (interval aplicat, provocări în bază, ora luată după blocare), cu 1.000 de alegători, pe un PC cu Windows și PostgreSQL în Docker Desktop (`docs/evaluare/simulare-1000-18-nov.json`): rezultatul a fost exact, iar verificatorul, inclusiv verificarea orelor, a trecut cu 8 alegători în paralel. Timpii au fost cu 25–30% mai mari la toate metricile (criptare 24,1 ms, trimitere 270 ms, 14,3 buletine/s, verificare 32,9 ms per buletin), inclusiv la cele care rulează doar local (criptarea, verificarea), deci diferența vine de la calculator, nu de la modificări.

---

## 11. Limitări și ce rămâne de făcut

Spus deschis, ce **nu** a putut fi verificat sau implementat aici:

1. **Modulele native Kotlin (NFC și OCR) nu au fost compilate** în acest mediu, pentru că nu există Android SDK.
   - Verificat: semnăturile API-ului JMRTD 0.8.9 (cu `javap` pe jar-ul oficial) și detectarea modulelor de autolinking-ul Expo.
   - Rămâne de făcut: `npx expo run:android` pe un calculator cu Android Studio și un test cu o CEI reală.
2. **Protecția anti-clonare** (15 dec., 17 dec.): Active Authentication e verificată de server (la scrutinele „doar NFC”, peste provocarea serverului, chiar la înscriere), Chip Authentication o face telefonul (serverul notează rezultatul și verifică DG14 în SOD). Ce protocoale oferă CEI-ul se confirmă la prima citire cu APK-ul nou.
3. **Certificatele CSCA ale României** sunt incluse din 3 dec. (`apps/backend/csca/`, luate din lista publică BSI, cu semnătura verificată); lista trebuie reîmprospătată când apare un CSCA nou.
4. **Pozițiile CNP-ului în MRZ** urmează structura cunoscută a buletinului vechi; pentru CEI sunt o presupunere. Parserul acceptă doar CNP-uri valide și consistente cu data nașterii, dar trebuie confirmat pe documente reale.
5. **Motorul OCR** e ML Kit (alternativa din plan), nu Tesseract.
6. **Cheia de credential** stă în SecureStore, criptată cu o cheie din Android Keystore. Nu e o cheie Ed25519 nativă a Keystore-ului: Ed25519 e suportat în Keystore abia din Android 13, iar semnarea se face în JavaScript. Cu blocarea pornită, cheia secretă e în plus sigilată (RSA-OAEP) cu o cheie din Keystore folosibilă doar la 120 s după deblocare (modulul `EvotingSecurity`), deci se deschide în memorie doar la vot.
7. **Docker Compose** a rulat cap-coadă pe 18 noiembrie 2026 (§3.5). Certificatul pentru `localhost` e unul local, emis de Caddy, deci browserul cere o confirmare.
8. **Pragul de decriptare:** implicit n-din-n; comisia poate alege t-din-n (Pedersen DKG, §5.2). Oricare t trustees împreună (la n-din-n, toți) ar putea decripta orice buletin: secretul presupune cel mult t − 1 trustees necinstiți.
9. **Ballot stuffing:** autoritatea de înregistrare e separată de urnă (§5.7.1); separarea reală cere ca ea să fie administrată de altcineva decât urna.
10. **Constrângerea și cumpărarea voturilor:** revotul („ultimul vot contează”) o îngreunează, ca în Estonia, dar nu o elimină.
11. **Securitate de producție:** codul criptografic are un audit intern și un al doilea verificator scris separat după specificație, dar nu e auditat independent, iar implementarea folosește BigInt în JavaScript, nu cod în timp constant la nivel de procesor. E potrivit pentru o lucrare de licență și un demo, nu pentru alegeri cu miză mare.
12. **Mai multe instanțe ale serverului:** provocările sunt în baza de date, iar sesiunile funcționează dacă toate instanțele au același `SESSION_SECRET`, dar contoarele limitării de rată sunt în memoria fiecărei instanțe.
13. **Nivelul optic și re-înregistrarea:** cine are datele MRZ ale unei persoane îi poate înlocui credentialul înainte ca aceasta să voteze (vizibil în jurnal); setarea „doar NFC” elimină riscul.
14. **Pachetul de audit** se poate descărca și în flux (NDJSON, `audit-bundle/stream`), dar verificatorul îl ține tot în memorie (~22 MB la 10.000 de buletine).

Starea fiecărui punct din analiza de pe 16 noiembrie (ce s-a rezolvat, ce rămâne) e în [ANALIZA.md, secțiunea 5](ANALIZA.md#5-ce-s-a-rezolvat-după-analiză-1718-noiembrie).

---

## 12. Comparație cu Helios și Belenios

| Criteriu | Helios | Belenios | Acest proiect |
| --- | --- | --- | --- |
| Numărare homomorfă | Da | Da | Da |
| Dovezi ZK de validitate | Da | Da | Da |
| Protecție împotriva ballot stuffing de către server | Nu | Da (credentiale separate) | Da (autoritate de înregistrare separată) |
| Trustees t-din-n | Nu (n-din-n) | Da | Da (opțional) |
| Revot („ultimul vot contează”) | Da | Da | Da (opțional) |
| Verificarea identității cu act național | Nu | Nu | Da (OCR + NFC) |
| Protecția CNP-ului | Nu se aplică | Nu se aplică | HMAC |

Detaliile despre Helios și Belenios trebuie verificate în documentația lor oficială înainte de a fi trecute în lucrare.

---

## 13. Glosar

| Termen | Explicație |
| --- | --- |
| **Bulletin board** | Registrul public, append-only, cu toate buletinele criptate. |
| **CAN** | Card Access Number: 6 cifre tipărite pe CEI, folosite pentru PACE. |
| **CEI** | Cartea electronică de identitate. |
| **Chaum-Pedersen** | Dovadă că două valori au același logaritm discret în baze diferite. |
| **Cod de urmărire** | Hash-ul intrării alegătorului de pe board. |
| **CSCA / DSC** | Certificatul rădăcină al statului emitent / certificatul care semnează SOD-ul. |
| **DG1 / SOD** | Grupul de date cu MRZ-ul / documentul cu hash-urile semnate. |
| **Fiat-Shamir** | Transformă o dovadă interactivă în una neinteractivă, cu provocarea calculată ca hash. |
| **HMAC** | Hash cu cheie secretă: fără cheie, amprenta nu se poate recalcula. |
| **MRZ** | Machine Readable Zone, rândurile cu „<<<” de pe act. |
| **PACE** | Protocolul care deschide canalul securizat cu cipul. |
| **Observator** | Membru al comisiei care vede tot (inclusiv jurnalul), dar nu poate schimba nimic. |
| **Passive Authentication** | Verificarea semnăturii statului pe datele cipului. |
| **Provocarea Benaloh** | Auditul unui buletin prin dezvăluirea numerelor aleatoare. |
| **Re-înregistrare** | Înlocuirea credentialului unei persoane care n-a votat încă, la același nivel de încredere sau mai mare. |
| **Trustee** | Deținătorul unei părți din cheia de decriptare. |
| **Vot alb** | Opțiunea „niciun candidat”, criptată ca oricare alta și afișată separat în rezultat. |
