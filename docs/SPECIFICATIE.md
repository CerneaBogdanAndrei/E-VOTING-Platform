# Specificația protocolului de vot (versiunea 2)

Documentul descrie exact ce calculează sistemul și ce verifică verificatorul public, ca cineva să poată scrie un verificator independent doar din el, fără să citească codul. Verificatorul din `tools/verifier-python/` a fost scris așa, după acest document, iar `docs/test-vectors.json` are câte un vector pentru fiecare funcție de aici, generat din implementarea reală.

Implementarea de referință: `packages/crypto/src/` (primitivele, dovezile, registrul, numărarea, verificatorul public), `packages/api/src/` (fișierul de cheie, marca de timp, contractul HTTP) și `apps/backend/` (serverul, migrările SQL). Unde textul și codul s-ar contrazice, e o greșeală de raportat: vectorii de test sunt verificați în CI față de ambele implementări (JavaScript și Python).

Cuvintele „trebuie” și „nu trebuie” sunt obligatorii; „poate” e opțional. Toate textele se codifică în UTF-8.

## Cuprins

1. [Notații și versiuni](#1-notații-și-versiuni)
2. [Grupul: ristretto255](#2-grupul-ristretto255)
3. [Codificări și hash-uri](#3-codificări-și-hash-uri)
4. [Ed25519](#4-ed25519)
5. [ElGamal exponențial](#5-elgamal-exponențial)
6. [Dovezile zero-knowledge](#6-dovezile-zero-knowledge)
7. [Scrutinul și buletinul](#7-scrutinul-și-buletinul)
8. [Registrul (bulletin board)](#8-registrul-bulletin-board)
9. [Trustees: cheile și angajamentele](#9-trustees-cheile-și-angajamentele)
10. [Trustees t-din-n: generarea distribuită a cheii](#10-trustees-t-din-n-generarea-distribuită-a-cheii)
11. [Numărarea și decriptarea](#11-numărarea-și-decriptarea)
12. [Autoritatea de înregistrare, autentificarea și pseudonimul CNP](#12-autoritatea-de-înregistrare-autentificarea-și-pseudonimul-cnp)
13. [Jurnalul de audit](#13-jurnalul-de-audit)
14. [Marca de timp RFC 3161](#14-marca-de-timp-rfc-3161)
15. [Pachetul de audit](#15-pachetul-de-audit)
16. [Algoritmul verificatorului public](#16-algoritmul-verificatorului-public)
17. [Auditul unui buletin (provocarea Benaloh)](#17-auditul-unui-buletin-provocarea-benaloh)
18. [Fișierul de cheie al trustee-ului](#18-fișierul-de-cheie-al-trustee-ului)
19. [Vectorii de test](#19-vectorii-de-test)
20. [Anexa A: ristretto255 pe scurt](#anexa-a-ristretto255-pe-scurt)

---

## 1. Notații și versiuni

- `q = 2²⁵² + 27742317777372353535851937790883648493` (ordinul grupului; același număr cu `L` din Ed25519).
- `G`: generatorul ristretto255. Grupul se scrie aditiv: `xG` e înmulțirea punctului `G` cu scalarul `x`, `O` e identitatea.
- `‖` lipește octeți; `[a, b, …]` e o listă de texte.
- `H(m)` = SHA-256, `H512(m)` = SHA-512 (FIPS 180-4).
- „hex”: litere mici `0-9a-f`, câte două cifre pe octet. Un verificator **trebuie** să trateze hex-ul cu litere mari ca nevalid acolo unde decodează un scalar, un punct, o semnătură sau o cheie (excepție: angajamentul cheii trustee-ului se compară după conversia în litere mici, §9.2, și hash-ul publicat independent, §16.2).
- `ID` de scrutin, de trustee, de candidat: texte oarecare, folosite exact cum apar în pachetul de audit.

**Versiunea protocolului** (`election.protocolVersion`): 1 pentru scrutinele create înainte de versiunea 1.0 a aplicației, 2 pentru cele noi. Diferențele: la protocolul 2 trustees publică întâi un angajament al cheii (§9.2), jurnalul de audit are lanț de hash-uri (§13), registrul primește o marcă de timp la închidere (§14), iar pseudonimul CNP diferă de la un scrutin la altul (§12.3). Lipsa câmpului înseamnă 1. Totul din restul documentului e la fel la ambele versiuni.

## 2. Grupul: ristretto255

Toate calculele cu chei, criptotexte și dovezi se fac în grupul ristretto255 (RFC 9496): un grup de ordin prim `q`, construit peste curba Edwards25519, fără cofactor. Orice element decodat cu succes aparține grupului, deci nu mai e nevoie de verificări de subgrup.

### 2.1 Punctele

- Codificarea unui punct: cei 32 de octeți ai codificării ristretto255 (RFC 9496, §4.3.2), scriși hex (64 de caractere).
- Decodarea (RFC 9496, §4.3.1) **trebuie** să refuze orice șir care nu e codificarea canonică a unui element: lungime diferită de 32 de octeți, `s ≥ p`, `s` negativ (impar), `x²` care nu e pătrat, `x·y` negativ sau `y = 0`. Vectorii din RFC 9496, anexa A.2, sunt în `group.invalidPoints`.
- Identitatea `O` se codifică prin 32 de octeți zero.
- `G` = `e2f2ae0a6abc4e71a884a961c500515f58e30b6aa582dd8db6a65945e08d2d76` (punctul de bază Ed25519, codificat ristretto255).
- Două puncte sunt egale dacă și numai dacă au aceeași codificare.

Anexa A rezumă formulele, cu constantele lor.

### 2.2 Scalarii

- Un scalar e un întreg din `[0, q)`, codificat ca 32 de octeți **little-endian**, apoi hex (64 de caractere).
- Decodarea e strictă: exact 64 de caractere hex cu litere mici, iar valoarea **trebuie** să fie `< q`; altfel datele sunt nevalide (nu se reduc mod q).
- Cei care produc date aleg scalarii aleatori din 64 de octeți aleatori citiți little-endian și reduși mod q (abaterea de la uniform e 2⁻²⁵⁹). Cheile secrete și numerele aleatoare ale criptării sunt nenule. Un verificator nu are nevoie de aleator.

## 3. Codificări și hash-uri

### 3.1 JSON-ul canonic

`canonicalJson(v)` scrie o valoare JSON, determinist:

- `null`, `true`, `false` ca atare;
- numerele ca în `JSON.stringify` din JavaScript. Protocolul pune în hash-uri doar întregi nenegativi mai mici decât 2⁵³ (de exemplu `v`, `seq`, parametrii scrypt), care se scriu în zecimal, fără semn, fără zerouri la început și fără exponent. Numerele nefinite sunt refuzate;
- șirurile ca în `JSON.stringify`: între ghilimele; se scapă doar `"` (`\"`), `\` (`\\`) și caracterele de control U+0000…U+001F (`\b`, `\t`, `\n`, `\f`, `\r` pentru cele cinci care au formă scurtă, altfel `\u00XX` cu cifre hex mici). Restul (inclusiv U+007F, U+2028, U+2029, literele cu diacritice și emoji) rămâne neschimbat, în UTF-8;
- listele: `[` + elementele canonice despărțite prin `,` + `]`;
- obiectele: cheile sortate crescător după **unitățile UTF-16** (comparația `<` a șirurilor din JavaScript, nu ordinea punctelor de cod Unicode: de exemplu `"𝒜"` (perechea surogat D835 DC9C) vine înaintea lui `"ﬀ"` (FB00)), apoi `{` + `"cheie":valoare` despărțite prin `,` + `}`. Nu există spații nicăieri. O cheie cu valoarea `undefined` (doar în JavaScript) se omite.

`hashObject(v) = hex(H(UTF-8(canonicalJson(v))))`.

### 3.2 Lungime-prefix (LP)

`LP(p₁, …, pₖ) = len(p₁) ‖ UTF-8(p₁) ‖ … ‖ len(pₖ) ‖ UTF-8(pₖ)`, unde `len(p)` e numărul de **octeți** UTF-8 ai lui `p`, ca întreg fără semn pe 4 octeți **big-endian**. `LP()` (fără părți) e șirul vid.

`hashParts(p₁, …, pₖ) = hex(H(LP(p₁, …, pₖ)))`.

### 3.3 Provocarea Fiat-Shamir: `hashToScalar`

```
hashToScalar(domeniu, [p₁, …, pₖ]):
  text = join("|", [ str(n₀) + ":" + domeniu, str(n₁) + ":" + p₁, …, str(nₖ) + ":" + pₖ ])
  return LE(H512(UTF-8(text))) mod q
```

unde `nᵢ` e **lungimea JavaScript** a textului (numărul de unități UTF-16, nu de octeți și nici de puncte de cod: `"ț"` are lungimea 1, `"💡"` lungimea 2), scrisă în zecimal, iar `LE(…)` citește cei 64 de octeți ca întreg little-endian. Punctele intră în părți ca hex (§2.1), scalarii la fel (§2.2).

### 3.4 HMAC

`HMAC-SHA256(k, m)` din RFC 2104; cheia `k` e dată în hex și se decodează în octeți.

## 4. Ed25519

Credentialele alegătorilor și autoritatea de înregistrare folosesc semnături Ed25519 (RFC 8032, varianta pură, fără context). Cheile publice și semnăturile sunt hex (32, respectiv 64 de octeți). Mesajele semnate sunt texte, semnate ca octeți UTF-8.

Verificarea **trebuie** să fie cea strictă (implementarea de referință: `ed25519.verify(sig, msg, pk, { zip215: false })` din `@noble/curves` 2.x):

1. `pk` are exact 32 de octeți, semnătura exact 64; altfel semnătura e nevalidă (fără excepție).
2. `A = decode(pk)`, `R = decode(sig[0..32])`, cu decodarea din RFC 8032 §5.1.3 și în plus: `y < p` (codificările cu `y ≥ p` sunt refuzate) și refuzul punctului cu `x = 0` și bitul de semn 1. Orice eșec ⇒ semnătura e nevalidă.
3. `S = LE(sig[32..64])`; dacă `S ≥ L` (`L = q`), semnătura e nevalidă.
4. Dacă `A` e de ordin mic (`[8]A = O`), semnătura e nevalidă.
5. `k = LE(H512(sig[0..32] ‖ pk ‖ mesaj)) mod L` (octeții exacți primiți, nu re-codificați).
6. Semnătura e validă dacă și numai dacă `[8]([S]B − R − [k]A) = O` (ecuația **cu** cofactor; `B` e punctul de bază Ed25519).

`R` poate fi de ordin mic; nu se cere nicio altă verificare.

**Cheile de credential** acceptate de server la înregistrare (`isCredentialPubkey`) sunt în plus fără torsiune: decodare strictă, nu de ordin mic și `[L]A = O`. Verificatorul public nu le reverifică; serverul le refuză la înregistrare.

## 5. ElGamal exponențial

Cheia publică a scrutinului e `Y` (un punct). Criptarea mesajului întreg mic `m` cu scalarul aleator nenul `r`:

```
Enc(m; r) = (A, B) = (rG, mG + rY)
```

În JSON, un criptotext e `{"a": hex(A), "b": hex(B)}`. Suma a două criptotexte, componentă cu componentă, criptează suma mesajelor. `0·G = O`.

## 6. Dovezile zero-knowledge

Toate sunt Σ-protocoale făcute neinteractive prin Fiat-Shamir „tare”: provocarea e `hashToScalar(domeniu, context ‖ elementele publice ‖ angajamentele)`, cu contextul **la început**. Scalarii din dovezi se decodează strict (§2.2); un scalar nevalid face dovada nevalidă.

| Domeniu | Folosit la |
|---|---|
| `evoting/v1/trustee-key` | dovada Schnorr a cheii unui trustee (§9.1) |
| `evoting/v1/ballot-01` | disjunctiva „0 sau 1” a fiecărui criptotext din buletin (§7.3) |
| `evoting/v1/ballot-sum` | dovada că suma voturilor unui scrutin de pe buletin e 1 (§7.3) |
| `evoting/v1/partial-decryption` | decriptarea parțială a unui trustee (§11.2) |
| `evoting/v1/dkg-share` | masca părților criptate din DKG (§10.2) |
| `evoting/v1/dkg-complaint` | dovada cheii comune dintr-o contestație DKG (§10.4) |

### 6.1 Schnorr: „știu x cu Y = xG”

Dovada: `{"c": hex, "s": hex}`.

```
verifySchnorr(domeniu, context, Y, {c, s}):
  t = sG − cY
  return hashToScalar(domeniu, context ‖ [hex(G), hex(Y), hex(t)]) = c
```

(Producere: `k` aleator, `t = kG`, `c` = hash-ul de mai sus, `s = k + c·x mod q`.)

### 6.2 Chaum-Pedersen: „U = wG și V = wH cu același w”

Dovada: `{"c": hex, "s": hex}`.

```
verifyEqualLogs(domeniu, context, H, U, V, {c, s}):
  t₁ = sG − cU
  t₂ = sH − cV
  return hashToScalar(domeniu, context ‖ [hex(G), hex(H), hex(U), hex(V), hex(t₁), hex(t₂)]) = c
```

### 6.3 Disjunctiva 0/1: „(A, B) criptează 0 sau 1 cu cheia Y”

Dovada: `{"c0", "c1", "s0", "s1"}` (scalari hex). Ramura `j` afirmă că `(A, B − jG) = (rG, rY)`.

```
verifyZeroOne(context, Y, A, B, {c0, c1, s0, s1}):
  t₁⁰ = s0·G − c0·A        t₂⁰ = s0·Y − c0·B
  t₁¹ = s1·G − c1·A        t₂¹ = s1·Y − c1·(B − G)
  c = hashToScalar("evoting/v1/ballot-01", context ‖ [hex(Y), hex(A), hex(B), hex(t₁⁰), hex(t₂⁰), hex(t₁¹), hex(t₂¹)])
  return (c0 + c1) mod q = c
```

Atenție: aici `G` **nu** intră în hash (spre deosebire de §6.1 și §6.2).

## 7. Scrutinul și buletinul

### 7.1 Opțiunile și scrutinele de pe buletin

Un buletin are `n` opțiuni (candidați, inclusiv „vot alb” dacă există), numerotate cu poziția `0 … n−1`. Opțiunile pot fi împărțite în mai multe scrutine de pe același buletin (de exemplu Consiliul și Senatul), una după alta: `contests = [k₁, k₂, …]`, cu `Σkᵢ = n`, fiecare `kᵢ ≥ 1`. Cu un singur scrutin, `contests = [n]`. Intervalul scrutinului `i` e `[k₁ + … + kᵢ₋₁, k₁ + … + kᵢ)`. Alegătorul alege exact o opțiune în fiecare scrutin.

În pachetul de audit, fiecare candidat are `position` și `contest` (indicele scrutinului, 0 dacă lipsește). După sortarea candidaților după `position`, opțiunile aceluiași scrutin **trebuie** să fie consecutive, iar scrutinele numerotate `0, 1, 2, …` în ordine; altfel verificatorul raportează o eroare de așezare (§16.5).

### 7.2 Contextul buletinului

```
context(e, cred) = [electionId, hex(Y), str(n), cred]                       dacă e un singur scrutin
                 = [electionId, hex(Y), str(n), cred, "contests:k₁,k₂,…"]   dacă sunt mai multe
```

`cred` e cheia publică a credentialului (hex), `str(n)` numărul de opțiuni în zecimal.

### 7.3 Criptotextele și dovezile

Buletinul are câte un criptotext pe opțiune: `ciphertexts[j] = Enc(mⱼ; rⱼ)`, cu `mⱼ = 1` pentru opțiunile alese și `0` pentru celelalte. Dovezile (`proofs`):

- `choices[j]`: disjunctiva 0/1 a criptotextului `j`, cu contextul `context ‖ [str(j)]`;
- un singur scrutin: `sum` = Chaum-Pedersen cu domeniul `evoting/v1/ballot-sum`, contextul `context`, `H = Y`, `U = ΣAⱼ`, `V = ΣBⱼ − G` (deci suma criptează 1); câmpul `sums` **nu trebuie** să existe;
- mai multe scrutine: `sums[i]`, câte una pentru fiecare scrutin `i`, la fel dar doar peste opțiunile scrutinului și cu contextul `context ‖ ["contest:" + str(i)]`; câmpul `sum` **nu trebuie** să existe (sau trebuie să fie fals).

### 7.4 Semnătura și hash-ul buletinului

```
digest      = hashObject({electionId, credentialPubkey, ciphertexts, proofs})
mesaj       = "evoting/v1/ballot|" + digest
signature   = Ed25519(cheia secretă a credentialului, UTF-8(mesaj))
ballotHash  = hashObject({electionId, credentialPubkey, ciphertexts, proofs, signature})
```

Obiectele `ciphertexts` și `proofs` intră exact cum sunt în buletin (în JSON canonic). La verificare, `electionId` e întotdeauna ID-ul scrutinului verificat, nu un câmp din intrarea de pe registru.

Un buletin e valid dacă: are `n` criptotexte și `n` dovezi 0/1, forma corectă a dovezii sumei (§7.3), semnătura validă (§4) și toate dovezile valide. Eligibilitatea credentialului se verifică separat (§16.4).

## 8. Registrul (bulletin board)

Registrul e o listă append-only. Intrarea `seq` (de la 1) are câmpurile: `seq`, `hash`, `prevHash`, `ballotHash`, `credentialPubkey`, `ciphertexts`, `proofs`, `signature`, `receivedAt`.

```
genesis(e)   = hashObject({"v": 1, "kind": "genesis", "electionId": e, "prev": "0" × 64})
prevHash₁    = genesis(e);   prevHashₛ = hashₛ₋₁
hashₛ        = hashObject({"v": 1, "electionId": e, "seq": s, "prevHash": prevHashₛ, "ballotHash": ballotHashₛ, "receivedAt": receivedAtₛ})
```

`receivedAt` e textul exact publicat (serverul scrie ISO 8601 UTC cu milisecunde, `AAAA-LL-ZZTHH:MM:SS.mmmZ`); intră în hash ca text, nu ca dată. `hashₛ` e **codul de urmărire** primit de alegător. Ultimul hash (`head`) e cel al ultimei intrări, sau `genesis(e)` la un registru gol.

**Revotul** (`allowRevote`, „ultimul vot contează”): un credential poate apărea de mai multe ori. Se numără doar ultimul lui buletin: `countedEntries(board)` păstrează, în ordinea de pe registru, intrările pentru care nu mai există o intrare ulterioară cu același `credentialPubkey`. Fără revot se numără toate intrările (iar un credential repetat e o eroare, §16.4).

Două buletine reale nu au niciodată aceleași criptotexte (sunt aleatoare). Un buletin vechi repus pe registru (care, la revot, ar înlocui votul mai nou al alegătorului) se recunoaște după criptotextele identice (§16.4).

## 9. Trustees: cheile și angajamentele

### 9.1 Cheia unui trustee

Trustee-ul `i` alege `xᵢ` (nenul), publică `Yᵢ = xᵢG` și dovada Schnorr `keyProof` cu domeniul `evoting/v1/trustee-key` și contextul `[electionId, trusteeId]`. O cheie `Yᵢ = O` e nevalidă. Cheia scrutinului:

```
Y = Y₁ + Y₂ + … + Yₙ
```

(sumă în ordinea trustees, dar rezultatul nu depinde de ordine), publicată ca `election.publicKey`.

### 9.2 Angajamentul cheii (protocolul 2)

Înainte să-și dezvăluie cheia, fiecare trustee publică:

```
keyCommitment = hashParts("evoting/v2/trustee-key-commitment", electionId, trusteeId, hex(Yᵢ), keyProof.c, keyProof.s)
```

Serverul acceptă cheile doar după ce toți și-au publicat angajamentul; verificatorul compară angajamentul publicat (convertit în litere mici) cu cel recalculat și verifică în jurnal (§13) că toate angajamentele au fost înregistrate înaintea primei chei. Așa, ultimul trustee nu își poate alege cheia după ce le-a văzut pe ale celorlalți.

## 10. Trustees t-din-n: generarea distribuită a cheii

Cu un prag `t` (`election.threshold`, `1 ≤ t ≤ n`), oricare `t` trustees pot decripta, iar `t − 1` nu află nimic. Trustees au indicii `1 … n`, în ordinea din `election.trustees`. Cheile `xᵢ`, `Yᵢ` și `Y` sunt cele de la §9.

### 10.1 Runda a doua: împărțirea

Trustee-ul `i` alege polinomul `fᵢ(z) = xᵢ + aᵢ₁z + … + aᵢ,ₜ₋₁zᵗ⁻¹ mod q` (coeficienți aleatori nenuli) și publică `dkg = {commitments, shares}`:

- `commitments[k] = hex(aᵢₖG)`, `k = 0 … t−1`, cu `aᵢ₀ = xᵢ` (deci `commitments[0] = hex(Yᵢ)`);
- `shares`: pentru fiecare trustee `j` (inclusiv el însuși), `{"to": trusteeIdⱼ, "value": hex(sᵢⱼ + maskᵢⱼ mod q)}`, cu `sᵢⱼ = fᵢ(j)`.

### 10.2 Masca

```
Kᵢⱼ    = xᵢYⱼ = xⱼYᵢ                      (cheia comună Diffie-Hellman)
maskᵢⱼ = hashToScalar("evoting/v1/dkg-share", [electionId, trusteeIdᵢ, trusteeIdⱼ, hex(Kᵢⱼ)])
```

### 10.3 Runda a treia: verificarea și confirmarea

Trustee-ul `j` scoate masca, `sᵢⱼ = value − maskᵢⱼ mod q`, și verifică `sᵢⱼG = Σₖ commitments[k]·jᵏ` (cu `jᵏ` calculat mod q). Dacă trec toate părțile, confirmă (`dkgConfirmed = true`); altfel depune o contestație.

Ce poate verifica oricine la o împărțire publicată (`checkDealing`): `commitments` are exact `t` puncte valide, `commitments[0] = Yᵢ`, `shares` are exact câte o intrare pentru fiecare trustee (mulțimea valorilor `to` e exact mulțimea ID-urilor) și fiecare `value` e un scalar valid.

### 10.4 Contestația

Contestația lui `j` împotriva lui `i`: `{against: trusteeIdᵢ, sharedKey: hex(Kᵢⱼ), proof}`, unde `proof` e Chaum-Pedersen (§6.2) cu domeniul `evoting/v1/dkg-complaint`, contextul `[electionId, trusteeIdⱼ, trusteeIdᵢ]`, `H = Yᵢ`, `U = Yⱼ`, `V = Kᵢⱼ`. Dacă dovada trece, oricine deschide partea cu `Kᵢⱼ`; contestația e întemeiată dacă partea **nu** corespunde angajamentelor. O contestație oprește ceremonia (serverul o înregistrează în jurnal ca `trustee.complaint`).

### 10.5 Cheile de verificare și decriptarea

Trustee-ul `j` are `x′ⱼ = Σᵢ sᵢⱼ mod q` (`= F(j)`, unde `F = Σfᵢ` și `F(0) = Σxᵢ`). Cheia lui de verificare se calculează public:

```
Y′ⱼ = Σᵢ Σₖ commitmentsᵢ[k]·jᵏ
```

La numărare, `j` decriptează parțial cu `x′ⱼ`, iar dovada se verifică față de `Y′ⱼ` (§11.2). Coeficienții Lagrange în 0 pentru mulțimea de indici `S`:

```
λⱼ = Πₘ∈S, m≠j  m · (m − j)⁻¹  mod q
```

(inversul mod q, de exemplu prin `a^(q−2) mod q`; `m − j` poate fi negativ și se reduce mod q).

## 11. Numărarea și decriptarea

### 11.1 Agregatul

Pentru fiecare opțiune `j`, agregatul e suma criptotextelor buletinelor numărate (§8):

```
(Aⱼ, Bⱼ) = (Σ Aₖⱼ, Σ Bₖⱼ)     peste k ∈ countedEntries(board)
```

Un registru gol dă `(O, O)`. Serverul publică agregatul la închidere (`tally.aggregate`).

### 11.2 Decriptarea parțială

Trustee-ul `i` publică `{trusteeId, shares, proofs}` cu `shares[j] = hex(Dᵢⱼ)`, `Dᵢⱼ = xᵢAⱼ` (la t-din-n, `x′ᵢ`), și `proofs[j]` = Chaum-Pedersen cu domeniul `evoting/v1/partial-decryption`, contextul `[electionId, trusteeId, str(j)]`, `H = Aⱼ`, `U = Yᵢ` (la t-din-n, `Y′ᵢ`), `V = Dᵢⱼ`. Câte un element pentru fiecare opțiune, în ordinea pozițiilor.

### 11.3 Combinarea și totalurile

```
n-din-n:   TⱼG = Bⱼ − Σᵢ Dᵢⱼ                  (toți trustees)
t-din-n:   TⱼG = Bⱼ − Σᵢ∈S λᵢDᵢⱼ              (S = trustees care au decriptat, |S| ≥ t, λ după indicii lor)
```

`Tⱼ` se află prin căutare în `[0, N]`, unde `N` e numărul de buletine numărate (implementarea de referință folosește baby-step giant-step cu pasul `⌈√(N+1)⌉`). Dacă nu există `Tⱼ` în interval, decriptarea e greșită.

## 12. Autoritatea de înregistrare, autentificarea și pseudonimul CNP

### 12.1 Semnătura autorității de înregistrare

Autoritatea de înregistrare (separată de urnă, cu cheia Ed25519 `registrarPublicKey`) semnează fiecare credential înregistrat:

```
mesaj = "evoting/v1/registration|" + electionId + "|" + credentialPubkey
```

Dacă `election.registrarPublicKey` există, fiecare înregistrare publică **trebuie** să aibă `registrarSignature` validă.

### 12.2 Autentificarea alegătorului

Pentru a vota, aplicația semnează provocarea serverului: `"evoting/v1/auth|" + electionId + "|" + credentialPubkey + "|" + nonce`. Nu apare în pachetul de audit (e doar între aplicație și server).

### 12.3 Pseudonimul CNP

Serverul nu păstrează CNP-ul, ci:

```
protocolul 2:  HMAC-SHA256(k, LP("evoting/v2/cnp-pseudonym", electionId, CNP))     (hex)
protocolul 1:  HMAC-SHA256(k, UTF-8(CNP))
```

cu cheia secretă `k` a serverului (`CNP_HMAC_KEY`). Nu apare în pachetul de audit; după perioada de contestații, pseudonimele și legătura persoană–credential se șterg (GDPR), iar registrul rămâne verificabil.

## 13. Jurnalul de audit

Fiecare scrutin are un lanț propriu (acțiunile fără scrutin, de exemplu membrii comisiei, au unul comun, cu `e = ""`). Lanțul îl calculează baza de date, într-un trigger (migrarea 013).

```
genesis(e)       = hashParts("evoting/v2/audit-genesis", e)
prevHash₁        = genesis(e);   prevHashₛ = hashₛ₋₁
hashₛ            = hashParts("evoting/v2/audit", e, str(seq), prevHash, actor, action, payload, createdAt)
```

Intrarea publicată: `{seq, actor, action, payload, createdAt, prevHash, hash}`. `payload` e textul JSON exact, așa cum l-a scris baza de date (sau `""` fără detalii); verificatorul nu îl reformatează. `createdAt` e ISO 8601 UTC cu milisecunde. `actor` are forma `comisie:<nume>` (un membru al comisiei), `trustee:<trusteeId>`, `server` (acțiunile automate: închiderea la `closesAt`, marca de timp) sau `alegător`.

Acțiunile folosite de verificator: `trustee.commit` (angajamentul cheii) și `trustee.key` (dezvăluirea), cu `actor = "trustee:" + trusteeId`. Altele, doar informative (de exemplu): `election.create`, `election.update`, `election.open`, `election.close`, `election.cancel`, `trustee.dealing`, `trustee.confirm`, `trustee.complaint`, `tally.partial`, `tally.result`, `board.timestamp`, `election.purge`, `voters.electronic`, `action.requested`, `action.approved`, `action.failed`.

## 14. Marca de timp RFC 3161

La închiderea votului (protocolul 2), serverul cere unei autorități de marcare a timpului (TSA; implicit FreeTSA) să semneze declarația registrului:

```
declarație = LP("evoting/v2/board-timestamp", electionId, str(boardSeq), boardHead)
amprentă   = H(declarație)
```

unde `boardSeq` e numărul ultimei intrări de la închidere (0 la un registru gol) și `boardHead` hash-ul ei (`genesis(e)` la un registru gol). Cererea RFC 3161 are `messageImprint` = SHA-256(declarație), un nonce și `certReq = true`.

În pachetul de audit, `timestamp = {boardSeq, boardHead, tsaUrl, token, genTime}`, cu `token` = TimeStampToken-ul (CMS `ContentInfo` cu `SignedData`, conținutul `TSTInfo`), DER în base64, și `genTime` ora semnată (ISO 8601).

Verificarea mărcii (`verifyTimestampToken`), cu o listă de certificate rădăcină de încredere:

1. `ContentInfo.contentType = id-signedData` (1.2.840.113549.1.7.2), `eContentType = id-ct-TSTInfo` (1.2.840.113549.1.9.16.1.4), iar `TSTInfo.messageImprint.hashAlgorithm` = SHA-256 (2.16.840.1.101.3.4.2.1). Altfel marca nu se poate citi. CMS e BER (RFC 5652): `eContent` poate fi un OCTET STRING primitiv sau construit (din bucăți), iar valoarea lui e concatenarea bucăților; un verificator **trebuie** să le accepte pe amândouă (FreeTSA scrie forma primitivă, autoritatea de test pe cea construită).
2. `TSTInfo.messageImprint.hashedMessage` **trebuie** să fie `H(declarație)`.
3. Semnătura primului `SignerInfo`: dacă are atribute semnate, `content-type` = id-ct-TSTInfo, `message-digest` = hash-ul (cu `digestAlgorithm`) octeților `eContent`, iar semnătura acoperă codificarea DER a atributelor ca `SET OF`; fără atribute semnate, semnătura acoperă `eContent`. Cheia: certificatul semnatarului, găsit în `SignedData.certificates` după `sid` (emitent și număr de serie, sau identificatorul cheii).
4. Certificatul semnatarului **trebuie** să se lege, prin certificate din `SignedData.certificates`, de unul dintre certificatele rădăcină de încredere: fiecare semnat de următorul (cu emitentul egal cu subiectul lui), fiecare emitent cu `basicConstraints.cA = true`, toate valabile la `genTime`.
5. Certificatul semnatarului **trebuie** să aibă `extendedKeyUsage` cu `id-kp-timeStamping` (1.3.6.1.5.5.7.3.8).
6. `genTime` din pachet **trebuie** să fie aceeași oră cu `TSTInfo.genTime` (comparate ca momente, la milisecundă).

Rădăcina FreeTSA e în `packages/api/src/timestamp/freetsa-root.pem`. Testele folosesc o autoritate de test (`@evoting/api/timestamp/test-tsa`), cu propria rădăcină, dată verificatorului explicit.

## 15. Pachetul de audit

`GET /elections/:id/audit-bundle` întoarce, dintr-un singur instantaneu al bazei (REPEATABLE READ), tot ce trebuie verificatorului. Aceleași date, în flux (NDJSON), la `GET /elections/:id/audit-bundle/stream`: prima linie `{"header": {…tot în afară de board…}}`, apoi câte o linie `{"entry": {…}}` pentru fiecare intrare, în ordinea `seq`; un flux cu mai puține intrări decât `header.head.seq` e incomplet.

```jsonc
{
  "election": {
    "id": "…",
    "title": "…",
    "status": "draft | open | closed | tallied | cancelled",
    "protocolVersion": 2,
    "opensAt": "2026-12-18T08:30:00.000Z",
    "closesAt": "2026-12-18T18:00:00.000Z",
    "publicKey": "hex(Y) sau null",
    "contests": [{ "id": "…", "title": "Consiliul", "position": 0 }],
    "candidates": [{ "id": "…", "name": "Ana", "position": 0, "contest": 0, "kind": "candidate | blank", "description": "…" }],
    "trustees": [
      {
        "id": "…",
        "name": "…",
        "publicKeyShare": "hex(Yᵢ) sau null",
        "keyProof": { "c": "…", "s": "…" },
        "keyCommitment": "hex sau null",
        "dkg": { "commitments": ["…"], "shares": [{ "to": "…", "value": "…" }] },
        "dkgConfirmed": true,
        "verificationKey": "hex(Y′ⱼ) sau null"
      }
    ],
    "threshold": null,
    "allowRevote": false,
    "registrarPublicKey": "hex sau null"
    // plus câmpuri informative: requireNfc, activeAuthentication, quorum, cancellation, purgedAt, purgeAvailableAt, stats
  },
  "registrations": [{ "credentialPubkey": "…", "registrarSignature": "…", "method": "nfc | ocr", "trustLevel": "…", "registeredAt": "…" }],
  "board": [{ "seq": 1, "hash": "…", "prevHash": "…", "ballotHash": "…", "credentialPubkey": "…", "ciphertexts": [], "proofs": {}, "signature": "…", "receivedAt": "…" }],
  "tally": { "aggregate": [{ "a": "…", "b": "…" }], "partials": [{ "trusteeId": "…", "shares": [], "proofs": [] }] },
  "result": { "electionId": "…", "counts": [{ "candidateId": "…", "votes": 3 }], "totalBallots": 5, "publishedAt": "…" },
  "head": { "seq": 5, "hash": "…" },
  "auditLog": [{ "seq": 1, "actor": "…", "action": "…", "payload": "…", "createdAt": "…", "prevHash": "…", "hash": "…" }],
  "timestamp": { "boardSeq": 5, "boardHead": "…", "tsaUrl": "https://freetsa.org/tsr", "token": "base64", "genTime": "…" }
}
```

Pentru verificare contează doar câmpurile din §16; celelalte (`kind`, `description`, `method`, `stats`, `verificationKey`, `head` etc.) sunt informative: verificatorul recalculează singur cheile de verificare și ultimul hash. `tally` e `null` (sau are `aggregate: null`) cât timp votul e deschis, `result` e `null` până la publicare, `timestamp` e `null` până când autoritatea de timp răspunde. Câmpurile lipsă se tratează ca `null`; `threshold` lipsă = n-din-n, `allowRevote` lipsă = fals, `protocolVersion` lipsă = 1.

Alte rute publice utile: `GET /elections/:id/board-head` (ultimul hash, de publicat independent), `GET /elections/:id/board/:hash` (o intrare după codul de urmărire), `GET /elections/:id/audited-ballots/:code` (§17).

## 16. Algoritmul verificatorului public

Verificatorul primește pachetul (§15) și, opțional, un hash publicat independent pentru o intrare (`seq`, `hash`), lista rădăcinilor de încredere pentru marca de timp și opțiunea „marcă obligatorie”. Raportul are opt pași, mereu în această ordine, fiecare cu starea `ok`, `fail` sau `skipped`, cu detalii și cu locul exact al fiecărei probleme. Verificarea **trece** dacă niciun pas nu are starea `fail`. Un pas pornește `ok` și devine `fail` la prima problemă; problemele nu opresc verificarea (datele malformate dintr-o intrare se raportează ca problemă la acea intrare, nu ca excepție).

| # | id | Titlu |
|---|---|---|
| 0 | `keys` | Cheile trustees și cheia scrutinului |
| 1 | `chain` | Lanțul de hash-uri al registrului |
| 1b | `timestamp` | Marca de timp de la închidere (RFC 3161) |
| 2 | `credentials` | Semnăturile și credentialele înregistrate |
| 3 | `proofs` | Dovezile zero-knowledge ale buletinelor |
| 4 | `aggregate` | Agregatul homomorf, recalculat de la zero |
| 5 | `decryption` | Decriptările parțiale și rezultatul |
| 6 | `audit` | Jurnalul de audit, cu lanțul lui de hash-uri |

Notații: `e = election.id`, `P = protocolVersion` (lipsă = 1), `t = threshold` (lipsă sau null = n-din-n), `revote = (allowRevote = true)`, `finished = status ∈ {closed, tallied}`, `cancelled = (status = cancelled)`. Candidații se sortează după `position`; `n` = numărul lor. Datele (`receivedAt`, `createdAt`, `genTime`, `opensAt`, `closesAt`) se compară ca momente (milisecunde de la 1970); o dată care nu se poate citi e o problemă.

### 16.1 Pasul 0: cheile

1. Fără niciun trustee: problemă (cheia nu poate fi verificată).
2. Pentru fiecare trustee: lipsește `publicKeyShare` sau `keyProof` ⇒ problemă (dar la un scrutin în configurare, `status = draft`, doar „în așteptare”: trustees își trimit cheile pe rând); altfel cheia trebuie să se decodeze, să nu fie `O`, iar dovada Schnorr (§9.1) să treacă.
3. Dacă `P ≥ 2`, pentru fiecare trustee care are cheie și dovadă: lipsește `keyCommitment` ⇒ problemă; altfel `keyCommitment` (în litere mici) trebuie să fie egal cu angajamentul recalculat (§9.2).
4. Dacă pasul e încă `ok` și sunt chei în așteptare: pasul devine `skipped` („Scrutinul e în configurare: …”). Altfel, dacă pasul e încă `ok`: `hex(Y₁ + … + Yₙ)` trebuie să fie egal cu `election.publicKey`.
5. Dacă `t` e dat și pasul e încă `ok`: `t` trebuie să fie întreg cu `1 ≤ t ≤ n_trustees`. Pentru fiecare trustee (indicele `k + 1` după poziția în listă): `dkg` lipsă ⇒ problemă; altfel `checkDealing` (§10.3) trebuie să treacă; `dkgConfirmed` trebuie să fie `true`. La un scrutin în configurare, `dkg` lipsă sau `dkgConfirmed` fals sunt doar în așteptare, iar pasul devine `skipped` dacă nu a apărut nicio problemă. Dacă pasul e încă `ok`, se calculează `Y′ⱼ` pentru fiecare trustee (§10.5), din împărțirile tuturor.

### 16.2 Pasul 1: lanțul registrului

Cu `prev = genesis(e)`, pentru fiecare intrare `k = 0, 1, …` (locul: „buletinul #seq”):

1. `seq` trebuie să fie `k + 1`; `prevHash` trebuie să fie `prev`.
2. `receivedAt` trebuie să fie o dată validă, nu mai veche decât a intrării valide anterioare și, dacă sunt date, în intervalul `[opensAt, closesAt]`.
3. `ballotHash` recalculat (§7.4, cu `electionId = e`) trebuie să fie egal cu cel publicat.
4. `hash` recalculat (§8), cu `ballotHash`-ul recalculat, trebuie să fie egal cu cel publicat.
5. `prev = hash` publicat al intrării.

`head` = `hash`-ul ultimei intrări (sau `genesis(e)`). Dacă e dat un hash publicat independent pentru `seq`: intrarea `seq` (sau `genesis(e)` pentru `seq = 0`) trebuie să existe și să aibă exact acel hash (comparat în litere mici).

### 16.3 Pasul 1b: marca de timp

- Fără `timestamp`: pasul e `skipped`, sau `fail` dacă marca e obligatorie și `finished`.
- Altfel: `boardSeq` trebuie să fie întreg în `[0, numărul de intrări]`; `boardHead` trebuie să fie hash-ul intrării `boardSeq` (`genesis(e)` pentru 0); dacă `finished`, `boardSeq` trebuie să fie chiar numărul de intrări. Dacă acestea trec, se verifică marca (§14) cu declarația `LP("evoting/v2/board-timestamp", e, str(boardSeq), boardHead)`; fiecare problemă a ei e o problemă a pasului. Apoi `genTime` trebuie să fie o dată validă și, dacă `boardSeq > 0` și `receivedAt` al intrării `boardSeq` e valid, nu mai veche decât el **cu mai mult de 5 minute** (`genTime + 300 000 ms ≥ receivedAt`). Toleranța acoperă diferența dintre ceasul serverului (care scrie `receivedAt`) și cel al autorității de timp, plus rotunjirea la secundă pe care o fac multe autorități: un server cinstit care închide votul imediat după ultimul buletin nu trebuie să pice. Ce garantează marca (registrul cu acest hash exista la `genTime`) nu depinde de toleranță.

### 16.4 Pasul 2: credentialele și semnăturile

1. Mulțimea `credentialPubkey` din `registrations` nu trebuie să aibă duplicate.
2. Dacă `registrarPublicKey` există: fiecare înregistrare trebuie să aibă semnătura autorității validă (§12.1).
3. Pentru fiecare intrare de pe registru: credentialul trebuie să fie înregistrat; dacă a mai apărut înainte și `revote` e fals, problemă („a mai votat la buletinul #…”); semnătura buletinului (§7.4) trebuie să fie validă (o intrare malformată are semnătura nevalidă); criptotextele ei (lista perechilor `a:b`) nu trebuie să repete exact criptotextele unei intrări anterioare.

### 16.5 Pasul 3: dovezile

Dacă așezarea opțiunilor e greșită (§7.1): problemă. Altfel, dacă `election.publicKey` lipsește: `skipped`. Altfel, pentru fiecare intrare, cu parametrii `(e, Y, n, contests)`: buletinul trebuie să aibă forma și dovezile valide (§7.3; criptotextele trebuie să se decodeze). Locul include opțiunea, când dovada 0/1 a unei opțiuni pică.

### 16.6 Pasul 4: agregatul

Se calculează agregatul din `countedEntries(board)` (§11.1); un buletin cu alt număr de criptotexte sau cu un criptotext care nu se decodează e o problemă. Dacă `tally.aggregate` lipsește: `skipped` (dacă nu a apărut deja o problemă). Altfel agregatul publicat trebuie să aibă `n` criptotexte, fiecare egal (`a` și `b`, ca hex) cu cel recalculat.

### 16.7 Pasul 5: decriptarea și rezultatul

- Dacă lipsește agregatul publicat, `tally` sau `result`: `skipped`.
- Altfel, dacă pasul 4 a picat: problemă (rezultatul nu se verifică pe un agregat greșit). Dacă `t` e dat, dar cheile `Y′ⱼ` nu s-au putut calcula (pasul 0): problemă.
- Altfel: contribuitorii sunt trustees în ordinea listei (indicele `k + 1`), fiecare cu prima decriptare parțială care are `trusteeId`-ul lui; la t-din-n se păstrează doar cei care au decriptat. Pentru fiecare contribuitor: lipsește decriptarea (doar la n-din-n) ⇒ problemă; altfel `shares` și `proofs` trebuie să aibă câte `n` elemente și fiecare dovadă (§11.2) să treacă, față de `Yᵢ` (n-din-n) sau `Y′ᵢ` (t-din-n). Decriptările de la trustees necunoscuți sau dublate sunt o problemă. La n-din-n numărul decriptărilor trebuie să fie numărul trustees; la t-din-n trebuie să fie cel puțin `t` contribuitori.
- Dacă pasul e încă `ok`: în `result.counts`, fiecare `candidateId` trebuie să fie al unei opțiuni de pe buletin și să apară o singură dată. Totalurile `Tⱼ` (§11.3, cu `N` = numărul buletinelor numărate și, la t-din-n, coeficienții Lagrange ai indicilor contribuitorilor) trebuie să fie egale cu voturile publicate pentru fiecare opțiune; un total în afara lui `[0, N]` e o problemă. `result.totalBallots` trebuie să fie `N`. Pentru fiecare scrutin de pe buletin, suma totalurilor lui trebuie să fie `N`.

### 16.8 Pasul 6: jurnalul

- Fără `auditLog`: problemă dacă `P ≥ 2`, altfel `skipped`.
- Altfel, cu `prev = genesis(e)` (§13), pentru fiecare intrare `k`: `seq = k + 1`; `prevHash = prev`; `actor`, `action`, `payload` trebuie să fie texte, iar `hash` un hex de 32 de octeți egal cu cel recalculat; `createdAt` o dată validă, nu mai veche decât a intrării valide anterioare; `prev = hash` publicat.
- Dacă `P ≥ 2`: fiecare trustee care are cheie trebuie să aibă o intrare `trustee.commit` cu `actor = "trustee:" + id`; dacă există și dezvăluiri (`trustee.key`) și angajamente, poziția primei dezvăluiri nu trebuie să fie înaintea ultimului angajament.

### 16.9 Coduri de ieșire

Verificatoarele în linia de comandă (`evoting-verify` în Node și cel în Python) ies cu 0 dacă verificarea trece și cu 1 dacă vreun pas a picat. Verificatorul în Python iese cu 2 când datele nu se pot verifica deloc: fișierul nu se poate citi, nu e JSON, nu e un pachet de audit (lipsesc `election`, `election.id`, listele `registrations`, `board`, `election.candidates` sau `election.trustees`) sau descărcarea a eșuat.

## 17. Auditul unui buletin (provocarea Benaloh)

Alegătorul poate audita un buletin în loc să-l trimită: aplicația dezvăluie `secrets = {choice, choices?, randomness}` (opțiunea declarată, pentru fiecare scrutin de pe buletin la mai multe scrutine, și cele `n` valori `rⱼ`, scalari hex). Buletinul auditat se publică fără credential, sub un cod de 8 caractere din alfabetul `23456789ABCDEFGHJKMNPQRSTVWXYZ` (`POST /elections/:id/audited-ballots`, doar cu votul deschis), și se citește pe alt dispozitiv (`GET /elections/:id/audited-ballots/:code`; codul se poate scrie cu litere mici, spații și cratime): `{code, electionId, createdAt, ciphertexts, secrets}`.

Verificarea: pentru fiecare `j`, `Enc(mⱼ; rⱼ)` cu cheia scrutinului (§5), unde `mⱼ = 1` dacă `j` e printre opțiunile declarate și `0` altfel, trebuie să dea exact criptotextul publicat. Opțiunile declarate trebuie să fie câte una în fiecare scrutin, în intervalul lui. Un buletin auditat nu se mai trimite la vot.

## 18. Fișierul de cheie al trustee-ului

Versiunea 3 (protocolul 2), aceeași în CLI și în panoul comisiei:

```jsonc
{
  "format": "evoting-trustee-key", "version": 3, "role": "trustee",
  "electionId": "…", "trusteeId": "…", "publicKeyShare": "hex(Yᵢ)",
  "keyProof": { "c": "…", "s": "…" }, "keyCommitment": "…",
  "api": "http://…", "createdAt": "ISO 8601",
  // fie secretul în clar (fără parolă)…
  "secret": { "secretKey": "hex(xᵢ)", "token": "…" },
  // …fie criptat:
  "encrypted": { "kdf": "scrypt", "salt": "base64", "N": 32768, "r": 8, "p": 1, "cipher": "aes-256-gcm", "iv": "base64 (12 octeți)", "ciphertext": "base64", "tag": "base64 (16 octeți)" }
}
```

- Cheia AES-256 = `scrypt(NFKC(parolă), salt, N, r, p, dkLen = 32)`.
- Textul criptat = UTF-8(`canonicalJson(secret)`), cu `secret = {secretKey, token?}`.
- AAD = UTF-8(`canonicalJson({format, version, role, electionId, trusteeId, publicKeyShare, keyProof, keyCommitment, api, createdAt, encryption: {kdf, salt, N, r, p, cipher, iv}})`): orice schimbare în metadate face decriptarea să pice (constatarea A5).
- Pachetul ceremoniei automate (panoul comisiei): `{"format": "evoting-trustee-key-bundle", "version": 1, electionId, electionTitle, api, createdAt, keys: [fișiere v3]}`, toate criptate cu aceeași parolă și cu token-urile înăuntru.
- Versiunea 2 (CLI-ul de dinainte de 1.0): `{version: 2, trusteeId, electionId, publicKeyShare, api, createdAt, secretKey | encrypted}`, criptată fără AAD, cu textul criptat = cheia secretă hex.

## 19. Vectorii de test

`docs/test-vectors.json` e generat de `scripts/test-vectors.mjs` din implementarea reală, determinist (scalari și chei fixe; aleatorul celor care produc date e înlocuit, doar în script, cu un generator determinist). `node scripts/test-vectors.mjs --check` îl reface și îl compară cu fișierul (pas în CI). Conține:

| Cheie | Ce verifică |
|---|---|
| `group` | `q`, `G`, identitatea, multiplii lui `G` (inclusiv RFC 9496, A.1), adunări, codificări nevalide (RFC 9496, A.2), scalari valizi și nevalizi, reducerea a 64 de octeți |
| `encodings` | JSON canonic (cu ordinea UTF-16 a cheilor), LP și `hashParts`, `hashToScalar` (cu lungimi UTF-16), SHA-256 |
| `ed25519` | RFC 8032 (testele 1, 2, 3, SHA(abc)), cazuri refuzate de verificarea strictă, chei de credential valide și nevalide |
| `proofs` | ElGamal, Schnorr, Chaum-Pedersen, disjunctiva 0/1, fiecare cu o variantă modificată |
| `trustee`, `ballots`, `board`, `auditChain`, `messages` | cheia și angajamentul unui trustee, buletine (un scrutin și două), geneza și hash-urile registrului, declarația mărcii de timp, jurnalul, mesajele semnate, pseudonimul CNP |
| `dkg`, `lagrange`, `babyStepGiantStep` | împărțirile, măștile, cheile de verificare, contestațiile, coeficienții Lagrange, totalurile |
| `keyFile` | un fișier de cheie v3 criptat, cu parola, AAD-ul și secretul |
| `rfc3161` | un TimeStampToken real de la FreeTSA (ECDSA cu SHA-512, `eContent` primitiv) și unul al autorității de test (ECDSA P-256 cu SHA-256, `eContent` construit), fiecare cu declarația și rădăcina |
| `elections`, `variants` | două scrutine complete (două scrutine pe buletin cu revot; prag 2 din 3) și 30 de variante (modificate, anulat, deschis, protocolul 1, în configurare), fiecare cu starea așteptată a celor opt pași |

La variante, `changes` se aplică pe o copie a pachetului de bază: `path` e lista de chei și indici, `value` noua valoare, `remove: true` ștergerea cheii.

---

## Anexa A: ristretto255 pe scurt

Rezumatul RFC 9496 (§4), pentru cine implementează de la zero. Corpul e `GF(p)`, `p = 2²⁵⁵ − 19`; curba Edwards25519 răsucită: `−x² + y² = 1 + d·x²y²`, cu punctele în coordonate extinse `(X : Y : Z : T)`, `x = X/Z`, `y = Y/Z`, `xy = T/Z`.

Constante:

```
d                  = 37095705934669439343138083508754565189542113879843219016388785533085940283555
SQRT_M1            = 19681161376707505956807079304988542015446066515923890162744021073123829784752
INVSQRT_A_MINUS_D  = 54469307008909316920995813868745141605393597292927456921205312896311721017578
B (punctul de bază) = (15112221349535400772501151409588531511454012693041857206046113283949847762202,
                       46316835694926478169428394003475163141307993866256225615783033603165251855960)
```

`IS_NEGATIVE(x)` = bitul cel mai puțin semnificativ al reprezentării canonice a lui `x`; `ABS(x)` = `−x` dacă `x` e negativ, altfel `x`.

```
SQRT_RATIO_M1(u, v):
  r = (u·v³)·(u·v⁷)^((p−5)/8)
  check = v·r²
  correct = (check = u);  flipped = (check = −u);  flipped_i = (check = −u·SQRT_M1)
  if flipped or flipped_i: r = SQRT_M1·r
  return (correct or flipped, ABS(r))

DECODE(32 de octeți):
  s = LE(octeți); dacă s ≥ p sau IS_NEGATIVE(s): refuz
  ss = s²;  u1 = 1 − ss;  u2 = 1 + ss;  u2² = u2·u2
  v = −(d·u1²) − u2²
  (was_square, invsqrt) = SQRT_RATIO_M1(1, v·u2²)
  den_x = invsqrt·u2;  den_y = invsqrt·den_x·v
  x = ABS(2·s·den_x);  y = u1·den_y;  t = x·y
  dacă nu was_square, sau IS_NEGATIVE(t), sau y = 0: refuz
  return (x : y : 1 : t)

ENCODE(X : Y : Z : T):
  u1 = (Z + Y)·(Z − Y);  u2 = X·Y
  (_, invsqrt) = SQRT_RATIO_M1(1, u1·u2²)
  den1 = invsqrt·u1;  den2 = invsqrt·u2;  z_inv = den1·den2·T
  rotate = IS_NEGATIVE(T·z_inv)
  dacă rotate: (X, Y, den_inv) = (Y·SQRT_M1, X·SQRT_M1, den1·INVSQRT_A_MINUS_D)  altfel den_inv = den2
  dacă IS_NEGATIVE(X·z_inv): Y = −Y
  s = ABS(den_inv·(Z − Y))
  return LE₃₂(s)
```

Adunarea (formulele „add-2008-hwcd-3”, `a = −1`): `A = (Y₁ − X₁)(Y₂ − X₂)`, `B = (Y₁ + X₁)(Y₂ + X₂)`, `C = 2d·T₁T₂`, `D = 2Z₁Z₂`, `E = B − A`, `F = D − C`, `G = D + C`, `H = B + A`, iar rezultatul `(EF : GH : FG : EH)`. Identitatea e `(0 : 1 : 1 : 0)`, opusul lui `(X : Y : Z : T)` e `(−X : Y : Z : −T)`.
