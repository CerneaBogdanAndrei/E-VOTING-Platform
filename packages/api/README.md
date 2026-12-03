# @evoting/api

Stratul comun dintre clienți (web, mobil, CLI-uri) și server: contractul HTTP, clientul, backend-ul simulat cu criptografie reală, citirea actelor de identitate și pașii alegătorului.

## Foldere

| Folder / fișier | Ce face |
| --- | --- |
| `src/contract/` | Tipurile cererilor și răspunsurilor, câte un fișier pe temă: `election.ts` (inclusiv votul alb și modificarea), `voter.ts`, `board.ts` (inclusiv pagina de board), `admin.ts` (membrii comisiei și rolurile), `errors.ts` (`ApiError`), `client.ts` (interfața `ApiClient`). |
| `src/client/` | `http.ts`: clientul HTTP real (`fetch`, `Authorization: Bearer …`, erorile NestJS traduse); `stream.ts`: pachetul de audit descărcat în flux (NDJSON). |
| `src/mock/` | Backend-ul simulat în memorie, cu aceleași reguli ca serverul: `state.ts` (starea), `rules.ts` (regulile), `seed.ts` (scrutinele de demonstrație), `client.ts` (rutele), `tools.ts` (uneltele de test), `random.ts`, `index.ts` (`createMockBackend`). |
| `src/identity/` | `cnp.ts` (validare și generator), `mrz.ts` (parserul ICAO 9303: TD1, TD2, TD3, cifre de control, CNP), `mrz-build.ts` (MRZ-uri de test), `dg1.ts` (MRZ-ul din DG1 de pe cip). |
| `src/voter.ts` | `authenticate`, `prepareBallot`, `submitBallot`, `recoverReceipt` (chitanța unui vot ajuns pe board al cărui răspuns s-a pierdut, cu lanțul și semnătura verificate local), `verifyOwnBallot`. |
| `src/format.ts` | Etichetele și formatările comune site-ului și aplicației: stări, metode, niveluri, roluri, „Vot alb”, date, hash-uri, procente, durate, `intervalPhase`. |
| `src/contests.ts`, `quorum.ts`, `threshold.ts` | Scrutinele de pe buletin (`contestGroups`, `buildBallot`), cvorumul (`quorumState`), pragul t-din-n (`parseThreshold`), comune serverului, simulatorului și interfețelor. |
| `src/benchmark.ts`, `use-async.ts` | Măsurătorile de pe telefon (`runBallotBenchmark`) și hook-ul comun de încărcare (`createUseAsync(React)`). |
| `src/index.ts` | Exporturile publice (neschimbate de reorganizare). |

## Teste

`npm test -w @evoting/api` rulează 37 de teste: `cnp.test.ts` (4), `mrz.test.ts` (7), `dg1.test.ts` (3), `format.test.ts` (5), `benchmark.test.ts` (3), `mock.test.ts` (15: un scrutin complet verificat de verificatorul public, demonstrațiile, re-înregistrarea, votul alb, modificarea, intervalul, uneltele de test, scoaterea din listă, „doar NFC”, cvorumul și anularea, scrutinele multiple, revotul, t-din-n, autoritatea de înregistrare).

Detalii: [docs/DOCUMENTATIE.md §6](../../docs/DOCUMENTATIE.md#6-identitatea-cnp-mrz-și-nfc) și [docs/explicatii/03](../../docs/explicatii/03-cum-circula-cererile.md).
