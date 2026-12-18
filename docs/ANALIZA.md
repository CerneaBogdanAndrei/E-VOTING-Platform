# Analiza proiectului (16 noiembrie 2026, cu starea la 15 decembrie)

Starea aplicației după reorganizarea codului: ce e bun și merită păstrat, ce nu e bun sau lipsește, și un plan de dezvoltare pe etape. Scrisă pentru cine continuă dezvoltarea.

> **Actualizare 18 noiembrie:** după analiză a urmat o etapă de dezvoltare care a rezolvat o parte din puncte. Secțiunile 1–3 descriu starea de pe 16 noiembrie, ca punct de plecare; **ce s-a rezolvat și ce rămâne, punct cu punct, e în [secțiunea 5](#5-ce-s-a-rezolvat-după-analiză-1718-noiembrie)**. Explicația pe larg a fiecărei schimbări: [GHID-COMPLET.md, Partea 9](GHID-COMPLET.md#partea-9-ce-s-a-schimbat-în-ultima-etapă-16-nov--17-dec-2026).

## 1. Ce e bun

**Criptografia e corectă, într-un singur loc și bine testată.** `packages/crypto` implementează schema din plan (ElGamal exponențial pe ristretto255, dovezi Schnorr, Chaum-Pedersen și disjunctive 0/1, Fiat-Shamir cu contextul scrutinului și al credentialului, numărare homomorfă, decriptare n-din-n, board cu lanț de hash-uri). Aceeași bibliotecă rulează pe telefon, server, site și CLI, deci nu există două implementări care pot diferi. Cele 44 de teste acoperă fiecare fel de buletin trișat și 13 feluri de manipulare a board-ului.

**Verificatorul public e serios.** `verifyElection` reface fiecare pas și spune exact unde pică („buletinul #42”, „trustee-ul t2, candidatul B”). Trustee-ul îl rulează înainte să decripteze, deci un server rău-intenționat nu-l poate păcăli să decripteze un buletin individual. Testul e2e modifică board-ul direct în bază și verificatorul îl prinde.

**Protecțiile din server sunt gândite, nu cosmetice:** HMAC(CNP) cu cheia în afara bazei (testul caută CNP-urile în toate tabelele), token-urile trustees doar hash-uite, comparații în timp constant, sesiuni HMAC fără stare, provocare consumată la prima încercare, `SELECT … FOR UPDATE` pe scrutin plus constrângeri `UNIQUE` (testul trimite două voturi simultane), trigger append-only pe `ballots`, `audit-bundle` dintr-un singur instantaneu `REPEATABLE READ`, verificarea dovezilor în afara tranzacției, limitare de rată strictă pe rutele sensibile.

**Passive Authentication e reală**, nu simulată: SOD → CMS → LDSSecurityObject, hash-ul DG1, atributele semnate, semnătura DSC prin OpenSSL (inclusiv brainpool), lanțul până la CSCA și perioadele de valabilitate. PKI-ul de test permite testarea fără buletin real, iar modulul Kotlin a citit un CEI real (GHID-COMPLET.md, 9.59).

**Serverul integrat are aceleași reguli și aceeași criptografie** ca serverul, deci site-ul și aplicația se pot demonstra oriunde, iar testele lui trec prin verificatorul public.

**Testele sunt end-to-end adevărate:** 18 teste pornesc serverul real pe PostgreSQL și parcurg tot fluxul, inclusiv NFC cu cipuri de test, vot dublu simultan și un administrator care umblă în bază. CI-ul le rulează la fiecare push.

**Documentația e neobișnuit de completă** pentru un proiect de licență: teorie, pași, modelul de amenințare, demonstrații de atac cu rezultate, măsurători la 100/1.000/10.000 de alegători, plus ghidul de la zero.

**Structura e acum ușor de parcurs:** un folder per modul în backend, un fișier per componentă în web și mobil, comenzile CLI separate, CSS pe module, README în fiecare pachet, harta completă în `docs/GHID-COMPLET.md`, Partea 4.

## 2. Ce nu e bun sau lipsește

### 2.1 Funcțional (ce ar observa comisia sau alegătorul)

1. **Intervalul scrutinului e decorativ.** `opensAt` și `closesAt` se salvează și se afișează, dar nimic nu le aplică: votul se deschide și se închide doar manual, de comisie. Un alegător poate vota după `closesAt` dacă comisia nu a apăsat „Închide”. Fie se aplică automat (un job sau o verificare la fiecare cerere), fie se spune clar că sunt orientative.
2. **Lista de eligibili se poate importa doar în `draft`.** După deschidere nu se mai poate adăuga nimeni (un student înmatriculat târziu, un CSV greșit). Nu există nici ștergere din listă.
3. **Un scrutin nu se poate edita, anula sau șterge.** O greșeală la creare (un candidat scris greșit) înseamnă un scrutin nou și token-uri noi pentru trustees. Pentru `draft` ar trebui permise editarea și ștergerea.
4. **Comisia e un singur token static, fără utilizatori.** Nu se știe *cine* din comisie a apăsat „Închide votul”: jurnalul spune doar „comisie”. Nu există roluri (comisie vs. observator cu drept de citire a jurnalului).
5. **Politica de revot e „primul vot contează”**, implementată ca un vot per credential. E o decizie validă, dar nu e explicată alegătorului nicăieri înainte de trimitere, decât într-o propoziție pe ecranul de confirmare.
6. **Alegătorul nu are nicio cale de recuperare.** Dacă schimbă telefonul sau șterge aplicația după înregistrare, credentialul (cheia Ed25519) e pierdut și CNP-ul lui e deja „înregistrat”: nu mai poate vota. Lipsesc re-înregistrarea (cu invalidarea credentialului vechi, înainte de vot) și o explicație în aplicație.
7. **Nu există notificări sau mementouri**, nici în aplicație, nici pe email: alegătorul trebuie să știe singur când e deschis votul.
8. **Rezultatul nu arată nimic despre voturile „albe”**: schema cere exact un candidat ales (suma = 1), deci nu există vot alb sau abținere explicită. Pentru alegeri reale, de obicei trebuie o opțiune „niciunul”.
9. **Un singur scrutin per pagină, fără listă de alegeri multiple pe buletin** (de exemplu Consiliu și Senat în același tur). Fiecare e un scrutin separat, cu înregistrare separată.

### 2.2 Securitate și robustețe (ce ar observa un auditor)

10. **Ballot stuffing de către server rămâne posibil** (documentat în plan): serverul controlează și înregistrarea, deci poate inventa credentiale „înregistrate” și vota cu ele. Lista publică de înregistrări limitează, dar nu elimină riscul. Soluția din Belenios: o autoritate de înregistrare separată, care semnează lista de credentiale.
11. **Schema n-din-n:** dacă un trustee își pierde fișierul de cheie, rezultatul nu se mai poate decripta niciodată. Varianta t-din-n (Pedersen DKG sau Shamir) e extensia firească.
12. **Fișierul de cheie al trustee-ului e JSON în clar**, protejat doar de permisiunile sistemului de fișiere. Ar trebui criptat cu o parolă (de exemplu scrypt + AES-GCM).
13. **Starea în memorie a serverului** (provocările de autentificare, contoarele de limitare de rată, `sessionSecret` generat la pornire dacă lipsește) înseamnă că serverul **nu se poate rula în mai multe instanțe** și că o repornire invalidează sesiunile și provocările în curs. Pentru o facultate, o instanță e suficientă, dar trebuie spus explicit; altfel, Redis sau tabele în PostgreSQL.
14. **Conexiunea la bază cu `rejectUnauthorized: false`** când nu e dat `DATABASE_CA`: SSL-ul criptează, dar nu verifică identitatea serverului (posibil atac man-in-the-middle pe conexiunea la Supabase). Ar trebui ca CA-ul Supabase să fie inclus și verificarea să fie implicită.
15. **CORS implicit deschis** (`corsOrigins: true` dacă lipsește `CORS_ORIGINS`) și **fără antete de securitate** (`helmet`: CSP, HSTS etc.). Pentru producție trebuie închise.
16. **Nu există HTTPS în Docker Compose** și nici un reverse proxy; API-ul și site-ul merg pe HTTP simplu. Token-ul comisiei și sesiunile ar circula în clar.
17. **Nivelul „optic” (OCR) acceptă orice MRZ cu cifre de control corecte**, inclusiv unul printat. E documentat și marcat separat, dar comisia ar trebui să poată decide dacă îl acceptă (o setare per scrutin) sau să ceară NFC.
18. **Certificatul CSCA al României nu e inclus**, deci NFC-ul pe serverul real acceptă doar cipurile de test. Fără el, nivelul „criptografic” nu există în practică. Chip Authentication (anti-clonare) nu e implementată.
19. **Verificatorul nu verifică timpii:** `receivedAt` nu e comparat cu intervalul scrutinului și nici nu se cere să fie crescător. Un server ar putea antedata intrări.
20. **Codul criptografic nu e auditat independent** și BigInt-ul din JavaScript nu e în timp constant la nivel de procesor. Suficient pentru licență și demo, spus deschis în documentație.

### 2.3 Scalare

21. **`GET /elections/:id/board` și `audit-bundle` întorc tot board-ul într-un singur răspuns**, fără paginare. La 10.000 de buletine, pachetul de audit are ~22 MB; la 100.000 ar fi greu de încărcat în browser. Trebuie paginare pentru board și un format streaming (NDJSON) pentru verificator.
22. **Verificarea publică e liniară și pe un singur fir:** ~24 ms per buletin, deci 4 minute la 10.000. În browser e deja la limită. Soluții: Web Workers (câteva fire în paralel), verificarea agregată a semnăturilor Ed25519 (batch) sau un verificator nativ.
23. **Validarea unui buletin pe server ia ~25 ms de CPU** pe un singur proces Node: ~40 de buletine pe secundă. Suficient pentru o facultate, nu pentru un vârf de câteva mii de voturi pe minut. Worker threads sau mai multe procese ar rezolva.

### 2.4 Cod și proces

24. **`useAsync` și `format.ts` sunt duplicate** între web și mobil (identice). Un pachet `packages/ui-shared` (sau mutarea formatărilor pure în `@evoting/api`) le-ar unifica.
25. **Fără teste pentru interfețe:** site-ul și aplicația au fost testate manual cu Playwright, dar nimic nu rulează automat. Un smoke test Playwright pe site (creare scrutin → simulare → verificare) ar prinde regresii la refactorizări ca aceasta.
26. **Fără teste pentru CLI-uri** (`trustee`, `verifier`, `simulator`); testele e2e acoperă logica lor doar indirect.
27. **Fără linter și formatter unitar:** doar web-ul are `oxlint`; restul n-are nici prettier. Ar trebui `oxlint` + `prettier` la rădăcină și un pas în CI.
28. **Versiunile sunt fixate pe cea mai nouă ediție a bibliotecilor** (NestJS 12, React 19.2, Vite 8, TypeScript 6.0, Expo 57). Bine pentru noutate, dar merită `npm audit` în CI și un plan de actualizare.
29. **Instalarea aplicației mobile e separată** (`file:` deps, propriul `package-lock.json`) din cauza versiunii de React cerute de Expo. E documentat, dar e o capcană: o schimbare în `packages/api` cere `npm run build:packages` înainte ca aplicația să o vadă.
30. **Cvorumul (1/3 + 1)** e un număr fix în pagina comisiei, nu o setare a scrutinului.

## 3. Plan de dezvoltare propus

Ordinea ține cont de ce aduce cel mai mult pentru lucrare și pentru o demonstrație convingătoare, cu efort rezonabil.

### Etapa A: ce lipsește funcțional (1–2 săptămâni)

- Aplicarea intervalului: votul se poate trimite doar între `opensAt` și `closesAt`; comisia poate deschide mai devreme sau închide mai devreme, dar nu vota în afara lui. Afișarea unui ceas „se închide în …” în aplicație.
- Editarea și ștergerea scrutinelor în `draft`; adăugarea de eligibili și după deschidere (cu jurnal).
- Opțiunea „vot alb” ca un candidat special (nu schimbă criptografia: rămâne „exact una din n+1 opțiuni”).
- Re-înregistrarea înainte de vot (invalidează credentialul vechi; după vot, nu se mai poate).
- Cvorumul și politica de revot ca setări ale scrutinului, afișate alegătorului.
- Conturi pentru comisie (nume + parolă sau link magic), cu rol `comisie` și `observator`, și actorul real în jurnal.

### Etapa B: producție minimă (1 săptămână)

- HTTPS: Caddy sau nginx cu certificat în `docker-compose.yml`, `CORS_ORIGINS` obligatoriu, `helmet`.
- `DATABASE_CA` pentru Supabase și `rejectUnauthorized: true` implicit.
- `SESSION_SECRET` obligatoriu; provocările și limitarea de rată în PostgreSQL (sau Redis), ca serverul să poată rula în mai multe instanțe și să supraviețuiască repornirii.
- Paginarea board-ului și `audit-bundle` ca NDJSON streaming.
- Linter și prettier la rădăcină, `npm audit` și un smoke test Playwright în CI.

### Etapa C: criptografie și identitate (2–3 săptămâni, cel mai valoros pentru lucrare)

- **t-din-n** pentru trustees (Shamir peste chei ElGamal sau Pedersen DKG), ca pierderea unui trustee să nu blocheze rezultatul.
- **Fișierul de cheie criptat cu parolă** (scrypt + AES-GCM) și export/import.
- **Verificarea în paralel** în browser (Web Workers) și semnături Ed25519 verificate în lot.
- **Verificatorul verifică și timpii** (`receivedAt` crescător și în interval).
- **CSCA-ul României** în `CSCA_DIR` (de obținut de la MAI sau din ICAO PKD) și, opțional, Chip Authentication.
- O autoritate de înregistrare separată (ca în Belenios): un al doilea serviciu care semnează lista credentialelor, ca serverul să nu poată inventa alegători.

### Etapa D: calitate (continuu)

- Un pachet comun pentru `useAsync` și formatări.
- Teste pentru CLI-uri (cu serverul integrat) și pentru paginile principale.
- Măsurători pe un telefon Android real (criptarea, OCR-ul), cerute de plan.

## 4. Ce s-a schimbat la reorganizare (pe scurt)

Comportamentul nu s-a schimbat; toate exporturile publice ale pachetelor sunt aceleași. Detaliile sunt în [GHID-COMPLET.md, Partea 9](GHID-COMPLET.md). Pe lângă mutări:

- testele crypto au crescut de la 35 la 44 (JSON canonic cu `undefined`, hex invalid, opțiune în afara listei, forma buletinului, chei de trustee invalide, cheie secretă nepotrivită, vot dublu pe board, scrutin încă deschis, progresul verificatorului);
- testele api de la 11 la 16 (CNP cu format greșit, text fără MRZ, DG1 invalid, base64, uneltele de test);
- testele e2e de la 17 la 18 (`/health`);
- `docker-compose.yml` lasă `DATABASE_SSL` din `.env` (înainte era forțat `off`, deci Supabase nu putea fi folosit criptat din Compose);
- workflow-ul APK nu mai pornește de pe un branch vechi; `apps/web/.gitignore` nu mai are șablonul Vite; fișierele rămase din șablonul Expo (`LICENSE`, `.claude/`) au fost șterse;
- în `BallotsService.cast` a dispărut un `catch` redundant, iar `slug()` folosește intervalul Unicode scris explicit.

## 5. Ce s-a rezolvat după analiză (17 noiembrie – 15 decembrie)

Din cele 30 de puncte din secțiunea 2: **29 rezolvate, 1 parțial** (după runda din 15 decembrie; după cea din 3 decembrie: 25 rezolvate, 3 parțial, 2 rămase; la început: 14, 6 și 10). Parțial rămâne doar auditul criptografic (20): auditul intern e făcut, cel independent nu. Testele au crescut de la 78 la 93 (crypto 45, api 20, backend 28), apoi, la a doua verificare din 18–19 nov., la 125 (crypto 54, api 27, backend 33, site 11), în runda din 2 decembrie la 146 (crypto 56, api 29, backend 47, site 14), în runda din 3 decembrie la 193 (crypto 73, api 37, backend 60, site 16, aplicația mobilă 7), iar în seara aceleiași zile, cu aplicația refăcută ca produs (profil din buletin, blocare cu amprentă, serverul integrat cu datele păstrate), la 203 (api 41, site 17, aplicația mobilă 12), iar pe 4 decembrie, cu aspectul nou al aplicației, la 205 (aplicația mobilă 14), iar seara, cu tema întunecată și ștampila „VOTAT”, la 206 (aplicația mobilă 15), iar pe 6 decembrie, cu site-ul refăcut (tema întunecată, varianta de telefon, tab-urile în adresă) și bug-urile reparate, la 209 (site 20), iar seara, cu tema întunecată după Material Design și amprenta de culoare a hash-urilor, la 210 (api 42), iar pe 7 decembrie, cu panoul comisiei mai sigur (revocarea cu confirmare, „Copiază”, pragul reparat), la 212 (site 22), iar tot atunci, cu verificarea publică care nu mai spune „rezultatul e corect” înainte să existe un rezultat, la 214 (site 24), pe 12 decembrie, cu lista celor care au votat electronic, accesibilitatea și ecranul de eroare, la 225 (api 43, backend 61, site 25, aplicația mobilă 23), iar pe 15 decembrie, cu punctele rămase și auditul, la 242 (crypto 76, api 47, backend 71, site 25, aplicația mobilă 23), iar pe 16 decembrie, cu pregătirea versiunii 1.0 (semnarea APK-ului, antetele de securitate, Compose ca în producție), la 247 (backend 73, site 28), iar tot atunci, cu protocolul 2 (angajamentele cheilor, jurnalul cu lanț, marca de timp, auditul pe alt dispozitiv, pseudonimul CNP și ștergerea datelor de identitate), la 279 (crypto 84, api 61, backend 81, site 30, aplicația mobilă 23), iar pe 17 decembrie, cu sesiunile comisiei și confirmarea dublă, revocarea certificatelor (CRL), Active Authentication cu provocarea serverului și exportul rezultatelor, la 302 (api 66, backend 97, site 31, aplicația mobilă 24), iar tot atunci, cu ștergerea completă a profilului, cheile de vot legate de deblocare, verificarea finală automată, timeout-ul, actualizarea, confidențialitatea și R8, la 318 (api 71, site 33, aplicația mobilă 33), iar pe 18 decembrie, cu specificația, vectorii de test și verificatorul independent în Python, la 319 (backend 98, cu testul cap-coadă al verificatorului în Python), plus 39 de teste Python ale verificatorului independent, iar la verificarea finală a versiunii 1.0.0 (toleranța ceasurilor la marca de timp, `RATE_LIMIT=off`), la 321 (crypto 85, backend 99), plus 40 în Python, iar după a doua verificare în Chrome (scrutinul în configurare, numeralele, revotul în căutare, procesul-verbal), la **323** (crypto 86, site 34), plus **40** în Python.

| # | Punctul | Starea | Ce s-a făcut / ce lipsește |
| --- | --- | --- | --- |
| 1 | Intervalul decorativ | rezolvat | Votul e refuzat înainte de `opensAt` și după `closesAt`; serverul închide singur la `closesAt` (`AutoCloseService`, la fiecare minut); deschiderea e refuzată dacă data închiderii a trecut; site-ul și aplicația arată cât mai e. |
| 2 | Eligibili doar în `draft`, fără ștergere | rezolvat | Importul merge și cu votul deschis. Scoaterea din listă (18 nov.): `POST /elections/:id/eligible/remove`, în configurare sau cu votul deschis; înregistrarea celor care n-au votat se șterge și ea, cine a votat rămâne; în jurnal doar numerele. |
| 3 | Scrutinul nu se poate edita sau șterge | rezolvat | `PATCH` și `DELETE /elections/:id`, în `draft` (titlu, interval, candidați, vot alb); trustees rămân. Din 3 dec. și anularea: `POST /elections/:id/cancel`, cu votul deschis sau închis, cu motiv public; starea `cancelled` e finală (trigger), board-ul rămâne verificabil. |
| 4 | Comisia e un singur token | rezolvat | Membri cu nume, rol (`comisie` / `observator`) și token propriu (doar SHA-256 pe server), revocare; actorul din jurnal e `comisie:<nume>`. `ADMIN_TOKEN` rămâne rădăcina. |
| 5 | Politica de revot neexplicată | rezolvat | Setare per scrutin (3 dec.): „primul vot contează” (implicit) sau „ultimul vot contează” (`allow_revote`, ca în Estonia, împotriva constrângerii). Se numără ultimul buletin al fiecărui credential; serverul, baza (`ballots.round` + trigger) și verificatorul aplică aceeași regulă; aplicația arată „Votează din nou” și votul înlocuit. |
| 6 | Fără recuperare după schimbarea telefonului | rezolvat | Re-înregistrare înainte de vot: credentialul vechi și provocările lui se șterg; nu după vot și nu cu un nivel de încredere mai mic (OCR peste NFC). |
| 7 | Fără notificări | rezolvat | Amintiri locale (3 dec., `expo-notifications`): la deschidere și cu o oră înainte de închidere, programate pe telefon, fără server și fără push; anulate după vot. |
| 8 | Fără vot alb | rezolvat | Un candidat special (`kind = 'blank'`), ultimul; criptografia neschimbată; afișat separat în rezultat. |
| 9 | Un singur scrutin per buletin | rezolvat | Tabela `contests` (3 dec.): mai multe scrutine pe același buletin, o singură înregistrare și un singur vot, câte o alegere în fiecare; dovada sumei e câte una per scrutin (`proofs.sums`); buletinele cu un singur scrutin rămân identice. |
| 10 | Ballot stuffing de către server | rezolvat | Autoritatea de înregistrare separată (3 dec.): semnează Ed25519 fiecare credential (`REGISTRAR_SECRET_KEY`); urna (`EVOTING_ROLE=ballot-box`) are doar cheia publică și refuză credentialele nesemnate; verificatorul public cere semnătura. În Compose rulează în container separat, Caddy îi trimite rutele de înregistrare. |
| 11 | Schema n-din-n | rezolvat | t-din-n (3 dec.): generare distribuită a cheii (Pedersen, angajamente Feldman, părți criptate cu cheie Diffie-Hellman), contestații verificabile public, decriptare cu oricare t trustees, combinată prin interpolare Lagrange; CLI-ul `share`/`confirm`; verificatorul refă tot. |
| 12 | Fișierul de cheie în clar | rezolvat | `keygen --encrypt` / `--password`: scrypt + AES-256-GCM; `decrypt` cere parola. |
| 13 | Starea în memorie | rezolvat | Provocările sunt în tabela `auth_challenges`. Contoarele limitării stricte de rată (rutele `@Sensitive()`: comisia, autentificarea, înregistrarea, trustees) sunt în tabela `rate_limits` (15 dec., migrarea 011), cu o singură instrucțiune atomică pe cerere, deci sunt comune instanțelor și rămân după repornire. Limita generală (600/minut) rămâne în memorie, intenționat, ca să nu adauge un drum până la bază la fiecare cerere. În producție, `SESSION_SECRET` e obligatoriu (serverul nu pornește fără el). Teste: două instanțe împart limita, blocarea rămâne după repornire. |
| 14 | `rejectUnauthorized: false` fără `DATABASE_CA` | rezolvat | CA-ul public al Supabase e în proiect (`apps/backend/certs/`), iar conexiunea la Supabase verifică singură certificatul și numele (verify-full); `DATABASE_CA` acceptă și calea unui fișier; `off` doar explicit, cu avertisment. |
| 15 | CORS deschis, fără antete de securitate | rezolvat | `helmet` (HSTS, nosniff, X-Frame-Options etc.); în producție, `CORS_ORIGINS` e obligatoriu (din 15 dec.; înainte doar un avertisment); Compose restrânge CORS la originile site-ului. |
| 16 | Fără HTTPS în Compose | rezolvat | Caddy (`infra/Caddyfile`): `https://localhost`, API la `/api`, certificat local sau Let's Encrypt; `TRUST_PROXY`. Verificat cap-coadă pe 18 nov. |
| 17 | Nivelul optic fără setare per scrutin | rezolvat | Setarea „doar NFC” (19 nov.): `elections.require_nfc` (migrarea 004), bifa din formular, OCR-ul refuzat cu 403, setarea publică (API, site, procesul-verbal); aplicația mobilă nu mai oferă scanarea. |
| 18 | CSCA România, Chip Authentication | rezolvat (de confirmat pe CEI) | Certificatele CSCA ale României (3 dec.), din lista publică a Germaniei (BSI), cu semnătura listei verificată (`npm run csca`), în `apps/backend/csca/`. Protecția anti-clonare (15 dec.): după DG1 și SOD, aplicația face **Active Authentication** dacă cipul are DG15 (cipul semnează o provocare, serverul verifică semnătura ECDSA sau RSA ISO 9796-2, cu cheia din DG15 verificată în SOD; o semnătură greșită oprește înscrierea) și **Chip Authentication** dacă are DG14 (cheile canalului schimbate cu cheia cipului, apoi o citire comparată; serverul verifică DG14 în SOD și notează rezultatul). Limite: Chip Authentication e făcută de telefon, iar provocarea pentru Active Authentication o alege telefonul la citire. Ce oferă CEI-ul se vede în aplicație („Detalii tehnice despre cip”), la prima citire cu APK-ul nou. |
| 19 | Verificatorul nu verifică timpii | rezolvat | Ore valide, crescătoare și în `[opensAt, closesAt]`. Serverul ia ora după blocarea board-ului (reparat pe 18 nov.). |
| 20 | Cod criptografic neauditat | parțial | Audit intern (15 dec.), în `docs/AUDIT-CRIPTOGRAFIC.md`: biblioteca citită integral față de standarde, atacurile cunoscute din Helios și Belenios căutate pe rând. Trei reparații, fiecare cu test: un buletin vechi pus din nou în registru la revot e acum prins de verificatorul public și refuzat de server; semnăturile Ed25519 se verifică strict (RFC 8032); cheile de credential trebuie să fie în subgrupul de ordin prim. Alte cinci observații sunt documentate, cu motivul. Pe 18 dec.: specificația protocolului (`docs/SPECIFICATIE.md`), vectorii de test și un al doilea verificator, în Python, scris doar după specificație, care dă aceleași rezultate pe toți vectorii și pe un scrutin real din CI. Rămâne un audit independent. |
| 21 | Board și audit-bundle fără paginare | rezolvat | `GET /elections/:id/board/page`, folosit de site; pachetul de audit și în flux (3 dec.): `GET /elections/:id/audit-bundle/stream` (NDJSON, citit din bază în bucăți, fără tot board-ul în memorie), folosit de `evoting-verify`. |
| 22 | Verificare liniară, pe un fir | rezolvat | Semnăturile, dovezile și agregatul se verifică pe bucăți, pe toate nucleele: `worker_threads` (`evoting-verify --workers N`, CLI-ul trustee, simulatorul) și Web Workers (site). Raport identic cu cel pe un fir. 1.000 de buletine: ~30 s → ~6 s pe 16 nuclee logice (×4,9; i7-10700F, 8 nuclee fizice) (`docs/evaluare/verificare-paralela-18-nov.json`). Semnăturile în lot rămân. |
| 23 | ~25 ms de validare per buletin pe server | rezolvat | `BALLOT_WORKERS` (3 dec.): semnătura și dovezile se verifică pe `worker_threads`; pe 16 nuclee, 17,8 → 35 de buletine/s, votul dus-întors la mediană 487 → 98 ms (`docs/evaluare/scalare-validare-03-dec.json`). Semnăturile în lot rămân o optimizare posibilă. |
| 24 | `useAsync` și `format.ts` duplicate | rezolvat | Formatările în `packages/api/src/format.ts`; `useAsync` o singură dată, în `packages/api/src/use-async.ts` (`createUseAsync(React)`), construit de site și de aplicație cu React-ul fiecăruia. |
| 25 | Fără teste pentru interfețe | rezolvat | Site-ul: 16 teste (Vitest, jsdom, Testing Library); aplicația mobilă: 7 teste (jest-expo, React Native Testing Library, 3 dec.); toate pe serverul integrat și rulate de CI. |
| 26 | Fără teste pentru CLI-uri | rezolvat | `cli.e2e.test.ts` rulează `evoting-trustee` și `evoting-verify` ca procese separate (simulatorul nu are test propriu). |
| 27 | Fără linter și formatter unitar | rezolvat | `oxlint` și `prettier` la rădăcină; CI rulează `lint` și `format:check`. |
| 28 | Versiuni foarte noi, fără `npm audit` | rezolvat | `npm run audit:check` (`scripts/audit-check.mjs`) rulează în CI pe proiect și pe aplicația mobilă și **pică** la orice problemă gravă din dependențele de producție. Pe 15 dec. s-au actualizat `cross-spawn` (critică), `node-forge`, `ws`, `terser`, `zod`. Rămân două excepții scrise, cu motiv și dată-limită (31 martie 2027), reparate doar în Expo SDK 58: `decode-uri-component` din `expo-router` și `zod` din `@expo/cli` (unealta de build). Planul de actualizare e mai jos. |
| 29 | Instalarea separată a aplicației mobile | rezolvat | Expo Go nu se mai folosește (15 dec.). Aplicația se încearcă doar ca APK, construit de GitHub la fiecare schimbare (care construiește întâi pachetele comune) și publicat în Release-ul `apk`. Local, `npm test` și `npm run typecheck` din `apps/mobile` construiesc singure pachetele comune, deci capcana „pachete neconstruite” a dispărut. Instalarea rămâne separată intenționat: Expo cere versiunea lui de React. |
| 30 | Cvorumul fix | rezolvat | Setare per scrutin (3 dec.): fără cvorum, 1/3, 1/2 sau 2/3 din eligibili, plus unu; comparat cu alegătorii care au votat; afișat în panou, pe pagina publică și în procesul-verbal („atins / neatins”). |

Pe lângă acestea, la verificarea finală (18 nov.) s-au reparat două probleme: ora primirii putea ieși în ordine inversă la voturi simultane (acum se ia după blocarea board-ului; două teste noi) și verificarea de sănătate a containerului backend chema `localhost` (IPv6 în container) și marca serverul „unhealthy”; acum cheamă `127.0.0.1`.

**A doua verificare (18 nov., seara).** Codul a fost recitit integral, testele rulate pe PostgreSQL și site-ul folosit cap-coadă în Chrome (comisie, membri, trustees cu CLI-ul, vot, închidere, decriptare, verificare). Reparate: o alarmă falsă „conținut modificat” în căutarea de pe board după editarea câmpului; o acuzație falsă la auditul Benaloh cu date incomplete (acum avertisment, codul 2 în CLI); confirmare la „Închide votul”; CLI-urile care se prăbușeau pe Windows la `process.exit()` după `fetch` (cod de ieșire greșit); `format:check` picat local pe Windows din cauza CRLF (`.gitattributes` cere LF); `sslmode=disable` ignorat; erorile ascunse de închiderea automată; cheile Ed25519 de ordin mic acceptate ca credential; o intrare malformată care oprea verificatorul; acordul numeralelor în română. Apoi: scoaterea din lista de eligibili (punctul 2) și token-urile trustees păstrate în tab până la confirmare (nu se mai pierd la navigare). Pe 19 nov.: testele automate ale site-ului (punctul 25), scrutinul „doar NFC” (punctul 17), procesul-verbal de tipărit și zecimalele cu virgulă. Detalii în `GHID-COMPLET.md`, 9.15–9.24.

**Runda din 2 decembrie: baza pe Supabase.** Firebase a fost exclus: Firestore nu e SQL (fără `UNIQUE`, chei străine, blocări, trigger-e, pe care se sprijină integritatea votului), iar PostgreSQL-ul din Firebase e gratuit doar 90 de zile. Baza e acum pe Supabase (eu-west-1, plan gratuit), creată din `apps/backend/sql/schema.sql` (toată schema într-un script, generat din migrări și verificat de teste), cu Security Advisor fără avertismente și API-ul public blocat de RLS (verificat cu cheia publică). Reparate: serverul se oprea dacă pica o conexiune la bază (eveniment `error` neascultat pe bazin și pe tranzacție); lock-ul de sesiune al migrărilor, nesigur prin pooler-ul Supabase (acum lock de tranzacție); „Modifică scrutinul” pierdea bifa „doar NFC”; panoul comisiei reverifica token-ul la fiecare pagină (pe ruta cu limită strictă) și deloga la orice eroare de rețea; verificatorul arunca excepție la un scrutin fără trustees și nu observa opțiuni inventate sau dublate în rezultat; procesul-verbal fără an; cardul verde pe mobil la o verificare picată; Compose fără `DATABASE_CA`. Adăugate: migrarea `005_append_only.sql` (`TRUNCATE` oprit pe board; rezultatul și decriptările append-only), `/health` cu baza (503), recuperarea chitanței după credential (`GET /elections/:id/board/credential/:cheie`, `recoverReceipt`), `DATABASE_PASSWORD` și `DATABASE_POOL_MAX`, votul cu 4 drumuri până la bază sub blocare în loc de 6 și înregistrarea cu blocare partajată (pe Supabase: 1,53 → 2,71 buletine/s, înregistrarea 1.123 → 416 ms; `docs/evaluare/supabase-02-dec.json`). Detalii în `GHID-COMPLET.md`, 9.25–9.28.

**Runda din 3 decembrie: lista celor 16 îmbunătățiri.** Cvorumul ca setare (30), anularea unui scrutin, mai multe scrutine pe același buletin (9), revotul ca setare (5), trustees t-din-n (11), autoritatea de înregistrare separată (10), certificatul Supabase verificat (14), certificatele CSCA ale României (18), validarea voturilor pe mai multe nuclee (23) și pachetul de audit în flux (21), ecranul de măsurători pe telefon, notificările locale (7), testele aplicației mobile (25) și `useAsync` comun (24), diagramele Mermaid (`docs/DIAGRAME.md`), copia de siguranță a bazei (`npm run backup`) și react-router 8.5.3 (`npm audit` curat la site). Detalii în `GHID-COMPLET.md`, 9.29–9.40.

**Runda din 15 decembrie: punctele rămase.** Limitarea de rată comună instanțelor și setările obligatorii în producție (13, 15), protecția anti-clonare a cipului (18), auditul criptografic intern cu trei reparații (20), dependențele actualizate și verificate în CI (28), testarea doar prin APK-ul de pe GitHub (29). Pe lângă ele, curățenia: documentele care repetau ghidul (`EXPLICATIE.md`, `explicatii/`, `docs/README.md`, `apps/mobile/AGENTS.md`) șterse, APK-ul scos din repo (fiecare versiune adăuga ~67 MB în istoric) și publicat ca Release; pe GitHub rămân de șters trei branch-uri vechi, deja incluse în master. Detalii în `GHID-COMPLET.md`, 9.59.

**Runda din 18 decembrie: verificarea independentă.** Specificația de sine stătătoare a protocolului, vectorii de test generați din implementare (cu `--check` în CI) și verificatorul în Python scris doar după specificație, cu un test cap-coadă pe serverul real (punctul 20). La scriere a găsit trei probleme mici, reparate: certificatele autorității de timp de test, care nu erau DER, forma BER a conținutului mărcii (acum cerută explicit de specificație) și copierea octeților unui `Buffer` pentru WebCrypto. Detalii în `GHID-COMPLET.md`, 9.64.

**Verificarea finală a versiunii 1.0.0 (18 decembrie).** Tot proiectul rulat (testele, build-ul, Compose, Caddy, nginx, workflow-urile), apoi încercat cap-coadă pe serverul real cu FreeTSA: simulatorul și panoul comisiei în Chrome, cu același verdict din browser, din CLI și din verificatorul în Python. Două reparații: `RATE_LIMIT=off` oprește acum și limita strictă, iar ora mărcii de timp poate fi cu cel mult 5 minute înaintea ultimului buletin (ceasuri diferite). CHANGELOG-ul are versiunea 1.0.0. Detalii în `GHID-COMPLET.md`, 9.65.

**Planul de actualizare a dependențelor (28).** Expo scoate un SDK nou cam la patru luni; fiecare aduce React Native și `expo-router` noi.
1. După susținere: `npx expo install expo@^58 --fix` în `apps/mobile`, apoi `npx expo install --check`.
2. Modulele native (NFC, OCR) se construiesc pe emulatorul de pe GitHub (`android-emulator.yml`); se verifică pe telefon citirea cipului și votul.
3. Cele două excepții din `scripts/audit-check.mjs` se șterg; `npm run audit:check` trebuie să treacă fără ele.
4. Restul proiectului (NestJS, React, Vite, TypeScript): `npm outdated` lunar, actualizări minore imediat, cele majore câte una, cu testele complete.

**Ce urmează**: confirmarea pe CEI-ul real a protecției anti-clonare (18), un audit independent al codului criptografic (20), semnăturile verificate în lot și trecerea la Expo SDK 58 (28).
