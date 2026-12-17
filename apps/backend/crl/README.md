# Listele de revocare (CRL)

Un stat își poate retrage încrederea într-un certificat Document Signer (DSC) înainte să-i expire: cheia lui a fost
compromisă, a fost folosit greșit sau a fost scos din uz. Retragerea se publică într-o **listă de revocare** (CRL,
RFC 5280), semnată de CSCA-ul statului, cu numerele de serie ale certificatelor revocate. ICAO 9303 (partea 12) cere
ca fiecare stat să-și publice CRL-ul, iar adresa lui apare în certificatele CSCA (extensia CRL Distribution Points).

La Passive Authentication, serverul consultă CRL-ul emitentului: un cip semnat de un DSC revocat (sau un CSCA revocat)
e respins explicit, cu codul `PA_DSC_REVOKED` (sau `PA_CSCA_REVOKED`) și un mesaj care spune ce certificat a fost
revocat și când. Codul e în `src/nfc/crl.ts`, folosit de `src/nfc/passive-auth.ts`, testat în `test/crl.test.ts`.

## De unde vin

Comanda

```
npm run crl -w @evoting/backend
```

citește certificatele CSCA de încredere (cele din `csca/`, plus `CSCA_DIR`), ia din fiecare adresa CRL-ului și îl
descarcă aici (sau în primul director din `CRL_DIR`). Fișierele descărcate sunt un **cache**:

- un CRL încă valabil (data `nextUpdate` în viitor) nu se mai descarcă; `--force` îl descarcă oricum;
- un CRL descărcat se păstrează doar dacă e semnat de un CSCA de încredere și nu e mai vechi decât cel din cache
  (altfel cineva ar putea „șterge” o revocare servind o listă veche);
- dacă serverul statului nu răspunde, rămâne CRL-ul din cache, iar comanda iese cu codul 1.

Serverul pornit recitește directorul la fiecare oră, deci nu trebuie repornit după comandă. Cu Docker Compose, CRL-urile
stau în volumul `crl` al autorității de înregistrare (care face înregistrarea prin NFC):

```
docker compose run --rm registrar node dist/src/nfc/crl-cli.js
```

Pentru România, toate cele 7 certificate CSCA din `csca/` au aceeași adresă:
`http://www.pasapoarte.mai.gov.ro/csca/certificate/cacrl.crl`. Pe 17 decembrie 2026, serverul răspundea cu
`502 Bad Gateway`, deci nu am putut include un CRL românesc; comanda trebuie rulată din nou când adresa merge.

## Fără CRL

Fișierele `*.crl` de aici nu intră în Git (se învechesc repede). Dacă pentru un emitent nu există niciun CRL de
încredere, cipul e acceptat în continuare, iar înregistrarea notează în jurnal `crl: lipsă` (`vechi` pentru un CRL
expirat, `ok` pentru unul valabil). Cu `CRL_REQUIRED=true`, un cip fără CRL valabil al emitentului e refuzat (codul
`PA_CRL_MISSING`). La pornire, serverul spune în jurnal ce CRL-uri a încărcat, care sunt expirate și care au fost
ignorate (nesemnate de un CSCA de încredere).

PKI-ul de test (`npm run test-pki -w @evoting/backend`) își scrie și CRL-ul lui, fără revocări, în `pki/crl/`
(`CRL_DIR=pki/crl`).
