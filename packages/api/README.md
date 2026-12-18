# @evoting/api

Stratul comun dintre clienți (web, mobil, CLI-uri) și server: contractul HTTP, clientul, serverul integrat cu criptografie reală, citirea actelor de identitate și pașii alegătorului.

## Foldere

| Folder / fișier | Ce face |
| --- | --- |
| `src/contract/` | Tipurile cererilor și răspunsurilor, câte un fișier pe temă: `election.ts` (inclusiv votul alb și modificarea), `voter.ts`, `board.ts` (inclusiv pagina de board), `admin.ts` (membrii comisiei și rolurile), `errors.ts` (`ApiError`), `client.ts` (interfața `ApiClient`). |
| `src/client/` | `http.ts`: clientul HTTP real (`fetch`, `Authorization: Bearer …`, erorile NestJS traduse); `stream.ts`: pachetul de audit descărcat în flux (NDJSON). |
| `src/mock/` | Serverul integrat (rulează în aplicație sau în browser), cu aceleași reguli ca serverul: `state.ts` (starea, `dump`/`restore`), `rules.ts` (regulile, și înscrierea deschisă), `seed.ts` (scrutinele de demonstrație), `client.ts` (rutele), `tools.ts` (uneltele demonstrative, `closeAndTally`), `random.ts`, `index.ts` (`createMockBackend`, cu `storage` pentru datele păstrate și `openEnrollment`). |
| `src/identity/` | `cnp.ts` (validare și generator), `mrz.ts` (parserul ICAO 9303: TD1, TD2, TD3, cifre de control, CNP), `mrz-build.ts` (MRZ-uri de test), `dg1.ts` (MRZ-ul din DG1 de pe cip). |
| `src/voter.ts` | `authenticate`, `prepareBallot`, `submitBallot`, `recoverReceipt` (chitanța unui vot ajuns pe board al cărui răspuns s-a pierdut, cu lanțul și semnătura verificate local), `verifyOwnBallot`. |
| `src/format.ts` | Etichetele și formatările comune site-ului și aplicației: stări, metode, niveluri, roluri, „Vot alb”, date, hash-uri, procente, durate, `intervalPhase`. |
| `src/contests.ts`, `quorum.ts`, `threshold.ts` | Scrutinele de pe buletin (`contestGroups`, `buildBallot`), cvorumul (`quorumState`), pragul t-din-n (`parseThreshold`), comune serverului, simulatorului și interfețelor. |
| `src/electronic-voters.ts` | `electronicVotersRefusal`: cine a votat electronic se poate afla doar după închidere. |
| `src/trustee/keyfile.ts`, `src/trustee/ceremony.ts` | Fișierul de cheie al trustee-ului v3 (AES-256-GCM cu metadatele ca AAD) și pașii trustees, comuni CLI-ului și panoului: angajamentul, cheia, ceremonia automată, decriptarea parțială cu verificarea registrului înainte. |
| `src/timestamp/` | `@evoting/api/timestamp`: marca de timp RFC 3161 (cererea, verificarea până la rădăcina FreeTSA, inclusă) și o autoritate de test (`@evoting/api/timestamp/test-tsa`, cu certificate DER, verificabile și de `cryptography` din Python). Separat, pentru că aduce pkijs. `test/fixtures/` are un răspuns real al FreeTSA și unul al autorității de test (cu rădăcina ei), folosite și în `docs/test-vectors.json`. |
| `src/audited-ballot.ts` | Buletinele auditate (Benaloh pe alt dispozitiv): codurile scurte și forma buletinului. |
| `src/benchmark.ts`, `use-async.ts` | Măsurătorile de pe telefon (`runBallotBenchmark`) și hook-ul comun de încărcare (`createUseAsync(React)`). |
| `src/index.ts` | Exporturile publice (neschimbate de reorganizare). |

## Teste

`npm test -w @evoting/api` rulează 71 de teste: `http.test.ts` (2: timeout-ul clientului HTTP), `final-check.test.ts` (1: verificarea finală după numărare), `version.test.ts` (2: compatibilitatea aplicației cu serverul), `result-export.test.ts` (3: exportul rezultatului în JSON și CSV, `/health` pe serverul integrat), `chip.test.ts` (5: originalitatea cipului pe înțeles, DG15 lipsă, provocarea pentru Active Authentication pe serverul integrat), `keyfile.test.ts` (5), `timestamp.test.ts` (5), `audited-ballot.test.ts` (2), `privacy.test.ts` (3), `cnp.test.ts` (5), `mrz.test.ts` (7), `dg1.test.ts` (3), `format.test.ts` (6), `benchmark.test.ts` (3), `mock.test.ts` (19: un scrutin complet verificat de verificatorul public, demonstrațiile, re-înregistrarea, votul alb, modificarea, intervalul, uneltele demonstrative, scoaterea din listă, „doar NFC”, cvorumul și anularea, scrutinele multiple, revotul, t-din-n, autoritatea de înregistrare, datele păstrate între porniri, înscrierea deschisă, votul numărat la cerere, cine a votat electronic).

Detalii: [docs/DOCUMENTATIE.md §6](../../docs/DOCUMENTATIE.md#6-identitatea-cnp-mrz-și-nfc) și [docs/GHID-COMPLET.md](../../docs/GHID-COMPLET.md).
