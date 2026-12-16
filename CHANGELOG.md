# Jurnalul schimbărilor

Toate schimbările importante ale proiectului, pe versiuni. Formatul urmează [Keep a Changelog](https://keepachangelog.com/ro/1.1.0/), iar versiunile, [Semantic Versioning](https://semver.org/lang/ro/). Versiunea e aceeași pentru toate componentele (`node scripts/version.mjs`); o versiune se lansează cu un tag `vX.Y.Z`, care publică Release-ul cu APK-ul semnat (`.github/workflows/release.yml`).

## [Unreleased]

Pregătirea versiunii 1.0.0: prima versiune stabilă, după dezvoltarea din 16 noiembrie – 15 decembrie 2026 (descrisă în `docs/GHID-COMPLET.md`, Partea 9).

### Securitate

- APK-ul release se semnează doar cu cheia proprie a proiectului, din mediu (`apps/mobile/plugins/with-release-signing.js`). Înainte se semna cu `debug.keystore` din șablonul Expo, aceeași cheie pentru toate proiectele React Native, deci oricine ar fi putut face un APK „actualizare” cu acces la datele aplicației. Fără cheie, build-ul release se oprește cu o eroare explicită. Cheia se generează cu `node scripts/generate-release-keystore.mjs`.
- Site-ul trimite antetele de securitate, din nginx și din Caddy: Content-Security-Policy strictă (doar scripturi și stiluri de pe același server, `frame-ancestors 'none'`), X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, Cross-Origin-Opener-Policy și HSTS. Scriptul temei, singurul scris direct în pagină, e acum un fișier (`public/tema.js`).
- Docker Compose e configurat ca în producție: doar Caddy are porturi publice (urna, autoritatea de înregistrare și site-ul se văd numai în rețeaua internă), iar PKI-ul de test e oprit. În producție, serverul refuză să pornească dacă i se cere PKI-ul de test sau dacă găsește CSCA-ul de test în `CSCA_DIR`, fără `ALLOW_TEST_PKI=true` pus explicit. Pentru dezvoltare și demo: `docker-compose.dev.yml`.

### Lansare

- Workflow-ul „Android APK” face, la push pe orice branch, doar un build de verificare, semnat cu o cheie temporară, păstrat ca artifact; nu mai schimbă niciun Release public. Release-ul de test „apk” (link-ul fix) se publică doar la cerere, semnat cu cheia proiectului.
- Workflow-ul nou „Lansare” (`release.yml`): la un tag `vX.Y.Z`, verifică versiunea și CHANGELOG-ul, construiește APK-ul semnat și publică Release-ul stabil, cu suma SHA-256.
- O singură versiune pentru tot proiectul (`scripts/version.mjs`, verificată în CI); `versionCode` al aplicației Android se calculează din ea (MAJOR·1.000.000 + MINOR·1.000 + PATCH), deci crește la fiecare versiune.
- Licența proiectului (MIT, `LICENSE`) și licențele componentelor terțe (`THIRD_PARTY_LICENSES.md`, generat de `scripts/third-party-licenses.mjs` și verificat în CI): JMRTD și SCUBA (LGPL-2.1), Bouncy Castle, ML Kit, fonturile Atkinson Hyperlegible (OFL-1.1) și pachetele npm, cu textele integrale. În aplicație: Profil → Licențe; pe site: Despre → Licențe.

[Unreleased]: https://github.com/CerneaBogdanAndrei/E-VOTING-Platform/commits/master
