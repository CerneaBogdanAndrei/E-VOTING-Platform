# Auditul codului criptografic

**Data:** 15 decembrie 2026, actualizat pe 18 decembrie (verificarea independentă, secțiunea 4). **Cine:** Claude (asistentul de programare care a scris și codul), la cererea autorului lucrării.

**Limita acestui audit.** E o revizuire internă, făcută riguros, dar nu e un audit independent. Cine a scris codul are aceleași puncte oarbe când îl recitește. Un audit extern (o firmă specializată sau un criptograf care n-a lucrat la proiect) rămâne recomandat înainte de alegeri reale. Pentru o lucrare de licență, documentul arată ce s-a verificat, cum, ce s-a găsit și ce s-a reparat.

## 1. Ce s-a verificat

| Zonă | Fișiere |
| --- | --- |
| Biblioteca criptografică, integral (2.037 de linii) | `packages/crypto/src/`: `group.ts`, `hash.ts`, `encoding.ts`, `elgamal.ts`, `proofs.ts`, `ballot.ts`, `credential.ts`, `board.ts`, `tally.ts`, `trustee.ts`, `dkg.ts`, `verify.ts`, `parallel.ts` |
| Folosirea ei pe server | primirea buletinului (`ballots.service.ts`), înregistrarea (`registration.service.ts`, HMAC-ul CNP-ului), sesiunile (`common/security.ts`), Passive Authentication și protecția anti-clonare (`nfc/`) |
| Cheile trustees | `tools/trustee/src/key-file.ts` (scrypt și AES-256-GCM) |
| Numerele aleatoare pe telefon | `apps/mobile/src/lib/polyfills.ts` |

Bibliotecile de bază, `@noble/curves` și `@noble/hashes`, nu au fost reauditate aici. Au audituri externe publicate: Trail of Bits (2023 și august 2026), Cure53 (2022 și 2024) și Kudelski Security (2023), listate în README-urile lor.

## 2. Cum

1. **Citire linie cu linie**, comparată cu standardele: RFC 9496 (ristretto255), RFC 8032 (Ed25519), dovezile Chaum-Pedersen și disjunctiva Cramer-Damgård-Schoenmakers (1994), generarea distribuită Pedersen/Feldman, cu analiza lui Gennaro, Jarecki, Krawczyk și Rabin (1999), ICAO 9303 partea 11.
2. **Atacurile cunoscute din sistemele asemănătoare**, căutate pe rând:
   - Fiat-Shamir „slab” (Bernhard, Pereira, Warinschi, 2012), care a afectat Helios;
   - copierea buletinelor altui alegător (Cortier și Smyth, 2011);
   - cheile „rogue” ale trustees;
   - umplerea urnei de către server;
   - punctele de ordin mic;
   - maleabilitatea semnăturilor;
   - reluarea (replay) buletinelor.
3. **Fiecare problemă găsită are un test** care o reproduce. Testul a picat înainte de reparație și trece după.

## 3. Ce s-a găsit

| # | Problema | Gravitate | Stare |
| --- | --- | --- | --- |
| A1 | Un buletin vechi pus din nou în registru nu era observat la scrutinele cu revot | medie | **reparată** |
| A2 | Semnăturile Ed25519 se verificau după regulile permisive ZIP-215 | scăzută | **reparată** |
| A3 | Chei de credential cu componentă de ordin mic („amestecate”) | scăzută | **reparată** |
| A4 | Generarea distribuită a cheii: ultimul trustee poate influența distribuția lui Y | scăzută | **reparată** (16 dec., protocolul 2) |
| A5 | Datele din fișierul de cheie al trustee-ului nu sunt legate de criptare (AAD) | scăzută | **reparată** (16 dec., fișierul de cheie v3) |
| A6 | Aritmetica cu BigInt nu e în timp constant | informativă | documentată |
| A7 | Un buletin cu r = 0 își arată singur votul | informativă | documentată |
| A8 | Active Authentication: provocarea o alege telefonul, nu serverul | informativă | reparată în 1.0 (provocarea serverului la scrutinele „doar NFC”) |

### A1. Buletinul vechi pus din nou în registru (medie, reparată)

**Problema.** La scrutinele cu „ultimul vot contează” (`allowRevote`), un credential poate apărea de mai multe ori în registru și se numără ultimul lui buletin. Un server rău-intenționat, sau cine controlează baza de date, putea lua primul buletin al unui alegător, semnat valid de el, și să-l adauge din nou la coada registrului, după votul lui mai nou. Semnătura, dovezile și înregistrarea erau toate valide, deci verificatorul public accepta registrul. La numărare intra însă vechea alegere, nu ultima. Alegătorul își găsea în continuare codul de urmărire în registru, deci nu observa nimic.

**Reparația.**
- Verificatorul public (`verify.ts`, pasul „Semnăturile și credentialele”) pică dacă două intrări au aceleași criptotexte. Criptotextele sunt aleatoare (fiecare criptare are alt r), deci două buletine reale nu coincid niciodată. Comparația e pe criptotexte, nu pe hash-ul buletinului, ca să prindă și o copie cu semnătura rescrisă.
- Serverul (`ballots.service.ts`) și serverul integrat (`mock/rules.ts`) refuză cu 409 același buletin trimis din nou. Așa, o reîncercare cinstită după un răspuns pierdut nu ajunge în registru ca o „copie”.

**Teste.** `packages/crypto/test/verifier.test.ts` („un buletin vechi pus din nou în registru…”) și `apps/backend/test/advanced.e2e.test.ts` (retrimiterea aceluiași buletin, 409).

### A2. Verificarea Ed25519 permisivă (scăzută, reparată)

**Problema.** `ed25519.verify` din `@noble/curves` acceptă implicit codificările ZIP-215, gândite pentru blockchain-uri: coordonate necanonice, peste p. Pentru semnăturile produse de aplicație nu e o problemă practică, pentru că acestea sunt canonice. Totuși, regula de verificare era alta decât cea din RFC 8032, pe care o promite documentația.

**Reparația.** `verifySignature` (`credential.ts`) cere `{ zip215: false }`: codificări canonice, ca în RFC 8032. Testul arată și că o semnătură nu se poate rescrie:
- R + T, cu T un punct de ordin mic, pică, pentru că provocarea k = H(R ‖ A ‖ M) conține chiar R;
- S + L pică, pentru că S trebuie să fie mai mic decât L.

**Test.** `packages/crypto/test/ballot.test.ts` („semnătura nu se poate rescrie…”).

### A3. Chei de credential „amestecate” (scăzută, reparată)

**Problema.** `isCredentialPubkey` refuza punctele de ordin mic, dar accepta un punct A + T, cu A legitim și T de ordin mic. Cu o asemenea cheie, verificarea cu cofactor și cea fără cofactor pot da rezultate diferite. O cheie generată cinstit (a·B) nu are niciodată componentă de ordin mic.

**Reparația.** Cheia trebuie să fie și în subgrupul de ordin prim (`isTorsionFree`). Aceeași funcție validează și cheia publică a autorității de înregistrare (`REGISTRAR_PUBLIC_KEY`).

**Test.** `ballot.test.ts` („cheile de credential cu componentă de ordin mic sunt refuzate”).

### A4. Distribuția cheii publice (scăzută, reparată pe 16 decembrie)

**Problema.** În runda întâi, fiecare trustee publică Yᵢ cu o dovadă Schnorr. Dovada oprește atacul cu „cheie rogue”: nimeni nu poate publica o cheie fără să-i știe secretul. Totuși, ultimul trustee vede cheile celorlalți înainte să o aleagă pe a lui. Ar putea genera multe chei și o păstra pe cea care dă un Y cu o anumită proprietate (de exemplu, un anumit bit). Este observația lui Gennaro și coautorii (1999) despre „Joint-Feldman”.

**De ce rămâne.**
- Influențarea distribuției lui Y nu ajută la decriptarea voturilor: Gennaro, Jarecki, Krawczyk și Rabin (2003) arată că schemele bazate pe logaritmul discret rămân sigure.
- O contestație întemeiată oprește scrutinul, nu scoate trustee-ul din calcul, deci nici varianta prin descalificare nu e posibilă.

**Reparația (16 decembrie, protocolul 2).** Fiecare trustee publică întâi angajamentul cheii, H(LP("evoting/v2/trustee-key-commitment", scrutin, trustee, Yᵢ, c, s)), cu (c, s) dovada Schnorr; abia după ce le-au publicat toți, trimite Yᵢ și dovada. Angajamentul îl leagă de cheia aleasă înainte să le vadă pe ale celorlalți, deci nu mai are ce încerca. Atacul cu „cheie rogue” era deja oprit de dovada Schnorr; angajamentul oprește influențarea distribuției lui Y.
- `packages/crypto/src/trustee.ts` (`keyCommitment`, `matchesCommitment`); serverul (`trustees.service.ts`, `POST /elections/:id/trustees/commit`, migrarea 012) refuză o cheie înainte de toate angajamentele și o cheie care nu corespunde angajamentului ei; serverul integrat aplică aceleași reguli.
- Verificatorul public (`verify.ts`), la scrutinele cu protocolul 2: fiecare Yᵢ corespunde angajamentului ei, iar în jurnalul de audit (cu lanț de hash-uri) toate angajamentele apar înaintea primei chei dezvăluite.
- CLI-ul: `keygen` publică angajamentul și așteaptă angajamentele celorlalți, apoi trimite cheia; `reveal` o trimite mai târziu.
- Teste: `packages/crypto/test/protocol-v2.test.ts` (angajamentul, cheia neangajată, cheia dezvăluită prea devreme), `apps/backend/test/election-flow.e2e.test.ts` (refuzurile serverului), `apps/backend/test/cli.e2e.test.ts`.

Scrutinele create înainte (protocolul 1) se verifică în continuare după regulile lor.

### A5. Fișierul de cheie al trustee-ului (scăzută, reparată pe 16 decembrie)

**Problema.** Cheia secretă e criptată cu AES-256-GCM, cu cheia derivată prin scrypt (N = 2¹⁵, r = 8, p = 1), cu sare și IV aleatoare. Restul fișierului (scrutinul, trustee-ul, Yᵢ) nu e legat de criptare ca date asociate (AAD), deci cine poate scrie fișierul le poate schimba.

**De ce rămâne.** `partialDecrypt` verifică oricum că xᵢG = Yᵢ, iar dovezile publice leagă fiecare decriptare de Yᵢ-ul publicat. O schimbare în fișier duce doar la o eroare, nu la o decriptare greșită acceptată.

**Reparația (16 decembrie).** Fișierul de cheie versiunea 3 (`packages/api/src/trustee/keyfile.ts`, comun CLI-ului și panoului comisiei): toate metadatele (formatul, versiunea, rolul, scrutinul, trustee-ul, Yᵢ, dovada, angajamentul, serverul, data) și parametrii criptării (scrypt, sarea, IV-ul) intră în AES-256-GCM ca date asociate autentificate, sub forma JSON-ului lor canonic. Orice schimbare în ele face decriptarea să pice. Fișierele versiunii 2 se citesc în continuare. Testul `packages/api/test/keyfile.test.ts` schimbă, pe rând, fiecare câmp și verifică faptul că fișierul nu se mai deschide.

### A6. Timp constant (informativă, documentată)

**Problema.** Operațiile cu scalari secreți folosesc `multiply` din `@noble/curves`, scris să nu depindă de date (fără ramificări după biți secreți). BigInt-ul din JavaScript nu garantează însă timp constant la nivelul procesorului. Un atacator care poate măsura foarte precis durata criptării ar putea, teoretic, afla ceva despre r sau despre xᵢ.

**De ce rămâne.** Atacatorul trebuie să ruleze cod pe același telefon sau calculator (la trustee). La un atacator la distanță, prin rețea, zgomotul acoperă diferențele. Riscul e acceptat pentru o implementare în JavaScript, iar lucrarea îl spune deschis.

### A7. Buletin cu r = 0 (informativă)

**Problema.** Dacă aplicația cuiva criptează cu r = 0, criptotextul arată votul în clar (A = 0, B = mG). Dovezile trec în continuare.

**De ce rămâne.** Doar alegătorul însuși își poate face asta, și oricum își poate dovedi votul dezvăluind r. Sistemul, ca Helios, nu promite rezistență la vânzarea votului (receipt-freeness). Aplicația alege mereu r nenul (`randomNonZeroScalar`).

### A8. Active Authentication și Chip Authentication (informativă)

Protecția anti-clonare adăugată pe 15 decembrie are două limite asumate (ANALIZA.md, punctul 18):

- **Active Authentication:** semnătura cipului e verificată de server, dar provocarea de 8 octeți o alegea telefonul la citire, nu serverul la înscriere. Dovedea că datele au fost citite de pe cipul original, nu că acel cip e prezent la fiecare înscriere (o semnătură înregistrată odată putea fi refolosită).
  - **Reparată în versiunea 1.0 (17 decembrie), la scrutinele „doar NFC”:** provocarea o dă serverul chiar înaintea înscrierii, `POST /elections/:id/register/nfc/challenge`: 8 octeți aleatori, legați de scrutin, de unică folosință și valabili 5 minute (tabela `nfc_challenges`, migrarea 018). Aplicația o trimite cipului la citire (ecranul „Confirmă cu cipul”, `apps/mobile/src/app/scrutin/[id]/cip.tsx`; modulul Kotlin `readDocument(can, challenge)` din `apps/mobile/modules/evoting-nfc/.../EvotingNfcModule.kt`), cipul o semnează cu cheia lui secretă, iar serverul verifică semnătura (ECDSA sau RSA ISO 9796-2) cu cheia publică din DG15, al cărui hash e semnat de stat în SOD. Serverul consumă provocarea atomic (un singur `UPDATE … RETURNING`: doar pentru acest scrutin, nefolosită și neexpirată), înaintea înscrierii, deci o semnătură veche sau provocarea altui scrutin nu mai trec.
  - **Condiția: cipul trebuie să aibă DG15.** Politica per scrutin (`elections.active_auth`) decide ce se întâmplă cu documentele fără DG15: acceptate cu dovezile de la citire („Dacă e disponibilă”, implicit) sau refuzate cu `AA_UNSUPPORTED` („Obligatorie”). Celelalte coduri: `AA_CHALLENGE_REQUIRED` (lipsește provocarea), `AA_CHALLENGE_INVALID` (expirată, folosită, a altui scrutin sau alta decât cea semnată), `AA_INVALID` (lipsesc DG15 sau semnătura, ori semnătura nu trece), `AA_UNVERIFIABLE` (cheia sau semnătura nu pot fi înțelese, de exemplu o curbă necunoscută; doar la politica „Obligatorie”, altfel nu e luată drept dovadă de clonare). Rezultatul apare în înregistrare ca `chipCheck = "active-authentication-server"`. Dacă cartea electronică românească are DG15 în aplicația ICAO rămâne de văzut pe un document real (ANALIZA.md, punctul 18).
  - **Codul:** `apps/backend/src/registration/registration.service.ts` (provocarea și consumarea ei), `apps/backend/src/nfc/chip-auth.ts` (verificarea semnăturii), `packages/api/src/active-authentication.ts` (politica și mesajele). **Testele:** `apps/backend/test/active-auth.e2e.test.ts`, cinci cazuri: politica la creare și în configurare; cipul cu DG15 care semnează provocarea, de unică folosință; provocarea altui scrutin, una expirată, alta decât cea semnată sau o semnătură greșită, refuzate; documentul fără DG15 la cele două politici; scrutinele cu OCR, unde rămân dovezile de la citire. Plus `apps/backend/test/chip-auth.test.ts` pentru semnăturile ECDSA și RSA ISO 9796-2.
- **Chip Authentication:** e nerepudiabilă prin construcție, deci serverul nu o poate reface. Primește rezultatul de la aplicație și verifică doar că DG14 (cheia cipului) e semnat de stat.

O variantă complet verificabilă de server ar fi un server care joacă rolul terminalului, cu telefonul doar ca releu, ca la cartea de identitate germană (eID-Server).

### După audit: mecanismele adăugate în versiunea 1.0 (16 decembrie)

Pe lângă reparațiile A4 și A5, versiunea 1.0 a adăugat patru mecanisme, fiecare cu testele lui:

- **Jurnalul de audit cu lanț de hash-uri** (migrarea 013): append-only, iar hash-ul fiecărei intrări îl calculează un trigger din baza de date, cu aceeași codificare cu lungimi ca restul protocolului (`packages/crypto/src/audit-chain.ts`). Cine are acces direct la bază nu mai poate rescrie cine a închis sau a anulat votul fără să rupă lanțul, pe care verificatorul public îl reface.
- **Marca de timp RFC 3161 pe registru**, la închidere (migrarea 014, `packages/api/src/timestamp/`): o autoritate de marcare a timpului (implicit FreeTSA) semnează amprenta registrului de atunci. Verificatorul reface amprenta din registrul publicat și verifică semnătura CMS, scopul „timeStamping” al certificatului și lanțul până la rădăcina FreeTSA. Testat și pe un răspuns real al FreeTSA, păstrat ca fișier.
- **Auditul Benaloh pe alt dispozitiv** (migrarea 015): verificarea făcută chiar de telefonul auditat nu ajunge, pentru că un telefon compromis ar putea minți și acolo. Buletinul auditat se publică sub un cod scurt, iar site-ul reface criptarea pe alt dispozitiv. Serverul verifică doar forma, ca un buletin criptat greșit să rămână vizibil.
- **Pseudonimul CNP diferit la fiecare scrutin**: HMAC-SHA256(k, LP("evoting/v2/cnp-pseudonym", scrutin, CNP)). Cine vede baza nu mai poate lega aceeași persoană între scrutine. După perioada de contestații, datele de identitate se pot șterge definitiv (migrarea 016), fără efect asupra verificării publice.

## 4. Verificarea independentă: specificația, vectorii de test și al doilea verificator (18 decembrie)

Un singur verificator, scris de aceeași persoană ca restul codului, poate avea aceleași greșeli ca implementarea. De aceea, versiunea 1.0 are:

- **Specificația protocolului**, [`docs/SPECIFICATIE.md`](SPECIFICATIE.md): de sine stătătoare, cu tot ce trebuie pentru un verificator nou (codificările, hash-urile, fiecare dovadă cu domeniul și contextul ei, registrul, DKG, numărarea, jurnalul, marca de timp, pachetul de audit și regulile exacte ale celor opt pași).
- **Vectorii de test**, [`docs/test-vectors.json`](test-vectors.json), generați din implementarea reală de `scripts/test-vectors.mjs`, determinist: primitivele (cu vectorii oficiali din RFC 9496, anexa A, și RFC 8032, secțiunea 7.1, verificați întâi față de `@noble/curves`), codificările, dovezile, DKG, fișierul de cheie, două mărci de timp, două scrutine complete și 28 de variante modificate, fiecare cu starea așteptată a celor opt pași. CI-ul îi reface și îi compară (`node scripts/test-vectors.mjs --check`).
- **Al doilea verificator, în Python** ([`tools/verifier-python/`](../tools/verifier-python/README.md)), scris doar după specificație, fără cod comun: ristretto255, Ed25519 strict, toată logica protocolului, cu biblioteca standard; `cryptography` și `asn1crypto` doar pentru CMS și X.509. Trece pe toți vectorii (40 de teste unittest), iar la toate cele 30 de scrutine (2 de bază și 28 modificate) dă exact aceeași stare, pas cu pas, ca verificatorul în TypeScript. În CI, testul `apps/backend/test/python-verifier.e2e.test.ts` desfășoară un scrutin complet pe serverul real și pe PostgreSQL (ceremonia automată cu prag 2 din 3, revot, audit Benaloh, marca autorității de test, decriptarea a doi trustees, ștergerea GDPR); verificatorul în Python trece pe pachetul exportat (exit 0), pică pe unul cu un criptotext schimbat sau cu un rezultat falsificat (exit 1) și refuză datele care nu sunt un pachet de audit (exit 2).

**Ce a găsit.** Nicio greșeală în protocol sau în verificatorul public: la toți vectorii, cele două implementări sunt de acord. Trei lucruri mai mici, toate reparate:

1. Autoritatea de timp de test (`packages/api/src/timestamp/test-tsa.ts`) punea toate atributele numelui din certificate într-un singur SET, neordonat. E BER acceptat de pkijs, dar nu DER, iar `cryptography` (Rust) refuză certificatul. Reparat: câte un atribut în fiecare RDN, ca la autoritățile reale. FreeTSA, folosită în producție, nu era afectată.
2. pkijs scrie `eContent` din marca de timp ca OCTET STRING construit (din bucăți). E valid în CMS (BER, RFC 5652), dar clasele standard din `asn1crypto` îl acceptă doar primitiv. Specificația spune acum explicit că verificatorul trebuie să accepte ambele forme (§14), iar vectorii au câte o marcă din fiecare.
3. Funcția care copia octeții pentru WebCrypto în `packages/api/src/timestamp/` folosea `slice()`, care la un `Buffer` din Node nu copiază: o declarație dată ca `Buffer` ar fi fost hash-uită împreună cu tot bazinul de memorie, iar marca ar fi părut greșită. Aplicația trimite doar `Uint8Array`, deci nu era afectată; funcția copiază acum corect orice `Uint8Array`, cu un test de regresie.

**La verificarea finală** (scrutine reale pe server, cu FreeTSA), regula „ora mărcii nu poate fi mai veche decât ultimul buletin” s-a dovedit prea strictă: cu ceasul serverului cu o secundă înainte și închiderea imediat după ultimul vot, un server cinstit pica. Specificația (§16.3) și ambele verificatoare admit acum o diferență de cel mult 5 minute între cele două ceasuri; garanția mărcii (registrul cu acest hash exista la ora ei) nu depinde de ea.

**Limita.** Verificatorul în Python e o implementare independentă (alt limbaj, fără cod comun, scrisă după document), nu un auditor independent: l-a scris tot Claude. Prinde greșelile de implementare și ambiguitățile specificației, nu și o greșeală de proiectare pe care specificația ar descrie-o fidel.

## 5. Ce a trecut verificarea

| Verificat | Rezultat |
| --- | --- |
| Decodarea elementelor | Strictă. Punctele ristretto255 se decodează după RFC 9496 și se refuză orice codificare invalidă. Scalarii trebuie să fie sub q. Grupul are ordin prim, deci nu există componente de ordin mic. |
| Numerele aleatoare | Peste tot vin din `crypto.getRandomValues`: Node și browserul direct, telefonul prin `expo-crypto`, din sistemul de operare. Scalarii se obțin din 64 de octeți reduși modulo q (abatere 2⁻²⁵⁹). |
| Fiat-Shamir | În forma „tare”. Hash-ul conține toate elementele publice ale enunțului (generatorii, cheia, criptotextul, angajamentele), o etichetă de domeniu per tip de dovadă și contextul. Fiecare parte e prefixată cu lungimea ei. |
| Legarea dovezilor de context | Dovezile depind de scrutin, de cheia lui, de numărul de opțiuni, de credentialul alegătorului, de poziția opțiunii și de scrutinul de pe buletin. Atacul din Helios, în care buletinul altui alegător se copiază cu semnătura proprie, pică la dovezi (testul „un buletin copiat de pe board și semnat de alt credential e respins”). |
| Disjunctiva 0/1 și dovada sumei | Disjunctiva e construcția Cramer-Damgård-Schoenmakers standard: c₀ + c₁ = H(…), o ramură simulată. Suma (A, B − G) = (rG, rY) se dovedește pe tot buletinul sau pe fiecare scrutin de pe el. |
| Cheile trustees | Fiecare Yᵢ are o dovadă Schnorr legată de scrutin și de trustee, deci nu există chei „rogue”. Yᵢ = 0 e refuzat. |
| Decriptarea parțială | Fiecare decriptare are o dovadă Chaum-Pedersen că log_G(Yᵢ) = log_A(Dᵢ). Totalul e căutat doar între 0 și numărul de buletine numărate. |
| Pragul t-din-n | Angajamentele Feldman au Cᵢ₀ = Yᵢ. Părțile sunt mascate cu cheia Diffie-Hellman a perechii, cu domeniu separat pe scrutin, expeditor și destinatar. Contestațiile au o dovadă pentru cheia dezvăluită, deci nu pot fi inventate. Interpolarea Lagrange în 0 se face cu indici distincți, iar inversul e calculat prin Fermat. |
| Registrul | Lanțul de hash-uri pornește de la un hash propriu scrutinului. Fiecare intrare leagă poziția, hash-ul anterior, hash-ul buletinului și ora. Verificatorul cere ore crescătoare și în intervalul scrutinului. |
| Semnăturile | Buletinul, înregistrarea (semnată de autoritate) și autentificarea au mesaje cu etichete diferite (`evoting/v1/...`). ID-urile scrutinelor conțin doar `[a-z0-9-]`, deci separatorul `\|` nu poate crea ambiguități. |
| Datele personale și sesiunile | HMAC-SHA256 pe CNP, cu o cheie de 256 de biți ținută în afara bazei. Sesiunile sunt semnate HMAC și comparate cu `timingSafeEqual`. |
| Passive Authentication | Se verifică SOD-ul (CMS), hash-urile grupurilor de date, atributele semnate, semnătura Document Signer-ului, lanțul până la CSCA și perioadele de valabilitate. Pe 15 decembrie s-au adăugat DG14 și DG15. |

## 6. Ce ar adăuga un audit extern

- O privire nouă, fără ipotezele autorului; de exemplu, un al treilea verificator scris de altcineva doar după `docs/SPECIFICATIE.md` și verificat pe `docs/test-vectors.json`.
- Fuzzing pe toate intrările serverului: buletine, decriptări, pachete de audit.
- Măsurarea efectivă a scurgerilor prin timp, pe telefon și pe calculatorul trustee-ului.
- O analiză formală a protocolului complet: verificabilitate, confidențialitatea votului (ballot privacy), cu un instrument ca ProVerif sau Tamarin, cum s-a făcut pentru Belenios.

Raportul acesta e un punct de plecare pentru un asemenea audit: listează ipotezele, limitele asumate și testele care le acoperă.
