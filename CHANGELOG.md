# Jurnalul schimbărilor

Toate schimbările importante ale proiectului, pe versiuni. Formatul urmează [Keep a Changelog](https://keepachangelog.com/ro/1.1.0/), iar versiunile, [Semantic Versioning](https://semver.org/lang/ro/). Versiunea e aceeași pentru toate componentele (`node scripts/version.mjs`); o versiune se lansează cu un tag `vX.Y.Z`, care publică Release-ul cu APK-ul semnat (`.github/workflows/release.yml`).

## [Unreleased]

## [1.0.0] - 2026-12-18

Prima versiune stabilă, după dezvoltarea din 16 noiembrie – 18 decembrie 2026 (descrisă în `docs/GHID-COMPLET.md`, Partea 9).

### Securitate

- APK-ul release se semnează doar cu cheia proprie a proiectului, din mediu (`apps/mobile/plugins/with-release-signing.js`). Înainte se semna cu `debug.keystore` din șablonul Expo, aceeași cheie pentru toate proiectele React Native, deci oricine ar fi putut face un APK „actualizare” cu acces la datele aplicației. Fără cheie, build-ul release se oprește cu o eroare explicită. Cheia se generează cu `node scripts/generate-release-keystore.mjs`.
- Site-ul trimite antetele de securitate, din nginx și din Caddy: Content-Security-Policy strictă (doar scripturi și stiluri de pe același server, `frame-ancestors 'none'`), X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, Cross-Origin-Opener-Policy și HSTS. Scriptul temei, singurul scris direct în pagină, e acum un fișier (`public/tema.js`).
- Panoul comisiei lucrează cu sesiuni: token-ul membrului (sau `ADMIN_TOKEN`) se dă doar la intrare (`POST /admin/login`), iar sesiunea, păstrată pe server doar ca SHA-256, expiră după 30 de minute fără activitate (`ADMIN_SESSION_MINUTES`) și oricum după 12 ore, se închide la ieșire și la revocarea membrului.
- Confirmarea dublă: închiderea votului, anularea scrutinului și ștergerea datelor de identitate le cere un membru și le aprobă alt membru (`/elections/:id/actions`); cererile expiră după 30 de minute și apar în jurnal cu numele amândurora. Pornită implicit (`DUAL_CONTROL`), nu se poate opri în producție.
- Passive Authentication verifică listele de revocare (CRL) ale CSCA-urilor: un Document Signer sau un CSCA revocat e respins explicit (`PA_DSC_REVOKED`, `PA_CSCA_REVOKED`). `npm run crl -w @evoting/backend` descarcă CRL-urile din punctele de distribuție ale certificatelor, cu cache; `CRL_REQUIRED=true` refuză cipurile fără CRL valabil.
- Active Authentication cu provocarea serverului (constatarea A8): la scrutinele „doar NFC”, cipul semnează la înscriere 8 octeți dați de server (`POST /elections/:id/register/nfc/challenge`, de unică folosință, 5 minute), nu o provocare aleasă de telefon la crearea profilului. Politica per scrutin: „Dacă e disponibilă” (implicit) sau „Obligatorie”, care refuză documentele fără DG15.
- Docker Compose e configurat ca în producție: doar Caddy are porturi publice (urna, autoritatea de înregistrare și site-ul se văd numai în rețeaua internă), iar PKI-ul de test e oprit. În producție, serverul refuză să pornească dacă i se cere PKI-ul de test sau dacă găsește CSCA-ul de test în `CSCA_DIR`, fără `ALLOW_TEST_PKI=true` pus explicit. Pentru dezvoltare și demo: `docker-compose.dev.yml`.

### Criptografie și verificabilitate (protocolul 2)

- Fiecare scrutin își știe versiunea protocolului: 1 pentru cele de dinainte (verificate în continuare după regulile lor), 2 pentru cele noi.
- Cheile trustees cu angajament publicat înainte (constatarea A4 din auditul criptografic): fiecare trustee publică întâi H(cheie, dovadă), apoi, după ce le-au publicat toți, cheia. Serverul, serverul integrat și verificatorul public o cer.
- Fișierul de cheie al trustee-ului, versiunea 3 (A5): metadatele intră în criptare ca date asociate autentificate (AES-256-GCM), deci orice schimbare în fișier e prinsă; fișierele vechi se citesc în continuare.
- Jurnalul de audit e append-only și are lanț de hash-uri, calculat de baza de date (un trigger); e public în pachetul de audit și verificat de verificator.
- Marca de timp RFC 3161 pe registru la închiderea votului (implicit FreeTSA, `TSA_URL`), reîncercată dacă autoritatea nu răspunde, verificată de site și de CLI-uri până la rădăcina autorității (`--tsa-ca` pentru altele).
- Auditul Benaloh pe alt dispozitiv, ca în Helios: aplicația publică buletinul auditat sub un cod scurt (ABCD-EFGH), iar site-ul reface criptarea după cod.
- Verificatorul public are doi pași noi („Marca de timp de la închidere”, „Jurnalul de audit”); verdictul „rezultat nepublicat” depinde doar de pasul decriptării.

### Specificația și verificatorul independent

- `docs/SPECIFICATIE.md`: specificația completă a protocolului (versiunea 2), de sine stătătoare: codificările, hash-urile, fiecare dovadă cu domeniul și contextul ei, registrul, DKG-ul t-din-n, numărarea, jurnalul, marca de timp, pachetul de audit și regulile exacte ale celor opt pași ai verificatorului.
- `docs/test-vectors.json`, generat determinist din implementarea reală de `scripts/test-vectors.mjs` (cu `--check` în CI): primitivele (cu vectorii din RFC 9496 și RFC 8032), dovezile, DKG, fișierul de cheie, două mărci de timp, două scrutine complete și 30 de variante modificate, cu rezultatul așteptat al fiecărui pas.
- `tools/verifier-python/`: un al doilea verificator, în Python, scris doar după specificație (ristretto255 și Ed25519 de la zero; `cryptography` și `asn1crypto` doar pentru marca de timp), cu raport lizibil sau JSON, coduri de ieșire 0/1/2 și auditul Benaloh. Dă aceleași rezultate ca verificatorul în TypeScript pe toți vectorii; în CI verifică și un scrutin complet desfășurat pe serverul real și pe PostgreSQL.
- Reparate, găsite de verificatorul în Python: certificatele autorității de timp de test aveau numele codificat ne-DER; funcția care pregătea octeții pentru WebCrypto nu copia corect un `Buffer` din Node. Specificația cere explicit acceptarea formei BER a conținutului mărcii de timp.

### Reparate la verificarea finală

- `RATE_LIMIT=off` oprește acum și limita strictă a rutelor sensibile (în @nestjs/throttler, opțiunea unei trepte o înlocuia pe cea globală), deci simulatorul și măsurătorile nu se mai opresc cu 429.
- Marca de timp: ora semnată de autoritate poate fi cu cel mult 5 minute înaintea ultimului buletin marcat (diferența dintre ceasul serverului și cel al autorității, rotunjirea la secundă). Înainte, un server cinstit cu ceasul puțin înainte, care închidea votul imediat după ultimul buletin, pica verificarea.
- Un scrutin în configurare nu mai apare ca „verificarea a picat” doar pentru că trustees nu și-au trimis încă cheile (pasul cheilor e „sărit”); o cheie trimisă cu dovada greșită pică în continuare.
- Raportul verificatorului acordă numeralele („40 de semnături valide”, „1 buletin înlocuit”), în ambele verificatoare, pe site și în CLI.
- Căutarea după codul de urmărire spune, la revot, că buletinul găsit a fost înlocuit de un vot ulterior al aceluiași alegător; procesul-verbal are marca de timp și data ștergerii datelor personale.
- Autoritatea de timp de test emite certificate DER, iar octeții pentru WebCrypto se copiază corect și dintr-un `Buffer` din Node (găsite de verificatorul în Python).

### Trustees

- Panoul comisiei generează, la cerere, cheile tuturor trustees dintr-un clic („Mod rapid”): angajamentele, cheile și, la t-din-n, părțile, cu un fișier de chei criptat descărcat; decriptarea se face tot din panou („Decriptare automată”), cu verificarea registrului înainte. Cheile secrete nu ajung pe server. Pagina spune deschis că modul rapid renunță la separarea dintre trustees.
- CLI-ul: `keygen` publică angajamentul și așteaptă angajamentele celorlalți (`--no-wait` și `reveal` pentru trimiterea separată), `decrypt --bundle` pentru fișierul din panou.

### Date personale

- Amprenta CNP e un pseudonim diferit la fiecare scrutin: aceeași persoană nu mai poate fi urmărită de la un scrutin la altul.
- Ștergerea datelor de identitate după perioada de contestații (`PURGE_AFTER_HOURS`, implicit 72 de ore): din panou (confirmare dublă) sau cu `npm run purge -w @evoting/backend`. Registrul, rezultatul, jurnalul și marca de timp rămân verificabile; baza refuză orice amprentă pusă înapoi.

### Comisia și aplicația

- „Șterge profilul” șterge tot ce a păstrat aplicația, pentru toate serverele folosite (registrul nou al serverelor), plus datele serverului integrat, seiful cheilor și amintirile.
- Cu blocarea pornită, cheile de vot sunt sigilate în Android Keystore (modulul Kotlin `EvotingSecurity`) și se deschid doar la 120 de secunde după deblocarea cu amprentă sau PIN; o cheie invalidată de Android (blocarea ecranului scoasă) e tratată explicit. FLAG_SECURE pe ecranele cu CNP-ul, votul și chitanța.
- Verificarea finală automată după numărare: chitanța în registrul închis și verificatorul public pe tot scrutinul, cu „Votul tău a fost numărat”.
- Timeout explicit în clientul HTTP (30 s) și „Reîncearcă” la trimiterea votului, care verifică întâi dacă votul a ajuns.
- Ecranul „Actualizează aplicația” (versiunea sub `minAppVersion` sau un protocol mai nou), pagina „Confidențialitate” în aplicație și pe site, ErrorBoundary pe site, „Măsurători” în „Pentru specialiști”.
- R8 în build-ul release (minify și shrinkResources), cu regulile documentate (`plugins/with-r8.js`): APK-ul are 54,2 MiB în loc de 64,5 MiB.
- „Export rezultate” în panou, după numărare: CSV și JSON, cu metadatele scrutinului, voturile și procentele, hash-ul registrului și marca de timp.
- `/health` întoarce versiunea protocolului, versiunea minimă a aplicației (`MIN_APP_VERSION`) și versiunea serverului.
- Aplicația: ecranul „Confirmă cu cipul” pentru înscrierea la scrutinele „doar NFC”; CAN-ul păstrat criptat în profil; DG15 lipsă afișat în „Detalii tehnice despre cip”; mesaje pe înțeles pentru documentul revocat și pentru erorile provocării.

### Lansare

- Workflow-ul „Android APK” face, la push pe orice branch, doar un build de verificare, semnat cu o cheie temporară, păstrat ca artifact; nu mai schimbă niciun Release public. Release-ul de test „apk” (link-ul fix) se publică doar la cerere, semnat cu cheia proiectului.
- Build-urile Android (verificarea, emulatorul, lansarea) păstrează dependențele Gradle și distribuția wrapper-ului în cache (`actions/cache`) și reîncearcă descărcările de mai multe ori: o cădere scurtă a Gradle Plugin Portal nu mai pică build-ul.
- Workflow-ul nou „Lansare” (`release.yml`): la un tag `vX.Y.Z`, verifică versiunea și CHANGELOG-ul, construiește APK-ul semnat și publică Release-ul stabil, cu suma SHA-256.
- O singură versiune pentru tot proiectul (`scripts/version.mjs`, verificată în CI); `versionCode` al aplicației Android se calculează din ea (MAJOR·1.000.000 + MINOR·1.000 + PATCH), deci crește la fiecare versiune.
- Licența proiectului (MIT, `LICENSE`) și licențele componentelor terțe (`THIRD_PARTY_LICENSES.md`, generat de `scripts/third-party-licenses.mjs` și verificat în CI): JMRTD și SCUBA (LGPL-2.1), Bouncy Castle, ML Kit, fonturile Atkinson Hyperlegible (OFL-1.1) și pachetele npm, cu textele integrale. În aplicație: Profil → Licențe; pe site: Despre → Licențe.

[Unreleased]: https://github.com/CerneaBogdanAndrei/E-VOTING-Platform/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/CerneaBogdanAndrei/E-VOTING-Platform/releases/tag/v1.0.0
