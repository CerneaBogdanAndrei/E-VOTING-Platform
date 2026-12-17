# @evoting/crypto

Toată criptografia sistemului, scrisă o singură dată și folosită de server, telefon, site, CLI-ul de trustee și verificator. O dovadă generată pe telefon e verificată de exact același cod pe server și la audit. Depinde doar de `@noble/curves` și `@noble/hashes` (JavaScript pur, deci rulează la fel în Node, browser și Hermes).

Teoria și formulele: [docs/DOCUMENTATIE.md §5](../../docs/DOCUMENTATIE.md#5-ce-se-întâmplă-în-interior-criptografia).

## Fișiere

| Fișier | Ce face |
| --- | --- |
| `src/encoding.ts` | Hex, UTF-8 și JSON canonic (chei sortate), ca același obiect să dea mereu același hash. |
| `src/group.ts` | Grupul ristretto255: ordinul q, generatorul G, scalari aleatori, codificări stricte, înmulțiri în timp constant (`mulSecret`) sau rapide (`mulPublic`). |
| `src/hash.ts` | SHA-256, HMAC-SHA256, `cnpHmac`, `hashToScalar` (provocarea Fiat-Shamir, cu lungimea fiecărei părți în față). |
| `src/types.ts` | Formatele JSON publice: `Ciphertext`, dovezi, `Ballot`, `BoardEntry`, `TrusteePublicKey`, `PartialDecryption`. |
| `src/elgamal.ts` | ElGamal exponențial: `encrypt`, `addCiphertexts` (proprietatea homomorfă), `preparePublicKey` (tabele precalculate). |
| `src/proofs.ts` | Dovezile zero-knowledge: Schnorr (cheia trustee-ului), Chaum-Pedersen (suma = 1, decriptarea parțială), disjunctivă 0/1. |
| `src/credential.ts` | Credentialul alegătorului: chei Ed25519, semnare, verificare, mesajul de autentificare; semnătura autorității de înregistrare (`signRegistration`, `verifyRegistration`). |
| `src/ballot.ts` | `encryptBallot`, `verifyBallot`, `auditBallot` (provocarea Benaloh), cu una sau mai multe alegeri (scrutine pe același buletin, `contestLayout`); hash-urile buletinului. |
| `src/board.ts` | Bulletin board-ul: hash-ul genesis, hash-ul intrării, `appendEntry`, `checkOwnEntry`, `countedEntries` (cu revotul, ultimul vot al fiecărui credential), declarația marcată în timp la închidere. |
| `src/audit-chain.ts` | Lanțul de hash-uri al jurnalului de audit (protocolul 2): geneza, hash-ul intrării, `checkAuditChain`. |
| `src/trustee.ts` | `generateTrusteeKey`, `combinePublicKeys` (Y = ΣYᵢ), `partialDecrypt`, `verifyPartialDecryption`. |
| `src/tally.ts` | `computeAggregate`, `sumAggregates`, `babyStepGiantStep`, `combinePartialDecryptions` (și cu coeficienții Lagrange, la t-din-n). |
| `src/dkg.ts` | Trustees t-din-n: generarea distribuită a cheii (Pedersen, angajamente Feldman), părțile criptate, contestațiile, cheile de verificare, coeficienții Lagrange. |
| `src/verify.ts` | `verifyElection`: verificatorul public, cu cei opt pași (și angajamentele cheilor, marca de timp și jurnalul, la protocolul 2) (inclusiv orele primirii: crescătoare și în intervalul scrutinului) și locul exact al fiecărei erori; partea scumpă o face un `BallotWork` (opțiunea `work`). |
| `src/parallel.ts` | Lucrul în paralel, fără nimic specific platformei: `sequentialWork`, `createParallelWork` (bazinul de lucrători; și `checkBallot`, un buletin pe un fir liber, pentru server), `handleWorkRequest`. |
| `src/node/` | `@evoting/crypto/node`: `createNodeWork` (bazin de `worker_threads`), `defaultThreads`; compilat separat (`tsconfig.node.json`), ca restul să nu depindă de Node. |
| `src/index.ts` | Exporturile publice. |

## Teste

`npm test -w @evoting/crypto` rulează 76 de teste, câte un fișier pe temă: `encoding`, `elgamal`, `ballot`, `trustee`, `verifier`, `parallel` (și `checkBallot`), `dkg` (t-din-n: părți, contestații, oricare t din n), `contests` (scrutine multiple pe buletin, revot, autoritatea de înregistrare). `test/helpers.ts` are `simulateElection` (un scrutin complet fără server) și `forgeBallot` (buletine trișate).
