# Ghidul complet al proiectului, explicat de la zero

Acest fișier explică **tot** proiectul, pas cu pas, pentru cineva care n-a mai văzut codul și nu știe nici criptografie, nici programare web. Explică ce face sistemul, ideile matematice din spate, fiecare tehnologie și de ce a fost aleasă, fiecare folder și fiecare fișier, drumul unui vot prin cod, baza de date, securitatea, testele, cum pornești totul și ce te pot întreba la susținere.

> Starea descrisă: **18 decembrie 2026**, după reorganizarea codului (16 nov.), etapele de dezvoltare din noiembrie, mutarea bazei pe Supabase (2 dec.), runda din 3 decembrie (mai multe scrutine pe același buletin, revotul, trustees t-din-n, autoritatea de înregistrare separată, cvorumul, anularea, certificatele CSCA ale României, scalarea, notificările și testele aplicației; Partea 9, de la 9.29), aplicația refăcută ca produs (3 dec. seara, 9.41), aspectul ei nou (4 dec., 9.47) tema întunecată, cu ștampila „VOTAT” și fontul Atkinson Hyperlegible (4 dec. seara, 9.49) și site-ul refăcut, cu varianta de telefon, tema întunecată și bug-urile reparate (6 dec., 9.52), apoi tema întunecată după Material Design și amprenta de culoare a hash-urilor (6 dec. seara, 9.55) panoul comisiei mai sigur, cu revocarea confirmată și „Copiază” (7 dec., 9.56), și paginile publice verificate pe ecran, cu verdictul corect pe un scrutin încă deschis (7 dec., 9.57), apoi votul electronic ca un canal în plus pe lângă votul la secție, cu lista celor care au votat electronic, și accesibilitatea aplicației (12 dec., 2.22 și 9.58), iar pe 15 decembrie limitarea de rată comună instanțelor, protecția anti-clonare a cipului (Chip Authentication și Active Authentication, ICAO 9303), auditul criptografic, APK-ul publicat ca Release și curățenia documentației (9.59), iar pe 16 și 17 decembrie pregătirea versiunii 1.0 (9.60, 9.61, 9.62: sesiunile comisiei și confirmarea dublă, revocarea certificatelor, cipul care semnează provocarea serverului, exportul rezultatelor; 9.63: ștergerea completă a profilului, cheile de vot legate de deblocare, verificarea finală automată, actualizarea, confidențialitatea, R8), iar pe 18 decembrie specificația protocolului, vectorii de test și verificatorul independent în Python (9.64), apoi verificarea finală și versiunea 1.0.0 (9.65) și a doua verificare în Chrome (9.66). Toate cifrele de aici (teste, tabele, rute) sunt numărate pe codul de acum. Diagramele sunt în `DIAGRAME.md`.

## Cum să folosești ghidul

Se citește de sus până jos: fiecare parte se sprijină pe cele dinainte. Cuvintele noi sunt explicate prima dată când apar și adunate în glosarul de la final (Partea 15).

| Dacă ai… | Citește |
| --- | --- |
| o oră înainte de o discuție cu coordonatorul | Partea 1, Partea 9, Partea 14 |
| de scris capitolul teoretic al lucrării | Partea 2 |
| de scris capitolul de implementare | Părțile 3, 4, 5, 6, 7 |
| de scris capitolul de securitate și evaluare | Părțile 8, 11, 12, 13 |
| de făcut demonstrația practică | Partea 10 |

Celelalte documente din `docs/` intră mai adânc în anumite teme: `DIAGRAME.md` (arhitectura, stările, votul, cheia t-din-n, numărarea și schema bazei, ca diagrame), `DOCUMENTATIE.md` (formulele și cifrele, pentru lucrare), `ANALIZA.md` (ce e bun, ce nu, ce s-a rezolvat, planul) și `AUDIT-CRIPTOGRAFIC.md` (auditul codului criptografic). Ghidul de față le adună într-un singur loc, la zi. (Pe 15 decembrie, `EXPLICATIE.md` și cele șapte capitole din `explicatii/` au fost șterse: spuneau același lucru ca ghidul, în forme mai vechi; se găsesc în istoricul Git.)

## Cuprins

1. [Ce face proiectul, pe înțelesul oricui](#partea-1-ce-face-proiectul-pe-înțelesul-oricui)
2. [Ideile din spate, explicate simplu](#partea-2-ideile-din-spate-explicate-simplu)
3. [Tehnologiile, una câte una, și de ce au fost alese](#partea-3-tehnologiile-una-câte-una-și-de-ce-au-fost-alese)
4. [Harta proiectului: fiecare folder și fiecare fișier](#partea-4-harta-proiectului-fiecare-folder-și-fiecare-fișier)
5. [Un vot urmărit prin cod, de la deget la rezultat](#partea-5-un-vot-urmărit-prin-cod-de-la-deget-la-rezultat)
6. [Baza de date: cele optsprezece tabele](#partea-6-baza-de-date-cele-optsprezece-tabele)
7. [API-ul: toate rutele serverului](#partea-7-api-ul-toate-rutele-serverului)
8. [Securitatea: cine ar putea trișa și ce îl oprește](#partea-8-securitatea-cine-ar-putea-trișa-și-ce-îl-oprește)
9. [Ce s-a schimbat în ultima etapă (16 nov. – 18 dec. 2026)](#partea-9-ce-s-a-schimbat-în-ultima-etapă-16-nov--18-dec-2026)
10. [Cum pornești și folosești totul, pas cu pas](#partea-10-cum-pornești-și-folosești-totul-pas-cu-pas)
11. [Testele: ce verifică fiecare](#partea-11-testele-ce-verifică-fiecare)
12. [Performanța, pe înțeles](#partea-12-performanța-pe-înțeles)
13. [Limitări spuse cinstit și ce ar urma](#partea-13-limitări-spuse-cinstit-și-ce-ar-urma)
14. [Pregătirea pentru susținere: întrebări și răspunsuri](#partea-14-pregătirea-pentru-susținere-întrebări-și-răspunsuri)
15. [Glosar](#partea-15-glosar)

---

# Partea 1. Ce face proiectul, pe înțelesul oricui

## 1.1 Problema

La un vot pe hârtie, trei lucruri importante se întâmplă aproape de la sine:

1. **Votul e secret.** Votezi singur în cabină, iar buletinul ajunge în urnă amestecat cu celelalte. Nimeni nu știe ce ai ștampilat.
2. **Numărarea e verificabilă.** Buletinele se numără în fața observatorilor, iar dacă cineva are dubii, se pot renumăra.
3. **O persoană, un vot.** Ești pe listă, semnezi și primești un singur buletin.

Online, toate trei devin grele, pentru că totul trece printr-un calculator pe care alegătorul nu-l vede: **serverul**. Dacă serverul primește votul „în clar”, îl poate citi (secretul dispare) și îl poate schimba (corectitudinea dispare). Dacă îl primește criptat, cum îl mai numără? Și cum află alegătorul că votul lui a fost numărat așa cum l-a dat?

Proiectul răspunde la întrebarea asta: **un sistem de vot online în care nimeni nu trebuie crezut pe cuvânt**. Nici serverul, nici comisia, nici aplicația. Fiecare pas lasă o urmă publică pe care oricine o poate verifica matematic.

Scenariul concret e cel al lucrării: **alegerile studențești de la Universitatea „Dunărea de Jos” din Galați (UDJG), Facultatea de Automatică, Calculatoare, Inginerie Electrică și Electronică (ACIEE)**, adică reprezentanții studenților în Consiliul facultății și în Senat.

## 1.2 Soluția, în șase idei

1. **Votul se criptează pe telefonul alegătorului.** Pleacă de pe telefon deja „încuiat”. Serverul primește doar niște numere mari care nu spun nimic.
2. **Toate voturile criptate se publică** pe un „avizier” public numit *bulletin board*. Fiecare intrare e legată de cea dinainte ca zalele unui lanț: nimeni nu poate scoate, muta sau schimba o intrare fără ca lanțul să se rupă.
3. **Voturile se adună fără să fie descuiate.** Criptarea folosită (ElGamal exponențial) are o proprietate rară: dacă „aduni” două voturi criptate, obții criptarea sumei lor. Se adună deci toate buletinele încă încuiate și se descuie **doar totalul**.
4. **Cheia de descuiere e împărțită** între mai mulți oameni de încredere, numiți *trustees*. Totalul se descuie doar dacă participă toți. Niciunul singur nu poate descuia nimic.
5. **Fiecare buletin vine cu dovezi matematice** (dovezi *zero-knowledge*) că e un vot valid, adică exact un candidat ales, fără să dezvăluie care. Așa nimeni nu poate strecura un buletin cu „100 de voturi pentru Ana” sau cu „−1 voturi pentru Bogdan”.
6. **Oricine poate verifica tot**, cu un program public numit *verificator*, în browser sau în linia de comandă. Programul reface toate calculele și spune dacă ceva a fost falsificat și exact unde („buletinul #42”, „trustee-ul 2, candidatul B”).

La acestea se adaugă **identitatea**: ca să voteze, alegătorul se înregistrează cu buletinul. Fie fotografiază zona de jos a buletinului, cea cu `<<<` (zona MRZ), fie apropie de telefon cartea electronică de identitate (CEI), iar telefonul citește cipul prin NFC. Serverul nu păstrează CNP-ul, ci doar o „amprentă” a lui din care CNP-ul nu se poate recupera.

## 1.3 Personajele

| Cine | Ce face | Ce **nu** trebuie să poată face |
| --- | --- | --- |
| **Comisia electorală** | Creează scrutinul, importă lista alegătorilor eligibili, deschide și închide votul. Are membri cu nume și rol: `comisie` (poate face orice) sau `observator` (doar citește). | Să afle cum a votat cineva; să schimbe voturile fără să fie prinsă. |
| **Trustees** (de obicei trei: comisia, observatorii, reprezentanții candidaților) | Fiecare își generează pe calculatorul lui o bucată din cheie. La final descuie împreună doar totalul. | Să descuie un vot individual, singur sau doar o parte dintre ei (toți împreună ar putea, de aceea vin din tabere diferite); să trișeze la descuiere. |
| **Alegătorul** | Se înregistrează cu buletinul, votează din aplicație, își verifică votul cu codul de urmărire. | Să voteze de două ori; să voteze în locul altcuiva. |
| **Serverul** | Primește, verifică, publică și adună voturile criptate. | Să citească voturile; să modifice ce a publicat fără să fie prins. |
| **Oricine** (alt student, un profesor, un jurnalist) | Descarcă tot ce e public și rulează verificatorul. | Nu are nevoie de niciun drept special. |

## 1.4 Un scrutin ca o poveste: Ana votează

Un scrutin trece prin patru **stări**: `draft` (configurare), `open` (vot deschis), `closed` (vot închis, numărare) și `tallied` (rezultat publicat). Iată toată povestea, cu starea în paranteză.

1. **(draft)** Un membru al comisiei intră pe site cu token-ul lui și creează scrutinul „Reprezentanți studenți – Consiliul Facultății”: intervalul de vot (de exemplu 20 nov., 8:00 → 22 nov., 18:00), trei candidați, opțiunea „vot alb” și trei trustees. Site-ul afișează **o singură dată** câte o comandă pentru fiecare trustee. Până la deschidere, comisia mai poate corecta titlul, intervalul sau candidații, ori poate șterge scrutinul.
2. **(draft)** Fiecare trustee rulează comanda pe calculatorul lui. Programul alege un număr secret xᵢ, îl salvează într-un fișier (opțional criptat cu o parolă) și trimite serverului doar „partea publică” Yᵢ, cu o dovadă că știe numărul secret. Când au trimis toți, serverul calculează **cheia scrutinului** Y.
3. **(draft)** Comisia importă lista CNP-urilor studenților, ca fișier CSV. Serverul verifică fiecare CNP, calculează amprenta HMAC și aruncă imediat CNP-ul în clar.
4. **(open)** Comisia apasă „Deschide votul”. De acum, votul se poate trimite doar între ora de deschidere și cea de închidere. Lista de eligibili se poate completa în continuare (un student înmatriculat târziu).
5. **(open)** Ana deschide aplicația pe telefon. Prima dată își face **profilul**: apropie CEI-ul de telefon (sau îl fotografiază), iar aplicația păstrează datele criptat, doar pe telefon. Apoi alege scrutinul și apasă „Votează”. Aplicația o înscrie singură: telefonul generează o pereche de chei, numită **credential**, doar pentru acest scrutin, și trimite serverului cheia publică. Serverul verifică faptul că CNP-ul Anei e pe listă și leagă cheia ei publică de amprenta CNP-ului. Dacă Ana își schimbă telefonul înainte să voteze, se poate înscrie din nou, iar cheia veche devine inutilizabilă.
6. **(open)** Ana alege candidatul. Telefonul criptează votul (aproximativ 0,2 s pe un telefon obișnuit) și atașează dovezile. Dacă vrea, Ana cere un **audit Benaloh**: telefonul îi arată că a criptat exact ce a ales ea, apoi aruncă buletinul auditat și criptează din nou. Ana trimite votul și primește un **cod de urmărire**, un șir de 64 de caractere.
7. **(open)** Aplicația caută singură codul pe board imediat după vot; Ana îl poate căuta oricând și ea, din aplicație („Voturile mele”) sau de pe site. Telefonul recalculează amprentele și confirmă: buletinul de pe board e exact cel trimis de ea.
8. **(closed)** La 22 nov., 18:00, serverul **închide singur** votul (sau comisia îl închide mai devreme, manual). Serverul adună toate buletinele criptate și publică totalul încă criptat al fiecărui candidat.
9. **(closed)** Fiecare trustee rulează „decrypt”. Programul lui **verifică întâi tot board-ul**, apoi trimite partea lui de descuiere a totalurilor, cu o dovadă că a folosit cheia corectă.
10. **(tallied)** După ultimul trustee, serverul combină descuierile, află totalurile și publică rezultatul.
11. Oricine apasă „Verifică tot” pe site sau rulează `evoting-verify` în terminal. Trec șase verificări: cheile, lanțul (inclusiv orele), semnăturile, dovezile, totalul criptat și descuierea.

## 1.5 Ce garantează sistemul și ce nu

**Ce garantează** (și unde se vede în cod):

| Garanție | Cum e obținută |
| --- | --- |
| Votul e secret | Se descuie doar totalurile; cheia e împărțită între toți trustees (schema „n-din-n”). |
| Votul e criptat cum a vrut alegătorul | Provocarea Benaloh: alegătorul poate audita orice buletin înainte de trimitere. |
| Votul e înregistrat cum a fost trimis | Codul de urmărire și lanțul de hash-uri al board-ului. |
| Votul e numărat cum a fost înregistrat | Totalul criptat se poate recalcula de oricine; descuierea vine cu dovezi. |
| Fiecare buletin e valid | Dovezi zero-knowledge: fiecare candidat primește 0 sau 1, iar suma e exact 1. |
| O persoană, un vot | Listă de eligibili, o singură înregistrare activă per persoană, un singur vot per credential. |
| CNP-ul nu e expus | Serverul păstrează doar `HMAC(k, CNP)`, cu cheia k în afara bazei de date. |
| Votul se dă doar în interval | Serverul refuză votul înainte de deschidere și după închidere, închide singur la ora stabilită, iar verificatorul verifică orele de pe board. |

Primele patru rânduri, luate împreună, se numesc **verificabilitate end-to-end** (de la un capăt la altul).

**Ce nu garantează** (spus deschis și în lucrare):

- **Constrângerea și cumpărarea voturilor.** Cineva te poate obliga să votezi de față cu el. Nici Helios, cel mai cunoscut sistem academic, nu rezolvă asta.
- **Telefonul alegătorului e de încredere.** Auditul Benaloh prinde o aplicație care trișează, dar doar dacă cineva auditează.
- **Serverul controlează și înregistrarea**, deci ar putea „înregistra” alegători inventați. Lista publică de credentiale și numărul de înregistrări limitează riscul, dar nu îl elimină (Partea 8).
- **Dacă un trustee își pierde cheia, rezultatul nu se mai poate descuia** (schema n-din-n).
- **NFC-ul acceptă deocamdată doar cipuri de test**, pentru că certificatul rădăcină al României (CSCA) nu e inclus.
- **Codul criptografic nu e auditat independent.** E potrivit pentru o lucrare de licență și pentru alegeri studențești, nu pentru alegeri naționale.

---

# Partea 2. Ideile din spate, explicate simplu

Partea asta e „teoria”. Fiecare idee e explicată întâi cu o comparație din viața de zi cu zi, apoi cu formula exactă folosită în cod. Nu trebuie să știi matematică avansată: e suficient să accepți că unele calcule sunt ușoare într-un sens și practic imposibile în sens invers.

## 2.1 Biți, octeți și hex

Calculatorul lucrează cu **biți** (0 sau 1). Opt biți fac un **octet** (byte), adică un număr între 0 și 255. Numerele mari din criptografie au 32 de octeți (256 de biți) și se scriu în **hexazecimal** (hex): fiecare octet devine două caractere din `0123456789abcdef`. De aceea o cheie publică sau un cod de urmărire arată ca `3fa4c1…` și are 64 de caractere: 32 de octeți × 2.

## 2.2 Hash: amprenta unui text

Un **hash** (funcție de rezumat) primește orice text și scoate o amprentă de lungime fixă. Proiectul folosește **SHA-256**, care dă 32 de octeți. Trei proprietăți contează:

- același text dă mereu aceeași amprentă;
- o schimbare de o literă dă o amprentă complet diferită;
- din amprentă nu se poate reconstitui textul și nu se pot găsi două texte cu aceeași amprentă.

În proiect, hash-ul leagă intrările board-ului între ele, dă codul de urmărire și „sigilează” buletinele. Ca același obiect să dea aceeași amprentă pe telefon, pe server și în browser, obiectele se transformă întâi în **JSON canonic**: text JSON cu cheile sortate alfabetic și fără spații (`canonicalJson`, `packages/crypto/src/encoding.ts`).

## 2.3 HMAC: amprenta cu cheie, și de ce CNP-ul nu se păstrează ca hash

**HMAC** e un hash care cere și o **cheie secretă**: `HMAC(k, text)`. Fără cheie, amprenta nu se poate calcula.

De ce contează pentru CNP: un CNP are o structură fixă (sex, data nașterii, județ, număr de ordine, cifră de control), deci există puține CNP-uri posibile. Dacă serverul ar păstra `SHA-256(CNP)` și cineva ar fura baza de date, ar putea încerca toate CNP-urile posibile și ar găsi potrivirile. Demonstrația 1 din proiect arată exact asta: un CNP găsit în **68 de milisecunde** dacă se știe data nașterii.

Cu `HMAC(k, CNP)`, unde cheia `k` (variabila `CNP_HMAC_KEY`) stă doar în configurarea serverului, niciodată în baza de date, hoțul bazei nu are cu ce să calculeze încercările. Codul: `cnpHmac` în `packages/crypto/src/hash.ts`.

## 2.4 Criptarea cu cheie publică

O comparație utilă: o **cutie poștală cu fantă**. Oricine poate arunca o scrisoare prin fantă (oricine are **cheia publică** poate cripta), dar doar cine are cheia cutiei o poate deschide (doar cine are **cheia secretă** poate decripta). În proiect, cheia publică a scrutinului Y e afișată oricui, iar cheia secretă nu există întreagă nicăieri: e împărțită între trustees (2.9).

## 2.5 Semnătura digitală și credentialul

O **semnătură digitală** e inversul: doar cine are cheia secretă poate semna, dar oricine cu cheia publică poate verifica semnătura. Dacă se schimbă un singur caracter din mesajul semnat, verificarea pică.

În proiect, la înregistrare telefonul generează o pereche de chei **Ed25519** (un algoritm de semnătură modern, rapid). Perechea se numește **credential**:

- cheia **publică** ajunge pe server și e legată de amprenta CNP-ului;
- cheia **secretă** rămâne pe telefon, în `SecureStore` (stocare criptată cu o cheie din Android Keystore).

Cu cheia secretă, telefonul semnează două lucruri: provocarea de autentificare (2.13) și buletinul. Pe board apare doar cheia publică a credentialului, fără nicio legătură vizibilă cu persoana. Codul: `packages/crypto/src/credential.ts`.

## 2.6 Grupul ristretto255: un „ceas” uriaș

Criptografia proiectului lucrează într-un **grup**: o mulțime de „puncte” care se pot aduna între ele. Comparația: un ceas cu foarte multe poziții. Pe un ceas cu 12 ore, 10 + 5 = 3, pentru că după 12 o iei de la capăt. Grupul folosit, **ristretto255**, are un număr **prim** de poziții, q ≈ 2²⁵² (un număr cu 76 de cifre).

Notații folosite în tot proiectul:

- **G** e un punct fix, cunoscut de toți (generatorul).
- **xG** înseamnă G adunat cu el însuși de x ori. Calculul e rapid chiar pentru x uriaș (prin dublări repetate: 2G, 4G, 8G, …).
- **Invers e imposibil**: dacă știi doar punctul Y = xG, găsirea lui x (numită *logaritmul discret*) ar cere, pentru q ≈ 2²⁵², mai mulți pași decât poate face orice calculator vreodată.

Pe asta se sprijină totul: **x e secret, xG e public**. Numerele ca x se numesc **scalari**, iar rezultatele ca xG, **puncte**. Ambele circulă ca 64 de caractere hex.

De ce ristretto255 și nu alt grup: are ordin prim și **nu are cofactor**, deci orice punct valid decodat aparține grupului de lucru (la curbele obișnuite, unele puncte „ciudate” trebuie filtrate, iar o greșeală acolo e o vulnerabilitate clasică). E standardizat în **RFC 9496** și e construit peste Curve25519, aceeași curbă ca la Ed25519. Codul: `packages/crypto/src/group.ts`.

## 2.7 ElGamal exponențial: cum se criptează un vot

Votul pentru un candidat e un număr **m**: 1 dacă e ales, 0 dacă nu. Ca să-l cripteze, telefonul alege un număr aleator nou **r** și calculează perechea:

```
A = r·G
B = m·G + r·Y          (Y = cheia publică a scrutinului)
```

Perechea (A, B) se numește **criptotext**. Comparația: B e votul „acoperit” cu o mască r·Y pe care n-o poate scoate decât cine știe cheia secretă x (unde Y = x·G):

```
B − x·A = m·G + r·Y − x·r·G = m·G + r·x·G − x·r·G = m·G
```

Rămâne m·G, iar din m·G se află m (pentru m mic e ușor, vezi 2.10). „Exponențial” vine de la faptul că mesajul stă „în exponent” (aici, în multiplicatorul lui G).

**De ce numărul aleator r e esențial.** Fără el, același vot ar da mereu același criptotext. Cum sunt doar câteva opțiuni, oricine ar cripta fiecare opțiune cu cheia publică și ar compara: ar afla votul fără nicio cheie secretă. Demonstrația 2 din proiect arată atacul pe RSA „de manual” (determinist) și arată că la ElGamal nu merge: același vot dă de fiecare dată alt criptotext.

**Un buletin întreg** are câte un criptotext pentru fiecare opțiune, în ordinea pozițiilor. Pentru trei candidați și vot pentru al doilea: Enc(0), Enc(1), Enc(0). Dacă scrutinul are „vot alb”, acesta e pur și simplu încă o opțiune, ultima. Codul: `packages/crypto/src/elgamal.ts` și `encryptBallot` în `ballot.ts`.

## 2.8 Proprietatea homomorfă: adunarea fără descuiere

Dacă aduni două criptotexte componentă cu componentă:

```
(A₁ + A₂, B₁ + B₂) = ((r₁ + r₂)·G, (m₁ + m₂)·G + (r₁ + r₂)·Y) = Enc(m₁ + m₂)
```

obții criptarea **sumei** voturilor, cu numărul aleator r₁ + r₂. Asta se numește proprietate **homomorfă**. La închiderea votului, serverul adună, pentru fiecare candidat j, criptotextele tuturor buletinelor:

```
(Aⱼ, Bⱼ) = (Σₖ Aₖⱼ, Σₖ Bₖⱼ) = Enc(Tⱼ)        Tⱼ = numărul de voturi ale candidatului j
```

Acesta e **agregatul**. Nimeni n-a descuiat niciun vot individual, iar oricine poate reface adunarea de pe board și compara cu agregatul publicat. Codul: `computeAggregate` în `packages/crypto/src/tally.ts`.

## 2.9 Cheia împărțită între trustees (n-din-n)

Dacă cheia secretă ar fi a unei singure persoane, persoana aceea ar putea descuia orice vot. De aceea cheia **nu există întreagă nicăieri**:

- fiecare trustee i alege pe calculatorul lui un secret **xᵢ** și publică doar **Yᵢ = xᵢ·G**;
- cheia scrutinului e suma: **Y = Y₁ + Y₂ + … + Yₙ = (x₁ + x₂ + … + xₙ)·G**;
- cheia secretă „totală” ar fi x = x₁ + … + xₙ, dar n-o calculează nimeni.

La numărare, fiecare trustee calculează din agregat doar partea lui, **Dᵢⱼ = xᵢ·Aⱼ**, numită *decriptare parțială*. Suma lor e exact ce trebuie scăzut:

```
Σᵢ Dᵢⱼ = (x₁ + … + xₙ)·Aⱼ = x·Aⱼ        ⇒        Bⱼ − Σᵢ Dᵢⱼ = Tⱼ·G
```

Trustees descuie astfel **doar totalurile**, fiindcă primesc doar agregatul. Ca un server rău-intenționat să nu le strecoare un buletin individual în loc de agregat, programul trustee-ului **verifică întâi tot board-ul** și faptul că agregatul e chiar suma lui (Partea 5, pasul 12).

„n-din-n” înseamnă că trebuie **toți** n trustees. Avantaj: niciun grup mai mic nu poate descuia nimic. Dezavantaj: dacă unul își pierde cheia, rezultatul nu se mai poate afla. De aceea, din 3 decembrie, comisia poate alege și un **prag t-din-n** (de exemplu 2 din 3): oricare t trustees ajung (2.17). Codul: `packages/crypto/src/trustee.ts`.

## 2.10 Baby-step giant-step: de ce aflăm totalul, dar nu cheia

După descuiere rămâne Tⱼ·G, nu Tⱼ. Trebuie găsit numărul Tⱼ, adică exact „problema imposibilă” de la 2.6. Diferența e că **Tⱼ e mic**: cel mult numărul de buletine.

Algoritmul **baby-step giant-step** găsește T ≤ N în aproximativ √N pași, nu N. Pentru N = 10.000: calculează „pașii mici” 0·G, 1·G, …, 99·G și îi ține într-un tabel, apoi face „pași mari” de câte 100·G înapoi de la țintă până nimerește în tabel. Cel mult 100 + 100 de pași.

Pentru cheia secretă x, același algoritm ar avea nevoie de √(2²⁵²) = 2¹²⁶ pași. Demonstrația 3 din proiect pune cifrele alături: totaluri până la 1.000.000 aflate în sub 260 ms, iar căutarea naivă a cheii ar dura ~10⁶³ ani. Codul: `babyStepGiantStep` în `tally.ts`.

## 2.11 Dovezile zero-knowledge

O **dovadă zero-knowledge** (ZK, „cu zero cunoaștere”) convinge pe cineva că o afirmație e adevărată fără să-i spună nimic în plus.

O comparație clasică: ai un prieten daltonist și două bile identice ca formă, una roșie și una verde. Vrei să-i dovedești că sunt de culori diferite fără să-i spui care e care. El le ascunde la spate, le schimbă sau nu între ele, ți le arată și te întreabă „le-am schimbat?”. Dacă bilele ar fi la fel, ai ghici doar în jumătate din cazuri; după 30 de runde corecte, șansa să fi ghicit mereu e de o miliardime. Iar el tot nu știe care bilă e roșie.

Dovezile din proiect au aceeași structură în trei mișcări: **angajament** (dovezitorul trimite ceva calculat cu un număr aleator k), **provocare** (un număr c ales de verificator) și **răspuns** (s, calculat din k, c și secret). Toate sunt **Σ-protocoale** („sigma”). Proiectul folosește patru:

| Dovada | Ce dovedește | Unde |
| --- | --- | --- |
| **Schnorr** | Trustee-ul știe xᵢ pentru Yᵢ = xᵢ·G (deci nu a publicat o cheie „furată” sau calculată ca să anuleze cheile altora). | la trimiterea cheii |
| **Disjunctivă 0/1** (Cramer-Damgård-Schoenmakers) | Criptotextul (A, B) conține 0 **sau** 1, fără să spună care. | câte una pentru fiecare opțiune din buletin |
| **Chaum-Pedersen** pentru sumă | Suma criptotextelor din buletin conține exact 1, deci a fost ales exact un candidat. | una per buletin |
| **Chaum-Pedersen** pentru decriptare | Trustee-ul a folosit la Dᵢⱼ același xᵢ ca în cheia lui publică. | câte una per candidat, la numărare |

**Schnorr, pe scurt.** Trustee-ul alege k aleator și trimite T = k·G. Primește provocarea c și răspunde s = k + c·xᵢ. Verificatorul acceptă dacă s·G = T + c·Yᵢ. Răspunsul s nu dezvăluie xᵢ, pentru că e „amestecat” cu k, care e aleator și nu se publică.

**Dovada 0/1, pe scurt.** Afirmația are două ramuri: „(A, B) criptează 0” sau „(A, B) criptează 1”. Pentru ramura adevărată, dovada se face normal. Pentru cea falsă, se **simulează**: se aleg întâi provocarea și răspunsul, iar angajamentul se calculează înapoi din ele. Trucul: provocarea totală c = c₀ + c₁ e fixată de un hash, deci se poate simula **cel mult o** ramură. Cealaltă trebuie să fie adevărată. Verificatorul vede două ramuri care verifică și nu știe care a fost simulată.

**Dovada sumei.** Dacă buletinul e corect, perechea (ΣAⱼ, ΣBⱼ − G) e o criptare a lui 0 cu numărul aleator R = Σrⱼ, adică ΣAⱼ = R·G și ΣBⱼ − G = R·Y. Chaum-Pedersen dovedește exact asta: că două puncte au „același multiplicator” față de două baze diferite (G și Y).

Ce prind dovezile, testat explicit: un vot de 2 pentru un candidat, un vot de −1, două voturi, un buletin gol, un buletin „viclean” cu +2 și −1 (suma 1, dar dovezile 0/1 pică), dovezi copiate din alt scrutin, un buletin copiat de pe board și semnat de alt credential.

**Fiat-Shamir: dovezi fără conversație.** Ca dovada să nu ceară un dialog (verificatorul nu e de față când votezi), provocarea c se calculează ca **hash al tuturor datelor publice**: `c = H(context, puncte, angajamente)`. Dovezitorul nu poate alege angajamentul după provocare, pentru că provocarea depinde de angajament. Proiectul folosește SHA-512 redus modulo q și prefixează fiecare parte cu lungimea ei, ca împărțirea în părți să nu fie ambiguă (`hashToScalar`, `hash.ts`).

**Contextul.** În hash intră și un **context**: ID-ul scrutinului, cheia lui, numărul de opțiuni, credentialul alegătorului și poziția opțiunii. O dovadă copiată în alt scrutin, pentru alt alegător sau la altă poziție nu mai verifică. Codul tuturor dovezilor: `packages/crypto/src/proofs.ts`.

## 2.12 Bulletin board-ul, lanțul de hash-uri și codul de urmărire

Board-ul e o listă publică în care buletinele doar se **adaugă** (*append-only*). Fiecare intrare k conține buletinul, ora primirii și două amprente:

```
ballotHash = SHA-256(JSON canonic al buletinului semnat)
hashₖ      = SHA-256(JSON canonic al {scrutin, poziția k, hashₖ₋₁, ballotHash, ora primirii})
```

Fiecare intrare include amprenta celei dinainte, ca zalele unui lanț. Prima intrare se leagă de un hash „genesis” derivat din ID-ul scrutinului, ca board-urile a două scrutine să nu se poată amesteca.

- **Codul de urmărire** primit de alegător e hashₖ al intrării lui. Depinde de tot ce e înainte, deci o modificare a oricărui buletin anterior l-ar schimba.
- **Hash-ul publicat independent.** Comisia publică periodic perechea `poziție:hash` a ultimei intrări pe un canal pe care serverul nu-l controlează (site-ul facultății, un anunț semnat). Dacă serverul ar rescrie mai târziu istoria, verificatorul ar observa nepotrivirea.
- **Ora primirii** intră în hash, iar verificatorul cere ca orele să fie **crescătoare** și **în intervalul scrutinului**. Un server care ar strecura un buletin după închidere, cu o oră falsă, ar trebui să rescrie tot lanțul de după el.

În baza de date, un **trigger** (o regulă a bazei) refuză orice modificare sau ștergere din tabela de buletine, chiar și pentru cine are acces direct la bază. Codul: `packages/crypto/src/board.ts`, `apps/backend/migrations/001_init.sql`.

## 2.13 Autentificarea cu provocare

Când Ana trimite votul, serverul trebuie să știe că trimite chiar posesorul credentialului, fără ca Ana să trimită vreodată cheia secretă:

1. telefonul cere o **provocare**; serverul răspunde cu un număr aleator de 32 de octeți (**nonce**), valabil 2 minute, păstrat în tabela `auth_challenges`;
2. telefonul semnează textul `evoting/v1/auth|scrutin|credential|nonce` cu cheia secretă;
3. serverul verifică semnătura, **consumă** provocarea (se șterge la prima încercare, reușită sau nu) și dă o **sesiune** de 10 minute;
4. sesiunea e un token semnat cu HMAC de server (fără să fie păstrat undeva), valabil doar pentru trimiterea buletinului la acel scrutin.

Codul: `apps/backend/src/auth/auth.service.ts`, `apps/backend/src/common/security.ts`.

## 2.14 Provocarea Benaloh: cum știi că telefonul n-a mințit

Ce se întâmplă dacă aplicația de pe telefon e compromisă și criptează alt candidat decât cel ales? Ana n-ar vedea nimic, pentru că votul criptat arată ca zgomot.

Soluția lui Josh Benaloh: după criptare, aplicația întreabă „trimiți sau verifici?”. Dacă Ana alege **verificarea**, aplicația dezvăluie numerele aleatoare r folosite. Cu ele, oricine (pe site, în tab-ul „Audit buletin”, sau cu verificatorul în linia de comandă) recriptează opțiunea declarată și compară cu criptotextele. Buletinul auditat **nu se mai trimite** niciodată, pentru că dezvăluie votul; aplicația îl recriptează cu numere noi.

Aplicația nu știe dinainte dacă un buletin va fi verificat sau trimis, deci, dacă trișează des, e prinsă repede. Codul: `auditBallot` în `packages/crypto/src/ballot.ts`, ecranul `apps/mobile/src/components/vote/BenalohAudit.tsx`.

## 2.15 Verificabilitatea end-to-end

Punând totul cap la cap, sistemul permite trei verificări, cerute în orice lucrare despre vot verificabil:

| Verificare | Cine o face | Cu ce |
| --- | --- | --- |
| **Cast as intended** (criptat cum ai vrut) | alegătorul | provocarea Benaloh |
| **Recorded as cast** (înregistrat cum l-ai trimis) | alegătorul | codul de urmărire, căutat pe board |
| **Counted as recorded** (numărat cum a fost înregistrat) | oricine | verificatorul public: agregatul recalculat și dovezile de decriptare |

## 2.16 Identitatea: CNP, MRZ, OCR, NFC

**CNP-ul** are 13 cifre: `S AA LL ZZ JJ NNN C`, adică sexul și secolul (S), data nașterii (AA LL ZZ), județul (JJ, 01–52 sau 70), un număr de ordine (NNN) și cifra de control (C). Cifra de control se calculează cu cheia `279146358279`: fiecare din primele 12 cifre se înmulțește cu cifra corespunzătoare din cheie, suma se împarte la 11, iar restul e cifra de control (10 devine 1). Codul: `packages/api/src/identity/cnp.ts`.

**MRZ-ul** (*Machine Readable Zone*) e zona cu `<<<` de jos a actului, standardizată de ICAO în documentul 9303. Proiectul citește trei formate:

| Format | Document | Mărime |
| --- | --- | --- |
| TD2 | cartea de identitate „veche” | 2 rânduri × 36 de caractere |
| TD1 | cartea electronică de identitate (CEI) | 3 rânduri × 30 de caractere |
| TD3 | pașaportul | 2 rânduri × 44 de caractere |

Fiecare câmp important (numărul documentului, data nașterii, data expirării) are o **cifră de control** (ponderi 7, 3, 1, modulo 10), plus o cifră compusă peste toate. Dacă OCR-ul citește greșit o singură literă, cifrele de control pică. Pe buletinul vechi, CNP-ul se reconstituie din prima lui cifră și ultimele șase (din câmpul opțional) plus data nașterii din MRZ. Codul: `packages/api/src/identity/mrz.ts`.

**OCR-ul** (*recunoașterea optică a caracterelor*) transformă fotografia în text. Pe telefon îl face **ML Kit** de la Google, local, fără internet: imaginea nu pleacă de pe telefon. Nivelul de încredere al unei înregistrări prin OCR e **„optic”**: un buletin fals, bine printat, ar trece.

**NFC-ul** e comunicarea fără fir la câțiva centimetri, ca la plata cu cardul. Cartea electronică de identitate (CEI) are un cip care păstrează datele din MRZ, semnate digital de stat. Pașii:

1. **CAN** (*Card Access Number*): cele 6 cifre tipărite pe fața CEI. Alegătorul le introduce în aplicație.
2. **PACE**: cu CAN-ul, telefonul și cipul deschid un **canal criptat** (cine nu are cardul în mână nu poate citi cipul de la distanță). PIN-ul cardului nu se folosește niciodată, ca să nu se poată bloca.
3. Telefonul citește **DG1** (*Data Group 1*: datele din MRZ) și **SOD** (*Document Security Object*: amprentele tuturor grupurilor de date, semnate de stat). Poza (DG2) nu se citește.
4. Serverul face **Passive Authentication**: verifică faptul că amprenta lui DG1 e cea din SOD, că SOD-ul e semnat de un **DSC** (*Document Signer Certificate*) și că DSC-ul e semnat de **CSCA**-ul statului (*Country Signing Certificate Authority*), certificatul rădăcină în care serverul are încredere.
5. Dacă trec toate, datele din DG1 sunt cele scrise de stat pe cip. Serverul extrage CNP-ul. Nivelul de încredere e **„criptografic”**.

Verificarea se face pe **server**, nu în aplicație, pentru că o aplicație modificată ar putea pretinde orice. Codul: modulul Kotlin `apps/mobile/modules/evoting-nfc` (citirea), `apps/backend/src/nfc/passive-auth.ts` (verificarea).

## 2.17 Pragul t-din-n: oricare t trustees ajung

Cu n-din-n, un trustee care își pierde cheia (sau lipsește) blochează rezultatul pentru totdeauna. Cu **t-din-n**, oricare t dintre cei n trustees pot decripta, iar oricare t − 1 nu pot afla nimic. Ideea vine de la **Shamir**: un secret se ascunde în termenul liber al unui polinom de grad t − 1; t puncte de pe polinom îl determină complet (prin **interpolare Lagrange**), t − 1 puncte nu spun nimic despre el.

Aici nu există nimeni care să cunoască secretul ca să-l împartă, deci împărțirea se face **distribuit** (protocolul lui Pedersen, cu angajamentele lui Feldman), în trei runde:

1. **keygen** (ca la n-din-n): fiecare trustee i alege xᵢ și publică Yᵢ = xᵢ·G cu dovada Schnorr; Y = ΣYᵢ.
2. **share**: fiecare trustee i alege un polinom fᵢ(z) = xᵢ + aᵢ₁·z + … + aᵢ,ₜ₋₁·zᵗ⁻¹ și publică **angajamentele** Cᵢₖ = aᵢₖ·G (primul e chiar Yᵢ). Pentru fiecare trustee j calculează **partea** fᵢ(j) și o publică **criptată**: fᵢ(j) + o mască derivată din cheia comună Diffie-Hellman xᵢ·Yⱼ = xⱼ·Yᵢ, pe care o pot calcula doar i și j.
3. **confirm**: fiecare trustee j își deschide părțile și verifică fiecare: fᵢ(j)·G trebuie să fie Σₖ Cᵢₖ·jᵏ (angajamentele „promit” polinomul fără să-l dezvăluie). Dacă toate trec, confirmă. Dacă una pică, depune o **contestație**: publică cheia comună cu i, cu o dovadă Chaum-Pedersen că e corectă; oricine poate atunci deschide partea și vedea că i a greșit. Partea lui i se anulează, i o retrimite, toți confirmă din nou.

La final, trustee-ul j are **x′ⱼ = Σᵢ fᵢ(j)** = F(j), unde F = Σfᵢ e un polinom cu F(0) = Σxᵢ = x. Cheia lui de verificare **Y′ⱼ = x′ⱼ·G** se calculează public din angajamente. Cheia scrutinului rămâne Y = ΣYᵢ, deci criptarea pe telefon nu se schimbă deloc.

La numărare, j publică Dⱼ = x′ⱼ·A cu dovada Chaum-Pedersen față de Y′ⱼ (aceeași dovadă ca la n-din-n), iar cu oricare t decriptări:

```
Σⱼ λⱼ·Dⱼ = (Σⱼ λⱼ·F(j))·A = F(0)·A = x·A        λⱼ = Πₘ≠ⱼ m / (m − j)   (coeficienții Lagrange în 0)
```

Codul: `packages/crypto/src/dkg.ts`; serverul în `trustees.service.ts` (rundele 2 și 3) și `tally.service.ts` (Lagrange); CLI-ul `evoting-trustee share` și `confirm`; diagrama în `DIAGRAME.md` (4).

## 2.18 Mai multe scrutine pe același buletin

Uneori se votează deodată pentru mai multe organe (Consiliul Facultății și Senatul, de exemplu), de aceiași alegători. În loc de două înregistrări și două voturi, buletinul poate avea **mai multe scrutine**: opțiunile stau una după alta, scrutin după scrutin, iar alegătorul alege câte una în fiecare.

Criptografia se schimbă puțin: rămân câte un criptotext 0/1 și o dovadă 0/1 per opțiune, dar **dovada sumei** se face pe fiecare scrutin separat (suma opțiunilor lui e 1), nu pe tot buletinul. Împărțirea pe scrutine intră în contextul dovezilor, ca un buletin să nu poată fi „mutat” pe altă împărțire. Cu un singur scrutin, buletinul arată exact ca înainte (un singur câmp `sum`), deci buletinele vechi trec verificarea. Codul: `contestLayout`, `encryptBallot`, `verifyBallotProofs` în `ballot.ts`; tabela `contests` (Partea 6).

## 2.19 Revotul: „ultimul vot contează”

Votul de acasă are o problemă pe care secția de votare n-o are: cineva poate sta lângă tine. Estonia răspunde așa: alegătorul poate **vota din nou**, oricând până la închidere, iar la numărare intră **doar ultimul lui vot**. Cine a fost forțat să voteze într-un fel votează apoi singur, în liniște, iar cel care l-a forțat nu poate ști dacă votul lui a rămas cel numărat.

Aici e o **setare a scrutinului** (implicit, primul vot rămâne definitiv). Toate buletinele rămân pe board (append-only); la închidere, agregatul se face din ultimul buletin al fiecărui credential, iar verificatorul public numără la fel. Codul: `countedEntries` în `board.ts`; coloana `ballots.round` și trigger-ul care permite runda 2 doar la scrutinele cu revot (Partea 6).

## 2.20 Autoritatea de înregistrare, separată de urnă

Dacă același server înregistrează alegătorii și primește voturile, cine îl controlează ar putea înregistra **alegători inventați** (de exemplu în numele celor care nu se prezintă) și vota cu ei (*ballot stuffing*). Belenios separă cele două roluri, și așa face și proiectul:

- **autoritatea de înregistrare** verifică identitatea (OCR sau NFC) și **semnează** cu cheia ei Ed25519 fiecare credential înregistrat: semnătura peste textul `evoting/v1/registration|<scrutin>|<credential>`;
- **urna** primește voturile; are doar **cheia publică** a autorității și refuză orice credential nesemnat;
- **verificatorul public** cere semnătura pe fiecare credential din lista publică.

Cine controlează urna (sau baza ei de date) nu mai poate adăuga alegători fără cheia autorității. Cele două rulează ca procese separate (`EVOTING_ROLE=registrar` și `ballot-box`), în containere diferite (Partea 10.5). Codul: `signRegistration`, `verifyRegistration` în `credential.ts`.

## 2.21 Cvorumul și anularea

**Cvorumul** e o setare a scrutinului: fără cvorum, o treime, jumătate sau două treimi din eligibili, plus unu. Se compară cu numărul **alegătorilor care au votat** (credentiale distincte pe board, nu numărul de buletine, care cu revotul poate fi mai mare) și apare în panou, pe pagina publică și în procesul-verbal („atins” sau „neatins”). Ce urmează dacă nu e atins decide comisia, după regulamentul ei.

**Anularea**: dacă în timpul votului se descoperă o eroare (o listă de candidați greșită, de exemplu), comisia poate anula scrutinul, cu votul deschis sau închis, înainte de rezultat, cu un **motiv public**. Starea `cancelled` e finală (un trigger o apără și de SQL), nu se mai votează și nu se decriptează nimic, dar board-ul rămâne public, ca oricine să vadă ce s-a anulat.

---

## 2.22 Votul electronic, un canal în plus: de ce doar pe telefon

**Unde se face fiecare lucru:**

| Cine | Unde | Ce face |
| --- | --- | --- |
| Alegătorul | aplicația de pe telefon | profilul din buletin, înscrierea, votul, chitanța, verificarea propriului vot |
| Comisia | site, cu token | scrutinele, lista alegătorilor, membrii, închiderea, rezultatul, lista celor care au votat electronic |
| Oricine (observatori, presă, alegători) | site, fără cont | rezultatul, registrul public, verificarea completă, procesul-verbal |
| Trustees | programul din linia de comandă, pe calculatorul lor | cheia scrutinului, descuierea totalului |

**De ce votul se trimite doar din aplicația de pe telefon:**

1. **Identitatea.** Cea mai sigură dovadă e cipul buletinului (2.16): serverul verifică semnătura statului pe datele de pe cip. Telefonul îl citește prin NFC, fără alt aparat. Calculatoarele nu au NFC, iar browserele nu pot vorbi cu cipul unui document de identitate: Web NFC (doar Chrome pe Android) citește etichete simple (NDEF), nu canalul securizat PACE al unui document ICAO 9303. Pe calculator ar rămâne doar CNP-ul scris de mână, adică nivelul „optic”, la care cine știe datele altcuiva s-ar putea înregistra în locul lui (Partea 13, punctul 8).
2. **Cheia de vot.** Pe telefon, credentialul stă în SecureStore, criptat cu o cheie din Android Keystore, iar aplicația se deblochează cu amprenta. Într-un browser ar sta în memoria site-ului, la îndemâna extensiilor și a oricui folosește același calculator (în familie, într-o sală de calculatoare), adică tocmai în situația celor mai puțin obișnuiți cu tehnologia.
3. **Calculatorul nu e exclus.** Verificarea, rezultatul, procesul-verbal, panoul comisiei și programele trustees merg pe calculator.

Estonia votează de pe calculator, dar cu buletinul într-un cititor de carduri și cu PIN-ul lui (sau cu Mobile-ID). Aceeași cale s-ar putea adăuga și aici, cu certificatul de autentificare al CEI, ca dezvoltare ulterioară (Partea 13). Cere însă un aparat pe care puțini îl au, pe când un telefon cu NFC are aproape oricine.

**Un canal în plus, nu în loc.** Votul electronic nu înlocuiește votul la secție. Cine nu are un telefon cu NFC, nu se descurcă cu aplicația sau nu vrea să o folosească votează pe hârtie, ca până acum. Aplicația o spune și ea, în ajutorul pentru cip, la scrutinele care cer cipul.

**Cum nu votează nimeni de două ori.** Votul electronic se închide înainte de ziua votului la secție. După închidere, comisia încarcă în panou lista de la secție (CSV, cu CNP-ul pe prima coloană; numele și restul rândului nu pleacă din browser), iar serverul răspunde care rânduri sunt ale celor care au votat electronic. Comisia îi taie de pe lista de la secție sau descarcă rândurile lor ca CSV.

- Serverul calculează HMAC-ul fiecărui CNP, ca la import, și îl caută printre înregistrările care au un vot în registru. Nu păstrează CNP-urile, iar în jurnal intră doar numerele (câți au fost verificați, câți au votat).
- Răspunsul spune doar **dacă** cineva a votat, niciodată **cu cine**, ca lista semnată de la secție.
- Lista se poate cere **numai după închidere** (`electronicVotersRefusal`, aceeași regulă pe serverul real și pe cel integrat): în timpul votului ar arăta cine a votat deja, deci cineva ar putea urmări sau presa alegătorii. La un scrutin anulat nu există listă, pentru că niciun vot electronic nu contează și toți votează la secție.
- O poate cere doar rolul `comisie`, nu și observatorii.

În Estonia, votul pe hârtie dat în zilele de vot anticipat îl anulează pe cel electronic. Aici, mai simplu, votul electronic se închide înainte, iar cine l-a folosit nu mai primește buletin la secție.

**Pentru cine nu e obișnuit cu tehnologia:**

- Fără cont și fără parolă: buletinul se citește o singură dată, iar înscrierea la fiecare scrutin e o atingere (9.43).
- Buletinul arată ca pe hârtie, cu ștampila „VOTAT”; criptografia rămâne în spate, iar verificarea votului se face singură.
- Fontul Atkinson Hyperlegible, desenat pentru vedere slabă, contrastul verificat, tema după telefon, amprenta în loc de PIN.
- **Textul mărit** din setările telefonului se aplică peste tot, până la de două ori mărimea obișnuită (`MAX_TEXT_SCALE`); cifrele din cercurile pașilor cresc doar până la 1,3 (`SMALL_TEXT_SCALE`), ca să rămână în cerc, iar ștampila e un desen care nu crește.
- **Cititorul de ecran (TalkBack):** butoanele, opțiunile de vot și comutatoarele au rol și etichetă; câmpurile își anunță eticheta odată cu câmpul, iar erorile sunt anunțate; pașii alegătorului se citesc ca progres („Pasul 2 din 3: Vot. Făcut: înscriere”), la fel bara participării; desenele decorative sunt ascunse.
- **Ajutorul pentru cip** („Cum citești cipul”): șapte pași, în ordinea în care apar problemele (NFC-ul oprit, husa, codul CAN, buletinul pe masă, locul antenei, căutarea vibrației, telefonul nemișcat), un buton care deschide setările NFC și, la final, variantele fără cip sau votul la secție.

Codul: `ElectionsService.electronicVoters` și ruta `POST /elections/:id/electronic-voters` (server), `electronicVotersCsv` (serverul integrat), `electronicVotersRefusal` și `parseCnpRows` (`packages/api`), `ElectronicVoters.tsx` (site), `Text.tsx`, `Field.tsx`, `ProgressSteps.tsx`, `profil-nou/ajutor-nfc.tsx` (aplicația).

---

# Partea 3. Tehnologiile, una câte una, și de ce au fost alese

## 3.1 Imaginea de ansamblu

Proiectul are cinci programe care rulează în locuri diferite, dar sunt scrise toate în **același limbaj, TypeScript**, și folosesc **aceeași bibliotecă de criptografie**:

| Program | Unde rulează | Tehnologia principală |
| --- | --- | --- |
| Serverul (`apps/backend`) | pe un calculator-server, în Docker | Node.js + NestJS + PostgreSQL |
| Site-ul (`apps/web`) | în browserul comisiei și al oricui | React + Vite |
| Aplicația alegătorului (`apps/mobile`) | pe telefonul Android | React Native + Expo, plus două module Kotlin |
| Programul trustee-ului (`tools/trustee`) | pe calculatorul fiecărui trustee | Node.js, linie de comandă |
| Verificatorul (`tools/verifier`) | oriunde | Node.js, linie de comandă (și în browser, pe site) |

Motivul principal pentru un singur limbaj: **o dovadă generată pe telefon e verificată de exact același cod pe server, în browser și în verificator**. Dacă telefonul ar fi scris în Kotlin și serverul în Java, ar exista două implementări ale aceleiași matematici, care ar putea diferi într-un detaliu (ordinea câmpurilor la hash, de exemplu) și atunci voturile corecte ar fi respinse sau, mai rău, cele greșite acceptate.

```
                    ┌────────────────────────────┐
  Alegător ───────▶ │ apps/mobile (Expo / RN)    │──┐
  (telefon)         │ + module Kotlin NFC și OCR │  │
                    └────────────────────────────┘  │   HTTPS, JSON
  Comisie,          ┌────────────────────────────┐  │   ┌──────────┐   ┌───────────────────────┐   ┌────────────┐
  observatori ────▶ │ apps/web (React / Vite)    │──┼──▶│  Caddy   │──▶│ apps/backend (NestJS) │──▶│ PostgreSQL │
                    └────────────────────────────┘  │   └──────────┘   └───────────────────────┘   └────────────┘
  Trustee ────────▶   tools/trustee (CLI)  ─────────┤
  Oricine ────────▶   tools/verifier (CLI) ─────────┘
                            ▲
        toate folosesc packages/crypto (matematica) și packages/api (contractul HTTP)
```

## 3.2 Limbajul și unealta de bază

**TypeScript** e JavaScript cu **tipuri**: scrii că o variabilă e un număr, un text sau un obiect cu anumite câmpuri, iar compilatorul (`tsc`) te oprește înainte să rulezi dacă amesteci lucrurile. Codul TypeScript se transformă (compilează) în JavaScript, pe care îl rulează Node.js, browserul sau telefonul. Versiunea folosită: **TypeScript 6.0**. De ce: pentru un sistem de vot, o greșeală prinsă la compilare (un câmp lipsă într-un buletin, o funcție chemată cu argumentele inversate) e mult mai ieftină decât una prinsă în ziua votului.

**Node.js** (versiunea **22**, minimum 22.12) rulează JavaScript în afara browserului: serverul, CLI-urile și testele. Vine cu module încorporate pe care proiectul le folosește direct, fără biblioteci în plus:

| Modul Node | Pentru ce |
| --- | --- |
| `node:crypto` | hash-uri și HMAC pe server, numere aleatoare, `timingSafeEqual`, scrypt + AES-GCM pentru fișierul de cheie al trustee-ului, verificarea semnăturilor de pe cip (OpenSSL) |
| `node:test` | rularea testelor (nu e nevoie de Jest sau Mocha) |
| `node:util` (`parseArgs`) | citirea argumentelor din linia de comandă la CLI-uri |
| `node:fs`, `node:path`, `node:readline` | fișiere, căi, citirea parolei din terminal fără ecou |

**npm** instalează bibliotecile (pachetele) descrise în fiecare `package.json`. `package-lock.json` fixează versiunile exacte, ca instalarea să dea același rezultat pe orice calculator.

**npm workspaces (monorepo).** Tot proiectul stă într-un singur depozit git, cu mai multe pachete legate între ele: `packages/crypto`, `packages/api`, `apps/backend`, `apps/web`, `tools/*`, `demos/attacks`. Un `npm install` la rădăcină le instalează pe toate, iar un pachet îl poate importa pe altul după nume (`import { encryptBallot } from '@evoting/crypto'`). Excepție: **aplicația mobilă** are instalarea ei separată (`cd apps/mobile && npm install`), pentru că Expo cere o versiune exactă de React, diferită de cea a site-ului. Leagă pachetele comune prin `file:../../packages/...`, deci după o modificare în `packages/` trebuie rulat `npm run build:packages`.

## 3.3 Fiecare pachet folosit, și de ce

### Criptografia (`packages/crypto`)

| Pachet | Ce face | De ce el |
| --- | --- | --- |
| `@noble/curves` 2.4.0 | Grupul **ristretto255** și semnăturile **Ed25519**. | JavaScript pur, fără cod nativ, deci rulează identic în Node, browser și pe telefon (motorul Hermes al React Native). E open-source, folosit pe scară largă, cu audituri de securitate publicate, iar proiectul îi fixează versiunea exactă. `node:crypto` nu există pe telefon, iar WebCrypto nu are ristretto255. |
| `@noble/hashes` 2.4.0 | **SHA-256**, **SHA-512**, **HMAC**, numere aleatoare. | Același motiv: aceeași bibliotecă peste tot. Sincron (fără `await`), deci se potrivește cu calculele dovezilor. |

Restul matematicii (ElGamal, dovezile, board-ul, numărarea, verificatorul) e scris în proiect, în `packages/crypto/src`, pentru că nu există o bibliotecă gata făcută pentru schema din plan.

### Contractul și clientul (`packages/api`)

Depinde doar de `@evoting/crypto`. Cererile HTTP folosesc `fetch`, încorporat în Node, browser și React Native, deci nu e nevoie de `axios`. Tot aici stă **serverul integrat**: o implementare a tuturor rutelor serverului care rulează în aplicație sau în browser, cu aceleași reguli și cu criptografia reală, cu datele păstrate pe dispozitiv, ca site-ul și aplicația să poată fi folosite fără server („Mod demonstrativ”).

### Serverul (`apps/backend`)

| Pachet | Ce face | De ce el |
| --- | --- | --- |
| `@nestjs/core`, `@nestjs/common` (NestJS 12) | Cadrul serverului: **controllere** (rutele), **servicii** (logica), **guard-uri** (cine are voie), **module** (cum se leagă). | Impune o structură clară, ușor de explicat într-o lucrare: fiecare modul în folderul lui, fiecare responsabilitate într-o clasă. **Injecția de dependențe** (Nest dă fiecărei clase obiectele de care are nevoie) face codul ușor de testat. |
| `@nestjs/platform-express` | Leagă NestJS de **Express**, serverul HTTP clasic din Node. | E adaptorul implicit, cel mai cunoscut. |
| `@nestjs/throttler` | **Limitarea de rată**: câte cereri pe minut are voie o adresă IP. | Oprește ghicirea token-urilor și a CNP-urilor prin forță brută (demonstrația 4). |
| `reflect-metadata`, `rxjs` | Biblioteci de care NestJS are nevoie intern (metadatele decoratorilor `@Controller`, `@Get`; fluxurile asincrone). | Cerute de NestJS. |
| `pg` (node-postgres) | Conexiunea la **PostgreSQL**: trimite SQL și primește rânduri. | Proiectul scrie SQL de mână, **fără ORM**: fiecare interogare e vizibilă în cod, iar lucrurile delicate (`SELECT … FOR UPDATE`, tranzacții, constrângeri `UNIQUE`) se văd exact. Un ORM ar ascunde tocmai detaliile care contează pentru securitate. |
| `helmet` | Adaugă **antetele de securitate** la fiecare răspuns: HSTS (browserul folosește doar HTTPS), `X-Content-Type-Options: nosniff`, `X-Frame-Options`, `Referrer-Policy` și altele; scoate `X-Powered-By`. | Standardul de facto pentru Express; o linie de cod. |
| `multer` | Încărcarea de fișiere, adusă automat de `platform-express`. Proiectul nu o folosește direct. | Versiunea e **forțată** la 2.5.0 în `package.json` de la rădăcină (`overrides`), pentru că versiunile vechi aveau vulnerabilități cunoscute. |
| `asn1js`, `pkijs` | Citesc structurile **ASN.1** și **CMS** din SOD-ul cipului (formatul binar al certificatelor și semnăturilor). | Singurele biblioteci JavaScript complete pentru CMS. Semnăturile se verifică apoi prin `node:crypto` (OpenSSL), care suportă și curbele **brainpool** folosite de multe documente europene, spre deosebire de WebCrypto. |
| `@types/node`, `@types/pg`, `typescript` | Tipurile pentru TypeScript și compilatorul. | Doar la dezvoltare. |

**PostgreSQL 16** e baza de date: tabele cu coloane fixe, legături garantate între tabele, tranzacții. De ce el și nu MongoDB: votul are nevoie de **garanții tari**: o constrângere `UNIQUE` care face imposibil al doilea vot cu același credential, chiar dacă două cereri sosesc în aceeași milisecundă; un trigger care face board-ul imposibil de modificat; o tranzacție `REPEATABLE READ` care dă verificatorului un instantaneu consistent. **Supabase** e un serviciu care oferă PostgreSQL găzduit; proiectul îl poate folosi în loc de baza locală, prin variabila `DATABASE_URL`.

### Site-ul (`apps/web`)

| Pachet | Ce face | De ce el |
| --- | --- | --- |
| `react`, `react-dom` (React 19) | Construiește interfața din **componente**: funcții care primesc date și întorc ce se vede (JSX). Când datele se schimbă, React actualizează doar ce trebuie. | Cel mai răspândit, același model ca React Native, deci o singură „gândire” pentru site și telefon. |
| `react-router` | **Rutele** site-ului: `/`, `/scrutin/:id`, `/comisie`, `/comisie/nou` etc. Schimbă pagina fără reîncărcare. | Standardul pentru React. |
| `vite`, `@vitejs/plugin-react` | Unealta de **dezvoltare** (pornește site-ul local pe portul 5173 și îl reîncarcă instant la modificări) și de **build** (produce fișierele statice optimizate din `dist/`). | Foarte rapid, configurare minimă (fișierul `vite.config.ts` are câteva rânduri: pluginul React și formatul Web Workers). |
| `oxlint` | **Linter**: caută greșeli tipice în cod (variabile nefolosite, reguli ale hook-urilor React). | Scris în Rust, de zeci de ori mai rapid decât ESLint, fără configurare complicată. |
| `vitest` (doar pentru teste) | Rulează **testele automate ale site-ului** (`npm test -w @evoting/web`). | Folosește aceeași configurare ca Vite, deci înțelege direct TypeScript, JSX și importurile site-ului, fără pași în plus. |
| `jsdom` (doar pentru teste) | Un **browser simulat** în Node: DOM-ul (elementele paginii), evenimentele, `sessionStorage`. | Testele rulează în câteva secunde, fără Chrome și fără ecran, inclusiv în GitHub Actions. |
| `@testing-library/react`, `@testing-library/dom`, `@testing-library/user-event` (doar pentru teste) | Afișează componentele și le folosesc **ca un om**: caută butoane după text („Închide votul”), câmpuri după etichetă, tastează și dă clic. | Testele verifică ce vede utilizatorul, nu detaliile interne; o refactorizare care nu schimbă interfața nu le strică. |

Site-ul nu folosește nicio bibliotecă de componente (Material UI, Bootstrap): CSS-ul e scris de mână, în zece fișiere din `src/styles/`, ca interfața să rămână mică și ușor de explicat.

### Aplicația mobilă (`apps/mobile`)

| Pachet | Ce face | De ce el |
| --- | --- | --- |
| `react-native` 0.86 | React pentru telefon: componentele devin elemente native Android (nu o pagină web). | Același limbaj și aceleași pachete comune ca restul proiectului. |
| `expo` (SDK 57) | O platformă peste React Native: unelte de build, module gata făcute. Aplicația se încearcă doar ca APK construit pe GitHub (Expo Go nu mai e folosit din 15 decembrie: n-avea modulele native). | Elimină aproape toată configurarea Android. Modulele native proprii se scriu ca **Expo Modules** (Kotlin). |
| `expo-router` | Navigarea între ecrane după **structura folderelor**: fișierul `src/app/scrutin/[id]/vot.tsx` devine ecranul `/scrutin/<id>/vot`. | Același model ca rutele web; ecranele se găsesc ușor. |
| `expo-camera` | Camera, pentru fotografierea zonei MRZ. | Modulul oficial Expo. |
| `expo-secure-store` | Stocare **criptată** pe telefon (cu o cheie din Android Keystore) pentru profil, credential și chitanța votului. | Cheia secretă a credentialului și datele de pe buletin nu trebuie să stea în clar. |
| `expo-local-authentication` | Dialogul de deblocare al telefonului (amprentă, față sau PIN), pentru blocarea aplicației și confirmarea votului; adăugat pe 3 dec., cu acordul autorului. | Modulul oficial Expo; aplicația primește doar „da” sau „nu”, nu vede amprenta sau fața. |
| `expo-font` și fontul Atkinson Hyperlegible | Fontul aplicației (Next pentru text, Mono pentru coduri), încărcat la pornire din `assets/fonts/`; adăugat pe 4 dec. | Desenat de Braille Institute pentru lizibilitate (I, l, 1 și O, 0 nu se confundă); `expo-font` vine deja cu Expo. |
| `expo-file-system` | Fișierul în care serverul integrat își păstrează datele, în folderul privat al aplicației. | Venea deja cu `expo`; acum e declarat direct. SecureStore e făcut pentru valori mici, nu pentru tot registrul. |
| `expo-crypto` | Numere aleatoare sigure. Motorul Hermes nu are `crypto.getRandomValues`, iar `src/lib/polyfills.ts` îl adaugă din acest modul. | Fără el, `@noble` n-ar avea de unde lua numere aleatoare. |
| `expo-clipboard` | Copierea codului de urmărire și a datelor de audit. | Modulul oficial. |
| `expo-constants`, `expo-linking`, `expo-status-bar` | Cerute de Expo Router (configurarea aplicației, legăturile, bara de stare). | Dependențe standard ale unui proiect Expo. |
| `react-native-screens`, `react-native-safe-area-context` | Ecranele native și marginile sigure (zona camerei, bara de jos). | Cerute de navigare. |
| `react-native-web`, `react-dom` | Rularea aplicației și în browser (`npx expo start --web`). | Pentru demonstrații și teste fără telefon. |
| `@noble/curves`, `@noble/hashes` | Aceleași ca la `packages/crypto`, instalate și aici. | Pentru că aplicația are `node_modules` propriu, bibliotecile pachetelor comune trebuie să fie și în el. |
| `@evoting/crypto`, `@evoting/api` | Pachetele comune ale proiectului, prin `file:`. | Același cod ca pe server. |

**Modulele native Kotlin** (în `apps/mobile/modules/`):

| Bibliotecă | Ce face | De ce |
| --- | --- | --- |
| **JMRTD** 0.8.9 | Implementarea ICAO 9303 pentru documente cu cip: PACE, citirea DG1 și SOD. | Biblioteca de referință open-source pentru pașapoarte și cărți de identitate electronice. |
| **SCUBA** (`scuba-sc-android`) | Legătura dintre JMRTD și NFC-ul Android (IsoDep). | Cerută de JMRTD pe Android. |
| **BouncyCastle** (`bcprov`) | Criptografia de care are nevoie PACE pe curbe eliptice. | Android are o versiune redusă; modulul o înlocuiește cu cea completă. |
| **ML Kit Text Recognition** 16.0.1 | Recunoașterea textului din fotografie (OCR), pe telefon, fără internet. | Alternativa din plan la Tesseract: biblioteca Google pentru Android, cu modelul inclus în aplicație, fără configurare în plus. Parserul MRZ e separat, deci motorul se poate schimba fără să atingă restul. |

### Uneltele din linia de comandă (`tools/`)

`tools/trustee`, `tools/verifier` și `tools/simulator` nu au nicio bibliotecă externă: folosesc doar `@evoting/crypto`, `@evoting/api` și modulele încorporate în Node (`parseArgs`, `readline`, `crypto`). Cu cât mai puține dependențe are programul care ține cheia secretă a unui trustee, cu atât e mai mică suprafața de atac.

### Demonstrațiile de atac (`demos/attacks`)

Folosesc `pg` (demonstrația 5 modifică direct baza de date) și pachetele comune.

### Calitatea codului (rădăcina)

| Unealtă | Ce face |
| --- | --- |
| `prettier` | **Formatează** tot codul la fel (ghilimele simple, fără `;`, rânduri de cel mult 160 de caractere). Comanda `npm run format`; CI-ul verifică cu `npm run format:check`. |
| `oxlint` | **Linter** pe tot monorepo-ul, cu regulile din `.oxlintrc.json`. Comanda `npm run lint`. |

### Infrastructura

| Unealtă | Ce face | De ce |
| --- | --- | --- |
| **Docker** | Împachetează un program cu tot ce-i trebuie (Node, biblioteci) într-o **imagine**, care rulează la fel pe orice calculator, ca **container**. | „Merge pe calculatorul meu” devine „merge oriunde”. |
| **Docker Compose** | Pornește mai multe containere legate între ele, descrise în `docker-compose.yml`: PostgreSQL, serverul, site-ul și Caddy. | Tot sistemul pornește cu o comandă. |
| **nginx** | Server web care livrează fișierele statice ale site-ului, în containerul `web`. | Mic, rapid, standard pentru site-uri statice. |
| **Caddy** | **Reverse proxy** cu **HTTPS automat**: primește cererile pe portul 443, le criptează cu TLS și le trimite site-ului sau serverului (`/api`). | Obține și reînnoiește singur certificatele (Let's Encrypt pentru un domeniu real, un certificat local pentru `localhost`). Configurarea are 17 rânduri. |
| **GitHub Actions** | Rulează automat, la fiecare `git push`, lint-ul, formatarea, toate testele și build-ul (`ci.yml`), plus, la cerere, construirea APK-ului Android (`android-apk.yml`), iar la fiecare schimbare a aplicației, pornirea ei pe un emulator Android (`android-emulator.yml`). | Orice greșeală e prinsă înainte să ajungă în versiunea finală. |

## 3.4 Ce nu s-a folosit, și de ce

| Nu s-a folosit | De ce |
| --- | --- |
| Un ORM (Prisma, TypeORM) | SQL-ul scris de mână arată exact blocările și constrângerile de care depinde securitatea. |
| Jest, Mocha | `node:test`, încorporat în Node, e suficient și nu adaugă dependențe. |
| Redux sau alte biblioteci de stare | Starea e mică: un hook `useAsync` pentru încărcări și un context React pentru sesiunea alegătorului. |
| O bibliotecă de componente UI | CSS scris de mână, ca interfața să fie mică și controlată. |
| Biblioteci criptografice native (libsodium, OpenSSL pe telefon) | Ar fi însemnat cod diferit pe fiecare platformă; `@noble` e același peste tot. |
| Blockchain | Un registru append-only cu lanț de hash-uri și hash publicat independent dă aceeași proprietate (istoria nu se poate rescrie fără să se observe), fără costul și complexitatea unui blockchain. |

---

# Partea 4. Harta proiectului: fiecare folder și fiecare fișier

## 4.1 Cum citești numele fișierelor

| Terminația | Ce conține |
| --- | --- |
| `.ts` | cod TypeScript |
| `.tsx` | cod TypeScript cu JSX, adică interfață React (site sau telefon) |
| `.js`, `.mjs` | JavaScript (configurări Expo, macheta veche) |
| `.json` | date sau configurări (`package.json`, `tsconfig.json`, rapoarte) |
| `.sql` | instrucțiuni pentru baza de date (migrările) |
| `.kt`, `.gradle` | cod Kotlin și build-ul Android ale modulelor native |
| `.css` | stilurile site-ului |
| `.yml` | configurări YAML (Docker Compose, GitHub Actions) |
| `.md` | documentație Markdown |
| `.sh`, `Dockerfile`, `Caddyfile`, `nginx.conf` | scripturi și configurări de infrastructură |

Câteva foldere apar doar pe calculatorul tău și **nu sunt în git**: `node_modules/` (bibliotecile instalate), `dist/` și `dist-test/` (codul compilat), `apps/mobile/android/` (proiectul Android generat de Expo), `apps/backend/pki/` (PKI-ul de test generat). Fișierele `.env` cu secretele nu se urcă niciodată.

Pentru că toate pachetele se compilează din `src/` în `dist/`, importurile din cod se scriu cu `.js` la final (`import { x } from './y.js'`), chiar dacă fișierul sursă e `y.ts`: Node rulează fișierele compilate.

## 4.2 Rădăcina proiectului

| Fișier | Ce face |
| --- | --- |
| `package.json` | Declară monorepo-ul (lista `workspaces`), scripturile comune (`build`, `build:packages`, `test`, `lint`, `format`, `format:check`, `typecheck`), versiunea minimă de Node (22.12), forțarea versiunii `multer` și cele două unelte de calitate (`oxlint`, `prettier`). |
| `package-lock.json` | Versiunile exacte ale tuturor bibliotecilor instalate. Nu se editează de mână. |
| `tsconfig.base.json` | Setările TypeScript comune tuturor pachetelor: JavaScript modern (ES2022), module Node (`NodeNext`), modul `strict`, erori pentru variabile și parametri nefolosiți. Fiecare pachet le moștenește cu `extends`. |
| `.prettierrc` | Regulile de formatare: fără `;`, ghilimele simple, rânduri de 160 de caractere, virgulă finală, sfârșit de rând LF. |
| `.prettierignore` | Ce nu formatează prettier: fișierele generate (inclusiv `docs/test-vectors.json`), macheta, APK-ul și documentația Markdown (tabelele se scriu de mână). |
| `.oxlintrc.json` | Regulile linterului pentru tot proiectul: categoriile „corectitudine” (eroare) și „suspect” (avertisment), regulile hook-urilor React, variabilele nefolosite permise doar cu prefixul `_`. |
| `.gitignore` | Ce nu intră în git: `node_modules`, `dist`, `.env`, jurnalele, fișierele de cheie ale trustees (`*.trustee-key.json`) și fișierele compilate ale verificatorului în Python (`__pycache__`). |
| `.gitattributes` | Scripturile `.sh` și Dockerfile-urile rămân cu sfârșit de rând LF și pe Windows, altfel nu rulează în containerele Linux. |
| `.dockerignore` | Ce nu se trimite la construirea imaginilor Docker (`node_modules`, `.env`, aplicația mobilă, PKI-ul de test). |
| `.env.example` | Șablonul fișierului `.env` pentru Docker Compose: cheia HMAC, token-ul comisiei, cheia sesiunilor, adresa Supabase, adresa site-ului pentru Caddy, originile CORS. Se copiază în `.env` și se completează. |
| `docker-compose.yml` | Tot sistemul, configurat ca în producție: `db` (PostgreSQL 16), `backend` (urna), `registrar` (autoritatea de înregistrare), `web` (nginx cu site-ul) și `proxy` (Caddy, HTTPS). Doar Caddy are porturi publice; PKI-ul de test e oprit. Partea 10.5. |
| `docker-compose.dev.yml` | Se pune peste `docker-compose.yml`, pentru dezvoltare și demo: porturile directe (site :8080, API :3000) și PKI-ul de test pentru cipurile simulate (`GENERATE_TEST_PKI` și `ALLOW_TEST_PKI`). |
| `LICENSE` | Licența proiectului: MIT. |
| `THIRD_PARTY_LICENSES.md` | Licențele componentelor terțe: bibliotecile native ale aplicației (JMRTD și SCUBA, LGPL-2.1; Bouncy Castle; ML Kit), fonturile (OFL-1.1) și pachetele npm, cu notele de copyright și textele integrale. Generat de `scripts/third-party-licenses.mjs`. |
| `licenses/` | Textele licențelor care nu vin din `node_modules`: LGPL-2.1 (JMRTD, SCUBA) și licența Bouncy Castle. |
| `CHANGELOG.md` | Jurnalul schimbărilor, pe versiuni (formatul Keep a Changelog); Release-ul unei versiuni își ia notele de aici. |
| `README.md` | Prezentarea proiectului, structura, pornirea rapidă, Supabase. |
| `infra/Caddyfile` | Configurarea lui Caddy: certificat local pentru `localhost`, `/api/*` trimis la server (fără prefix; înregistrarea la autoritate), restul la site, plus antetele de securitate (Content-Security-Policy, HSTS, X-Frame-Options și celelalte, aceleași ca în `apps/web/nginx.conf`). Pentru un domeniu real se schimbă adresa și se scoate `tls internal`. |
| `.github/workflows/ci.yml` | La fiecare `git push`: instalare (și Python 3.12 cu `cryptography` și `asn1crypto`), lint, verificarea formatării, toate testele (cu un PostgreSQL pornit ca serviciu, inclusiv testul cap-coadă al verificatorului în Python), vectorii de test (`--check`), testele verificatorului în Python, build; separat, `npm run audit:check` (pică la orice problemă gravă nemotivată în dependențe, și la aplicația mobilă), separat, tipurile aplicației mobile și împachetarea ei pentru Android. |
| `.github/workflows/android-apk.yml` | La fiecare push care schimbă aplicația sau pachetele comune: un build de **verificare** al APK-ului, semnat cu o cheie temporară, păstrat doar ca artifact (nu atinge niciun Release public). La cerere (Actions → Android APK → Run workflow): APK-ul semnat cu cheia proiectului, ca artifact sau, cu „publicare: test”, în Release-ul de test `apk` (link-ul fix `…/releases/download/apk/vot-verificabil.apk`). |
| `.github/workflows/release.yml` | „Lansare”: la un tag `vX.Y.Z`, verifică versiunea și CHANGELOG-ul, construiește APK-ul semnat cu cheia proiectului și publică Release-ul stabil, cu suma SHA-256. Ultima versiune stabilă: `…/releases/latest/download/vot-verificabil.apk`. |
| `.github/scripts/android-keystore.sh` | Cheia de semnare din CI: a proiectului, decodată din secretele `ANDROID_*` (pică dacă lipsesc sau parola e greșită), sau una temporară pentru build-urile de verificare. |
| `.github/workflows/android-emulator.yml` | Construiește aplicația ca release (pentru x86_64), o pornește pe un emulator Android și păstrează jurnalul (logcat), jurnalul închiderilor și o captură de ecran (artifactul `emulator`). Rulează singur la fiecare schimbare din `apps/mobile` sau `packages`, și la cerere; pică dacă aplicația nu mai rulează după 30 de secunde. |
| `scripts/audit-check.mjs` | `npm audit` pe proiect și pe aplicația mobilă; pică la orice problemă gravă (high, critical) din dependențele de producție, în afară de excepțiile scrise în el, fiecare cu motivul și o dată-limită (`npm run audit:check`). |
| `scripts/version.mjs` | Versiunea proiectului, aceeași în toate `package.json`-urile, în aplicație și în lockfile-uri: `check` (în CI; cu `--tag` și față de tag) și `set X.Y.Z`. |
| `scripts/changelog.mjs` | Notele unei versiuni din `CHANGELOG.md` (pentru Release) și verificarea formatului. |
| `scripts/generate-release-keystore.mjs` | Generează, o singură dată, cheia de semnare a aplicației Android (PKCS12, RSA 4096), în afara proiectului, cu o parolă aleatoare, și afișează cele patru secrete de pus în GitHub. Folosește `keytool` sau, fără JDK, Docker. |
| `scripts/test-vectors.mjs` | Generează `docs/test-vectors.json` din implementarea reală, determinist (scalari și chei fixe, aleatorul dovezilor înlocuit cu unul determinist, doar aici); cu `--check` (în CI) îl reface în memorie și pică dacă diferă. Rezultatul așteptat al fiecărui scrutin vine din verificatorul public. |
| `scripts/third-party-licenses.mjs` | Generează `THIRD_PARTY_LICENSES.md` și listele de licențe din aplicație și site; cu `--check` (în CI), pică dacă nu mai sunt la zi. La aplicație ia exact pachetele din bundle, din harta sursă. |

## 4.3 `packages/crypto`: matematica

Tot ce ține de criptografie, scris o singură dată și folosit de server, telefon, site, CLI-ul trustee-ului și verificator.

| Fișier | Ce face |
| --- | --- |
| `package.json` | Numele `@evoting/crypto`, cele două dependențe `@noble/*` cu versiuni fixate exact, scripturile `build`, `test`, `typecheck` și cele două intrări: `@evoting/crypto` (peste tot) și `@evoting/crypto/node` (doar în Node). |
| `tsconfig.json`, `tsconfig.node.json`, `tsconfig.test.json` | Compilarea surselor (`src` → `dist`, fără tipurile Node, ca biblioteca să meargă și în browser și pe telefon), a folderului `src/node` separat (cu tipurile Node) și a surselor plus testelor (`→ dist-test`). |
| `README.md` | Lista fișierelor și a testelor. |
| `src/encoding.ts` | Hex (`bytesToHex`, `hexToBytes`, `isHex` strict) și **JSON canonic** (`canonicalJson`: chei sortate, câmpurile `undefined` scoase, numerele infinite respinse). |
| `src/group.ts` | Grupul **ristretto255**: ordinul `Q`, generatorul `G`, scalari aleatori din 64 de octeți reduși modulo q, codificări stricte (`pointFromHex` respinge punctele invalide, `scalarFromHex` respinge valorile ≥ q), înmulțiri în timp constant pentru secrete (`mulSecret`) și rapide pentru date publice (`mulPublic`). |
| `src/hash.ts` | SHA-256 (`sha256Hex`), `hashObject` (hash-ul JSON-ului canonic), HMAC, `cnpHmac` și `hashToScalar` (provocarea Fiat-Shamir, cu lungimea fiecărei părți în față). |
| `src/types.ts` | Formele JSON publice: `Ciphertext` (a, b), `ChaumPedersenProof` (c, s), `ZeroOneProof` (c0, c1, s0, s1), `Ballot` (dovezile: `sum` la un scrutin, `sums` la mai multe), `ElectionParams` (cu `contests`, împărțirea pe scrutine), `TrusteePublicKey`, `PartialDecryption`, `BoardEntry`. |
| `src/elgamal.ts` | Criptarea ElGamal exponențială (`encrypt`, `encryptPoints`), adunarea criptotextelor (`addCiphertexts`), cheia publică decodată o dată și ținută minte cu tabele precalculate (`preparePublicKey`), decriptarea cu cheia completă (doar în teste). |
| `src/proofs.ts` | Cele patru dovezi: Schnorr (`proveSchnorr`, `verifySchnorr`), Chaum-Pedersen (`proveEqualLogs`, `verifyEqualLogs`), disjunctiva 0/1 (`proveZeroOne`, `verifyZeroOne`) și etichetele lor (`DOMAIN`). |
| `src/credential.ts` | Credentialul **Ed25519**: generare, verificarea unei chei publice, semnare, verificarea semnăturii, textul semnat la autentificare (`authMessage`); semnătura **autorității de înregistrare** peste (scrutin, credential): `signRegistration`, `verifyRegistration` (2.20). |
| `src/ballot.ts` | `encryptBallot` (criptotextele, dovezile, semnătura; o alegere sau câte una per scrutin), `verifyBallot` (forma, semnătura, dovezile, inclusiv suma per scrutin), `auditBallot` (provocarea Benaloh, cu mai multe alegeri), `contestLayout` și `contestRanges` (împărțirea pe scrutine, 2.18), amprentele buletinului (`ballotDigest`, `ballotHash`). |
| `src/audit-chain.ts` | **Lanțul jurnalului de audit** (protocolul 2): geneza per scrutin, hash-ul unei intrări (codificarea cu lungimi), `appendAuditEntry` (serverul integrat), `checkAuditChain` (verificatorul). Pe serverul real, același calcul îl face trigger-ul din migrarea 013. |
| `src/board.ts` | Board-ul: hash-ul genesis, hash-ul unei intrări, `appendEntry` (intrarea următoare), `checkOwnEntry` (verificarea propriului vot după cod), `countedEntries` (buletinele care se numără: toate, sau cu revotul ultimul al fiecărui credential, 2.19), `normalizeTrackingCode`, `boardTimestampStatement` și `boardTimestampImprint` (ce se marchează în timp la închidere). |
| `src/trustee.ts` | `generateTrusteeKey` (xᵢ, Yᵢ și dovada Schnorr), `verifyTrusteeKey`, `combinePublicKeys` (Y = ΣYᵢ), `partialDecrypt` și `verifyPartialDecryption`. |
| `src/dkg.ts` | **Trustees t-din-n** (2.17): `dealShares` (polinomul, angajamentele, părțile criptate), `checkDealing`, `openShare` (deschiderea și verificarea unei părți), `makeComplaint` și `checkComplaint` (contestația verificabilă public), `verificationKey` (Y′ⱼ), `thresholdKey` (x′ⱼ), `lagrangeCoefficients`. |
| `src/tally.ts` | `computeAggregate` (suma criptotextelor per candidat, și pentru o bucată din board), `sumAggregates` (suma unor agregate parțiale), `babyStepGiantStep`, `combinePartialDecryptions` (totalurile; la t-din-n, cu coeficienții Lagrange). |
| `src/verify.ts` | **Verificatorul public**, `verifyElection`: cei opt pași (cheile, cu angajamentele la protocolul 2, lanțul cu orele, marca de timp RFC 3161, credentialele, dovezile, agregatul, decriptarea, jurnalul de audit), fiecare eroare cu locul ei exact, progres și cedarea periodică a controlului. Înțelege și noutățile din 3 dec.: împărțirea pe scrutine (suma per scrutin), revotul (agregatul din ultimul vot al fiecăruia), pragul t-din-n (împărțirile, confirmările, cheile Y′ⱼ, interpolarea Lagrange), semnăturile autorității de înregistrare și scrutinul anulat. Partea scumpă o face un `BallotWork` (un fir sau mai multe). O intrare malformată e raportată, nu oprește verificarea. |
| `src/parallel.ts` | **Lucrul în paralel**, comun tuturor platformelor: `sequentialWork`, `createParallelWork` (bazinul de „lucrători”: bucăți de board, primul fir liber, rezultatele la loc în ordine), `handleWorkRequest`. Bazinul primește și cereri simultane: `checkBallot` validează un singur buletin pe un fir liber (folosit de server, `BALLOT_WORKERS`). |
| `src/node/parallel.ts`, `src/node/worker.ts` | Adaptorul pentru Node (`@evoting/crypto/node`): `createNodeWork` pornește `worker_threads` care rulează `worker.ts`; `defaultThreads` = numărul de nuclee. Folosit de `evoting-verify`, de CLI-ul trustee-ului și de simulator. |
| `src/index.ts` | Ce se exportă din pachet (tot ce folosesc celelalte componente). |
| `test/helpers.ts` | `simulateElection` (un scrutin complet fără server, cu tot cu decriptare) și `forgeBallot` (buletine trișate care încearcă să păcălească dovezile). |
| `test/encoding.test.ts` | 6 teste: JSON canonic, HMAC pe vectorul oficial RFC 4231, scalari și hex invalide. |
| `test/elgamal.test.ts` | 4 teste: criptare/decriptare, criptotexte diferite pentru același vot, adunarea, baby-step giant-step. |
| `test/ballot.test.ts` | 13 teste: buletinul corect și toate felurile de buletin trișat, semnătura, provocarea Benaloh. |
| `test/trustee.test.ts` | 6 teste: dovada Schnorr, chei invalide, decriptarea cu toți trustees, trustee care trișează. |
| `test/verifier.test.ts` | 18 teste: scrutinul corect și manipulările (inclusiv ore greșite, opțiuni inventate în rezultat, scrutin fără trustees), verificarea propriului vot, progresul. |
| `test/parallel.test.ts` | 10 teste: raport identic pe `worker_threads` reale (și cu buletine trișate), `checkBallot` cu buletine simultane, ordinea rezultatelor, agregatul pe bucăți, un fir căzut, o intrare malformată, auditul Benaloh cu date incomplete, cheile Ed25519 de ordin mic. |
| `test/dkg.test.ts` | 7 teste: părțile se deschid și corespund angajamentelor; oricare t trustees refac cheia, t − 1 nu; decriptarea cu oricare 2 din 3 și verificatorul; o decriptare cu partea brută sau sub prag e prinsă; angajamente greșite, confirmare lipsă; contestația întemeiată, nefondată și falsă. |
| `test/contests.test.ts` | 9 teste: buletinul cu două scrutine (dovezi, Benaloh), alegeri greșite, mutarea pe altă împărțire, formatul vechi păstrat; verificatorul pe scrutine multiple, opțiuni amestecate, revotul, autoritatea de înregistrare, scrutinele vechi. |

## 4.4 `packages/api`: legătura dintre programe

Tot ce au în comun clienții (site, telefon, CLI-uri) cu serverul: forma cererilor și a răspunsurilor, clientul HTTP, serverul integrat, citirea actelor de identitate și pașii alegătorului.

| Fișier | Ce face |
| --- | --- |
| `package.json`, `tsconfig*.json`, `README.md` | Ca la `crypto`; singura dependență e `@evoting/crypto`. |
| `src/index.ts` | Exporturile pachetului `@evoting/api`. |
| `src/contract/index.ts` | Adună toate tipurile contractului. |
| `src/contract/election.ts` | Scrutinul (`Election`, stările cu `cancelled`, `Contest`, `Candidate` cu `kind` și `contest`, `Trustee` cu datele t-din-n, statisticile cu `voters`, `quorum`, `cancellation`, `allowRevote`, `threshold`, `registrarPublicKey`), cererile comisiei (`CreateElectionInput` cu `candidates` sau `contests`, `allowBlank`, `requireNfc`, `quorum`, `allowRevote`, `threshold`; `UpdateElectionInput`), token-urile trustees, importul și scoaterea din listă. |
| `src/contract/voter.ts` | Înregistrarea (OCR, NFC, nivelul de încredere, `replacedPrevious`; în lista publică și `registrarSignature`), provocarea, sesiunea, chitanța votului (`BallotReceipt`). |
| `src/contract/board.ts` | Ce publică serverul pentru verificare: capul board-ului, o pagină din board (`BoardPage`), agregatul, rezultatul, jurnalul, pachetul de audit. |
| `src/contract/admin.ts` | Comisia: rolurile `comisie` / `observator`, identitatea autentificată, membrii, membrul creat (cu token-ul afișat o dată), sesiunea (`AdminSession`), `AdminCheck` (identitatea, dacă serverul cere confirmarea dublă, expirarea sesiunii) și cererile confirmării duble (`PendingAction`, `RequestActionInput`). |
| `src/contract/system.ts` | `HealthInfo`: răspunsul de la `/health`, cu versiunea protocolului, versiunea minimă a aplicației și versiunea serverului. |
| `src/contract/errors.ts` | `ApiError`: o eroare cu codul HTTP (0 = serverul nu răspunde) și, la unele erori, un cod stabil (`code`, de exemplu `PA_DSC_REVOKED` sau `AA_CHALLENGE_INVALID`), pe care aplicația îl traduce pe înțeles. |
| `src/contract/client.ts` | Interfața `ApiClient`: lista tuturor operațiilor (citiri publice, comisie, trustees, alegător). Clientul HTTP și serverul integrat o implementează identic, deci ecranele nu știu cu care vorbesc. |
| `src/client/http.ts` | **Clientul HTTP real**: `fetch` cu `Authorization: Bearer …`, erorile NestJS transformate în mesaje clare (cu `code`, când serverul îl trimite), `429` tradus în „Prea multe încercări”; timeout explicit (`timeoutMs`, implicit 30 s, codul `TIMEOUT`). Cu `adminCredential` (CLI-uri, simulator, teste), clientul intră singur în panou (`/admin/login`) și din nou când sesiunea expiră. |
| `src/client/stream.ts` | `fetchAuditBundleStream`: pachetul de audit descărcat în flux (NDJSON, linie cu linie), pentru board-uri mari; folosit de `evoting-verify`. |
| `src/mock/index.ts` | `createMockBackend`: pornește serverul integrat; la prima cerere reia starea salvată (`storage`: fișier pe telefon, `localStorage` în browser) sau generează scrutinele de demonstrație; salvează după fiecare cerere care schimbă ceva; latența rețelei, închiderea automată; `openEnrollment` (orice CNP valid devine eligibil la înregistrare, doar în modul demonstrativ). |
| `src/mock/state.ts` | Starea (echivalentul tabelelor serverului) și contextul comun: HMAC-ul, jurnalul, „fotografiile” scrutinelor; `dump` și `restore` (starea ca JSON, cu versiune: o stare stricată sau veche se ignoră). |
| `src/mock/rules.ts` | Regulile serverului, aplicate pe starea din memorie: modificare, ștergere, deschidere, închidere automată, chei, import, înregistrare și re-înregistrare, vot în interval, numărare. Aceleași mesaje ca serverul real. |
| `src/mock/seed.ts` | Cele trei scrutine de demonstrație (unul deschis, cu vot alb; unul în configurare; unul numărat), cu date relative la „acum”. |
| `src/mock/client.ts` | Implementarea `ApiClient` rută cu rută peste starea din memorie. |
| `src/mock/tools.ts` | **Uneltele demonstrative**: țin locul CLI-ului de trustee și al alegătorilor (cheile trustees, alegători de test — prin NFC, cu un cip de test, la scrutinele „doar NFC” —, decriptarea, `closeAndTally`: votul încheiat și numărat la cerere, un CNP propriu adăugat în listă, MRZ de test). |
| `src/mock/random.ts` | Numere aleatoare cu sămânță (ca demonstrațiile să fie la fel la fiecare pornire), latență, copiere. |
| `src/mock/contract-helpers.ts` | Re-exporturi și identitatea comisiei pe serverul integrat. |
| `src/identity/cnp.ts` | Validarea CNP-ului (format, prima cifră, data, județul, cifra de control), un generator de CNP-uri fictive valide, `cnpBirthDate` (data nașterii din CNP) și `parseCnpList` (CSV-ul cu CNP-uri: antet, coloane, ghilimele, liniile greșite cu numărul lor), comun importului și scoaterii, pe serverul real și pe cel simulat. |
| `src/identity/mrz.ts` | Parserul MRZ (TD1, TD2, TD3): curăță textul OCR, corectează confuziile (O/0, I/1, „«”), verifică toate cifrele de control, reconstituie CNP-ul, spune dacă actul e expirat. |
| `src/identity/mrz-build.ts` | Construiește MRZ-uri de test (TD1 pentru CEI, TD2 pentru buletinul vechi). |
| `src/identity/dg1.ts` | DG1 de pe cip: extrage MRZ-ul din structura binară `61 { 5F1F <MRZ> }` și invers; conversii base64. |
| `src/identity/chip.ts` | Rezultatul protecției anti-clonare (ICAO 9303: Chip Authentication și Active Authentication), pe înțeles: `chipSummary` (ce a aflat telefonul la citire) și `chipCheckLabel` (ce a confirmat serverul). |
| `src/voter.ts` | **Pașii alegătorului**, comuni telefonului, simulatorului și testelor: `electionParams` (cu împărțirea pe scrutine), `authenticate`, `prepareBallot` (o alegere sau câte una per scrutin), `submitBallot`, `recoverReceipt` (chitanța pierdută, de pe board), `verifyOwnBallot` (caută codul, verifică local și spune dacă votul a fost înlocuit de unul ulterior). |
| `src/format.ts` | Etichete și formatări comune site-ului și telefonului: numele stărilor, metodelor, nivelurilor și rolurilor, „Vot alb”, date în română (scurte pentru ecrane, cu anul pentru documente: `formatFullDateTime`), hash-uri scurtate, procente, `plural` („1 cheie”, „2 chei”, „20 de chei”), `decimal` și procentele cu virgulă („58,2%”), durate („2 zile și 3 ore”, „21 de ore”), poziția față de intervalul scrutinului (`intervalPhase`). |
| `src/contests.ts` | Scrutinele de pe buletin: `contestGroups` (opțiunile grupate), `contestSizes`, `contestsInput` (cererea comisiei: `candidates` sau `contests`), `buildBallot` (ID-urile și pozițiile opțiunilor, votul alb la finalul fiecărui scrutin), comune serverului și simulatorului. |
| `src/quorum.ts` | Cvorumul: variantele din formular, `parseQuorum`, `quorumRequired`, `quorumState` (câți trebuie, câți au votat, câți mai lipsesc), `quorumLabel`. |
| `src/trustee/keyfile.ts` | **Fișierul de cheie al trustee-ului, versiunea 3**: AES-256-GCM cu metadatele ca date asociate autentificate (A5), scrypt (@noble/hashes) și WebCrypto, comun CLI-ului și panoului; citește și fișierele versiunii 2. Pachetul ceremoniei automate (`TrusteeKeyBundle`). |
| `src/trustee/ceremony.ts` | Pașii trustees, comuni CLI-ului și panoului: `newTrusteeKey` (cheia, dovada, angajamentul), `revealKey`, `submitAllTrusteeKeys` (simulator, teste), `runKeyCeremony` (modul rapid din panou) și `decryptAsTrustee` (verificarea registrului înainte de decriptarea parțială). |
| `src/timestamp/index.ts` | **Marca de timp RFC 3161** (`@evoting/api/timestamp`, separat, pentru că aduce pkijs): cererea către autoritate, despachetarea răspunsului și verificarea (amprenta, semnătura CMS, scopul „timeStamping”, lanțul până la rădăcina de încredere, `createTimestampVerifier`). Rădăcina FreeTSA e în `roots.ts` și `freetsa-root.pem`. |
| `src/timestamp/test-tsa.ts` | O autoritate de marcare a timpului de test, pentru testele automate (fără internet). |
| `src/audited-ballot.ts` | Buletinele auditate (Benaloh pe alt dispozitiv): codurile scurte (fără caractere care se confundă), normalizarea lor, forma buletinului primit. |
| `src/electronic-voters.ts` | `electronicVotersRefusal`: lista celor care au votat electronic se poate cere doar după închidere (2.22); aceeași regulă pe serverul real și pe cel integrat. |
| `src/threshold.ts` | Pragul t-din-n: `parseThreshold` (2 ≤ t < n, altfel toți), `thresholdLabel` („oricare 2 din 3 trustees”). |
| `src/benchmark.ts` | Măsurătorile de pe telefon (`runBallotBenchmark`: criptare, verificare, audit Benaloh, de N ori; `timingStats`), folosite de ecranul „Măsurători” și testate în Node. |
| `src/version.ts` | `VERSION` (versiunea proiectului, ținută la zi de `scripts/version.mjs`), `PROTOCOL_VERSION` (2), `compareVersions`, `appCompatibility` (aplicația sub versiunea minimă a serverului sau un protocol mai nou) și `LATEST_APK_URL`. |
| `src/final-check.ts` | `finalCheck`: verificarea finală după numărare (chitanța în registrul închis, ultimul vot la revot, verificatorul public pe tot scrutinul, fără marca de timp). |
| `src/privacy.ts` | `PRIVACY_SECTIONS`: textul paginii „Confidențialitate”, același în aplicație și pe site. |
| `src/active-authentication.ts` | Politica Active Authentication a scrutinelor „doar NFC”: `parseActiveAuthentication` și textele afișate („Dacă e disponibilă”, „Obligatorie”). |
| `src/result-export.ts` | **„Export rezultate”**: `buildResultExport` (din pachetul de audit: metadatele, opțiunile cu voturile și procentele, hash-ul registrului, marca de timp), `resultExportJson`, `resultExportCsv` (RFC 4180, cu BOM și CRLF). |
| `src/use-async.ts` | `createUseAsync(React)`: hook-ul de încărcare a datelor, scris o singură dată și construit de site și de aplicație, fiecare cu React-ul lui. |
| `test/cnp.test.ts` | 5 teste: validarea, data nașterii din CNP, formatele greșite, generatorul, lista CSV. |
| `test/mrz.test.ts` | 7 teste: exemplele oficiale ICAO, buletinul vechi, CEI, zgomotul OCR, text fără MRZ. |
| `test/dg1.test.ts` | 3 teste: împachetare/despachetare, DG1 invalid, base64. |
| `test/mock.test.ts` | 18 teste: scrutinul complet pe serverul integrat (verificat de verificatorul public), demonstrațiile, re-înregistrarea, votul alb, modificarea și ștergerea, intervalul, uneltele demonstrative, scoaterea din listă, „doar NFC”, cvorumul și anularea, scrutinele multiple, revotul, t-din-n (cu o contestație), autoritatea de înregistrare, datele păstrate între porniri, înscrierea deschisă, votul încheiat și numărat la cerere. |
| `test/format.test.ts` | 6 teste: acordul numeralelor („20 de chei”, „105 voturi”), duratele, procentele și zecimalele cu virgulă, faza intervalului, amprenta de culoare a hash-urilor. |
| `test/benchmark.test.ts` | 3 teste: statisticile, măsurătorile pe buletine reale (și cu două scrutine). |

## 4.5 `apps/backend`: serverul

NestJS + PostgreSQL. Un folder per modul (o „responsabilitate”). Fiecare modul are de obicei un **controller** (primește cererile HTTP) sau un **serviciu** (face treaba), ori amândouă.

**Configurare și pornire**

| Fișier | Ce face |
| --- | --- |
| `package.json` | Numele `@evoting/backend`, dependențele (Partea 3.3), scripturile: `build`, `start`, `dev` (compilează și pornește cu `.env`), `migrate`, `backup` (copia bazei), `registrar-key` (cheile autorității de înregistrare), `csca` (certificatele unei țări dintr-o CSCA Master List), `crl` (listele de revocare ale CSCA-urilor), `purge` (ștergerea datelor de identitate), `sql` (regenerează `sql/schema.sql`), `test-pki`, `test`. |
| `tsconfig.json` | Compilarea `src` și `test` în `dist`, cu decoratorii activați (NestJS are nevoie de ei). |
| `.env.example` | Șablonul variabilelor de mediu ale serverului, cu explicații (Partea 10.4). |
| `README.md` | Comenzile și structura serverului. |
| `Dockerfile` | Imaginea serverului, în două etape: în prima se instalează și se compilează tot, în a doua se copiază doar codul compilat și bibliotecile de producție. Rulează ca utilizatorul `node`, nu ca administrator. |
| `docker-entrypoint.sh` | La pornirea containerului, dacă e cerut (`GENERATE_TEST_PKI=true`), generează PKI-ul de test pentru cipuri NFC simulate, apoi pornește serverul. |
| `src/main.ts` | Punctul de pornire: citește configurarea, construiește aplicația, ascultă pe portul 3000. |
| `src/config.ts` | Citește variabilele de mediu și le verifică (`DATABASE_URL`, `CNP_HMAC_KEY`, `ADMIN_TOKEN` obligatorii, cu lungimi minime). Plus rolul procesului (`EVOTING_ROLE`: `all`, `registrar`, `ballot-box`), cheile autorității de înregistrare (`registrarKeys`: urna nu are voie la cheia secretă, autoritatea nu poate lipsi de ea, cheia publică trebuie să corespundă), `BALLOT_WORKERS`, limitele, închiderea automată, încrederea în proxy, sesiunile comisiei (`ADMIN_SESSION_MINUTES`), confirmarea dublă (`DUAL_CONTROL`, refuzată `off` în producție), CRL-urile (`CRL_DIR`, `CRL_REQUIRED`) și versiunea minimă a aplicației (`MIN_APP_VERSION`). |
| `src/app.ts` | Construiește aplicația: aplică migrările, pornește NestJS, adaugă `helmet`, `trust proxy`, limitele de mărime ale cererilor, CORS, avertismentele; când urna și autoritatea rulează separat, fiecare răspunde doar la rutele ei (404 pentru celelalte). |
| `src/app.module.ts` | Lista tuturor controllerelor și serviciilor, plus limitarea de rată generală (600 de cereri pe minut per IP). Comentariul de sus spune ce face fiecare folder. |

**Baza de date**

| Fișier | Ce face |
| --- | --- |
| `migrations/001_init.sql` | Primele nouă tabele (Partea 6) și trigger-ul care face tabela `ballots` imposibil de modificat sau șters. |
| `migrations/002_rls.sql` | Pornește **Row Level Security** pe toate tabelele, fără nicio regulă: pe Supabase, asta blochează accesul prin API-ul REST public; serverul se conectează ca proprietar și nu e afectat. |
| `migrations/003_settings_members_challenges.sql` | Coloana `kind` la candidați (votul alb), tabelele `commission_members` și `auth_challenges`. |
| `migrations/004_require_nfc.sql` | Coloana `require_nfc` la scrutine: setarea „doar NFC” (implicit `false`, deci scrutinele vechi rămân cum erau). |
| `migrations/005_append_only.sql` | Ce s-a publicat nu se mai schimbă: `TRUNCATE` oprit pe board, iar decriptările parțiale și rezultatul devin append-only (trigger-e care refuză `UPDATE`, `DELETE`, `TRUNCATE`); funcțiile trigger-elor cu `search_path` fix (cerința Security Advisor-ului din Supabase). |
| `migrations/006_quorum_cancel.sql` | Cvorumul (`quorum_numerator`, `quorum_denominator`), starea `cancelled` cu data și motivul, trigger-ul care nu lasă un scrutin `tallied` sau `cancelled` să-și mai schimbe starea. |
| `migrations/007_contests.sql` | Tabela `contests` (scrutinele de pe buletin) și `candidates.contest`; scrutinele existente primesc câte un scrutin. |
| `migrations/008_revote.sql` | `elections.allow_revote`, `ballots.round`, unicitatea pe (scrutin, credential, rundă) și trigger-ul care permite runda 2 doar cu revot și doar în ordine. |
| `migrations/009_threshold.sql` | `elections.threshold` și coloanele t-din-n ale trustees (angajamente, părți, confirmare, cheia de verificare). |
| `migrations/010_registrar.sql` | `elections.registrar_pubkey` și `registrations.registrar_signature`. |
| `migrations/011_rate_limits.sql` | Tabela `rate_limits`: contoarele limitării stricte de rată, comune tuturor instanțelor serverului. |
| `migrations/012_protocol_v2_key_commitments.sql` | `elections.protocol_version` (1 pentru scrutinele existente, 2 pentru cele noi) și angajamentul cheii trustees (`key_commitment`). |
| `migrations/013_audit_chain.sql` | Jurnalul de audit append-only, cu lanț de hash-uri calculat de un trigger (intrările existente intră în lanț la migrare). |
| `migrations/014_board_timestamps.sql` | Tabela `board_timestamps`: marca de timp RFC 3161 a registrului de la închidere, definitivă odată primită. |
| `migrations/015_audited_ballots.sql` | Tabela `audited_ballots`: buletinele auditate, după codul scurt. |
| `migrations/016_identity_purge.sql` | Ștergerea datelor de identitate (GDPR): `cnp_hmac` poate fi gol, `purged_at`, trigger-ele care opresc amprentele puse înapoi și anularea ștergerii. |
| `migrations/017_commission_sessions_dual_control.sql` | Sesiunile comisiei (`commission_sessions`, doar SHA-256 al token-ului) și cererile confirmării duble (`pending_actions`; cine aprobă nu poate fi cel care a cerut, o singură cerere în așteptare pe acțiune). |
| `migrations/018_active_authentication_challenges.sql` | `elections.active_auth` (politica Active Authentication) și `nfc_challenges` (provocările de 8 octeți, de unică folosință). |
| `sql/schema.sql` | **Toată schema într-un singur script**, de lipit în SQL Editor-ul din Supabase: `schema_migrations`, apoi migrările în ordine, notate ca aplicate, totul într-o tranzacție. Generat, nu scris de mână (9.25). |
| `src/db/database.service.ts` | Grupul de conexiuni (`pg.Pool`, implicit maximum 20, `DATABASE_POOL_MAX`), `query` și `transaction` (BEGIN, COMMIT sau ROLLBACK la eroare), `isUniqueViolation` (recunoaște eroarea PostgreSQL 23505). Ascultă erorile conexiunilor (cele libere din bazin și cea a tranzacției în curs), ca o conexiune căzută să nu oprească procesul (9.26). |
| `src/db/pg-options.ts` | Opțiunile conexiunii: SSL pornit automat pentru orice server care nu e local, `DATABASE_SSL=on/off`; **certificatul verificat**: la Supabase singur, cu CA-ul din `certs/`, la alți furnizori cu `DATABASE_CA` (PEM sau calea fișierului), `off` doar explicit; `DATABASE_PASSWORD`, mesaje clare pentru adrese copiate greșit, `poolSize`, numele `evoting-backend` în lista conexiunilor. |
| `src/db/migrate.ts` | Aplică fișierele din `migrations/` în ordine, o singură dată fiecare, fiecare în tranzacția ei, cu un lacăt PostgreSQL de tranzacție (`pg_advisory_xact_lock`) ca două instanțe să nu le aplice simultan (merge și prin pooler-ul Supabase). Ține evidența în tabela `schema_migrations`. `readMigrations` citește fișierele (cu sfârșituri de rând LF și pe Windows). |
| `src/db/migrate-cli.ts` | Comanda `npm run migrate`: doar migrările, fără server. |
| `src/db/schema-sql.ts`, `schema-sql-cli.ts` | Construiesc `sql/schema.sql` din migrări (comanda `npm run sql`). |
| `src/db/purge-cli.ts` | `npm run purge -- --election ID --confirm ID`: ștergerea datelor de identitate din linia de comandă, cu aceleași reguli ca panoul. |
| `src/db/backup.ts`, `backup-cli.ts` | **Copia de siguranță** (`npm run backup`): `pg_dump` dintr-un container `postgres:<versiunea serverului>-alpine` (fără PostgreSQL instalat), doar schema `public`, parola doar prin mediu, certificatul verificat; fișierul în `backups/` (în `.gitignore`: conține HMAC-urile). |
| `certs/supabase-root-2021-ca.crt` | CA-ul public al Supabase (din panoul Database → SSL), cu care conexiunea verifică identitatea bazei. |
| `csca/` | Certificatele CSCA ale României (7, încă valabile), luate din lista publică a Germaniei (BSI) după verificarea semnăturii ei; încărcate singure la pornire. `csca/README.md` spune sursa, amprentele și cum se reîmprospătează. |
| `crl/` | Listele de revocare (CRL) descărcate cu `npm run crl` (cache-ul; fișierele `.crl` nu intră în Git). `crl/README.md` spune de unde vin și cum se folosesc. |
| `src/registrar-key-cli.ts` | `npm run registrar-key`: o pereche nouă de chei pentru autoritatea de înregistrare, sau cheia publică a celei din `REGISTRAR_SECRET_KEY`. |

**Securitate comună**

| Fișier | Ce face |
| --- | --- |
| `src/common/security.ts` | Token-uri aleatoare, SHA-256, `safeEqual` (comparație în **timp constant**: durata nu depinde de câte caractere se potrivesc, deci un atacator nu poate ghici token-ul literă cu literă după timpul de răspuns), extragerea token-ului din `Authorization: Bearer`, sesiunile alegătorilor semnate cu HMAC (`signSession`, `verifySession`). |
| `src/common/throttle.ts` | Limitarea de rată în două trepte: generală (600 de cereri pe minut per IP, în memorie) și **strictă** pentru rutele marcate `@Sensitive()` (implicit 30 pe minut, `SENSITIVE_RATE_LIMIT`), cu contoarele în PostgreSQL (`RateLimitStorage`, tabela `rate_limits`): comune mai multor instanțe și păstrate la repornire. |
| `src/common/validate.ts` | Verificarea datelor primite: text obligatoriu și cu lungime maximă, dată validă, obiect, listă cu număr minim și maxim de elemente. Orice abatere → `400 Bad Request` cu un mesaj clar. |

**Modulele**

| Fișier | Ce face |
| --- | --- |
| `src/admin/admin.guard.ts` | Autentificarea comisiei. La intrare (`identify`), `ADMIN_TOKEN` (administratorul „rădăcină”) sau token-ul unui membru (căutat după SHA-256, doar dacă nu e revocat); pe rute, `AdminGuard` acceptă doar un **token de sesiune** (`cs_…`), valabil cât e folosit (`ADMIN_SESSION_MINUTES`, implicit 30) și cel mult 12 ore, și pune identitatea pe cerere. `CommissionGuard` cere în plus rolul `comisie`. Decoratorul `@Admin()` dă identitatea controllerului; `adminActor` o transformă în actorul din jurnal (`comisie:Maria Pop`). |
| `src/admin/admin.controller.ts` | Rutele `/admin/login` (token-ul membrului pe o sesiune), `/admin/logout`, `/admin/check` (cine sunt, dacă serverul cere confirmarea dublă), `/admin/members` (listă, creare) și `/admin/members/:id` (revocare). |
| `src/admin/members.service.ts` | Membrii comisiei: creare (token aleator, păstrat doar ca SHA-256, întors o singură dată), listare, revocare (rândul rămâne, ca jurnalul să rămână lizibil; sesiunile lui se închid). Sesiunile: deschiderea (`admin.login` în jurnal), închiderea, expirarea. |
| `src/actions/actions.service.ts` | **Confirmarea dublă**: cererea (validată imediat, ca o cerere imposibilă să fie refuzată de la început), aprobarea de alt membru (care o execută), respingerea sau retragerea, expirarea după 30 de minute; două aprobări simultane execută o singură dată. |
| `src/audit/audit.service.ts` | Jurnalul de audit: scrie și citește acțiunile comisiei, ale trustees, ale alegătorilor (fără date personale) și ale serverului; lanțul de hash-uri îl calculează baza de date. |
| `src/timestamps/timestamps.service.ts` | **Marca de timp la închidere**: amprenta scrisă în tranzacția închiderii, cererea către autoritate după COMMIT, reîncercarea mărcilor neprimite (din `AutoCloseService`), marca pentru pachetul de audit. |
| `src/audited/audited.service.ts` | Buletinele auditate: publicarea cu cod scurt (doar cu votul deschis) și citirea după cod. |
| `src/elections/purge.ts` | Ștergerea datelor de identitate după perioada de contestații (`purgeIdentity`, `purgeAvailableAt`), comună rutei și comenzii `npm run purge`. |
| `src/elections/elections.controller.ts` | **Toate rutele `/elections`**: citirile publice (și pachetul de audit în flux, NDJSON), acțiunile comisiei (și anularea), trustees (cheia, părțile și confirmarea t-din-n) și alegătorul. Leagă fiecare rută de serviciul potrivit și pune protecțiile. Ruta `board/page` e declarată înaintea lui `board/:hash`. |
| `src/elections/elections.repository.ts` | **Citirile**: scrutinele cu scrutinele de pe buletin, candidații, trustees (cu datele t-din-n) și statisticile, board-ul (întreg sau pe pagini), căutarea după cod, înregistrările publice (cu semnătura autorității), agregatul, rezultatul, pachetul de audit (dintr-un instantaneu `REPEATABLE READ`, și în flux: `streamAuditBundle`, câte 1.000 de buletine). Plus `lock`, `castState` (la vot, într-o interogare: înregistrat, semnătura autorității, câte voturi are, ultima intrare), `findByCredential` (ultimul vot al unui credential) și `params` (cheia, împărțirea pe scrutine, starea, intervalul). |
| `src/elections/elections.service.ts` | **Acțiunile comisiei**: creare (cu scrutinele de pe buletin, cvorumul, revotul, pragul și cheia autorității), modificare și ștergere (doar în configurare), importul și scoaterea eligibililor, deschiderea (cu toate cheile, la t-din-n și cu toate părțile confirmate), închiderea (agregatul; cu revotul, din ultimul vot al fiecăruia), **anularea** (cu motiv) și `closeExpired`. |
| `src/elections/election.rows.ts` | Rândurile din PostgreSQL transformate în obiectele contractului; interogarea comună cu statisticile (și `voters`, alegătorii distincți); `slug`. |
| `src/elections/auto-close.service.ts` | **Închiderea automată**: la fiecare minut (`AUTO_CLOSE_INTERVAL_MS`), cheamă `closeExpired`, apoi reîncearcă mărcile de timp neprimite. În jurnal, actorul e `server`, cu `automatic: true`. |
| `src/trustees/trustees.service.ts` | Trustees: autentificarea cu token-ul și cheia Yᵢ cu dovada Schnorr (când au trimis toți, se publică Y). La t-din-n: părțile (`submitDealing`, verificate public) și confirmarea sau contestația (`confirmShares`); o contestație întemeiată anulează partea greșită și confirmările, iar după ultima confirmare se publică cheile Y′ⱼ. |
| `src/registration/registration.service.ts` | **Înregistrarea**: prin OCR (nivel „optic”) sau NFC (Passive Authentication, nivel „criptografic”); „doar NFC” refuză OCR-ul. **Provocarea pentru Active Authentication** (`nfcChallenge`) și verificarea semnăturii cipului peste ea, după politica scrutinului. Verifică eligibilitatea, permite re-înregistrarea înainte de vot (nu cu un nivel mai mic), blochează scrutinul doar partajat și **semnează credentialul cu cheia autorității de înregistrare** (dacă scrutinul are una). |
| `src/auth/auth.controller.ts`, `auth.service.ts` | Rutele `/auth/challenge` și `/auth/verify`: provocarea (păstrată în tabela `auth_challenges`, valabilă 2 minute, consumată la prima încercare) și sesiunea de 10 minute. |
| `src/ballots/ballots.service.ts` | **Primirea votului** (`cast`): sesiunea, scrutinul deschis, intervalul, semnătura și dovezile (în afara tranzacției, pe un fir liber dacă `BALLOT_WORKERS` > 0), apoi, cu scrutinul blocat: credentialul înregistrat și semnat de autoritate, câte voturi are (al doilea doar cu revot, cel mult 10), ultima intrare, ora primirii și adăugarea pe board, cu numărul rundei. |
| `src/tally/tally.service.ts` | Numărarea: primește decriptarea parțială a fiecărui trustee și o verifică (față de Yᵢ, sau la t-din-n față de Y′ⱼ); după ultima necesară (toți, sau primii t), combină (cu Lagrange la t-din-n), află totalurile și publică rezultatul. |
| `src/nfc/passive-auth.ts` | **Passive Authentication**: SOD → CMS → LDSSecurityObject, hash-ul DG1, atributele semnate, semnătura Document Signer-ului (ECDSA, RSA, RSA-PSS, prin OpenSSL), lanțul până la un CSCA de încredere, perioadele de valabilitate și **revocarea** (CRL-ul emitentului): codurile `PA_DSC_REVOKED`, `PA_CSCA_REVOKED`, `PA_CRL_MISSING`. |
| `src/nfc/passive-auth.service.ts` | Încarcă la pornire certificatele CSCA ale României din `csca/` și pe cele din `CSCA_DIR`, apoi CRL-urile din `crl/` și din `CRL_DIR` (doar pe cele semnate de un CSCA de încredere; le recitește la fiecare oră) și oferă verificarea celorlalte module. |
| `src/nfc/crl.ts`, `crl-cli.ts` | **Listele de revocare**: citirea (DER, PEM), semnătura verificată față de CSCA, starea unui certificat, punctele de distribuție din certificatele CSCA și descărcarea cu cache (`npm run crl`). |
| `src/nfc/master-list.ts`, `master-list-cli.ts` | **CSCA Master List** (ICAO 9303-12): citirea listei, verificarea semnăturii ei până la o rădăcină dată (conținut, `messageDigest`, `contentType`, semnătura, semnatarul emis de rădăcină), certificatele unei țări; `npm run csca` le scrie, valabile, în `csca/`. |
| `src/nfc/test-pki.ts`, `test-pki-cli.ts` | Un PKI „de laborator” (un CSCA, un Document Signer) și **cipuri simulate** (DG1 + SOD semnat; `createTestChipWithKeys`: și DG14, DG15 și semnătura Active Authentication), alte Document Signer-e (`issueTestDsc`) și CRL-uri (`issueTestCrl`), pentru teste, simulator și demo. Comanda `npm run test-pki` scrie și CRL-ul PKI-ului de test. |
| `src/nfc/chip-auth.ts` | Protecția anti-clonare: citirea DG14 și DG15 și verificarea **Active Authentication** (semnătura cipului peste provocare: ECDSA „plain” sau RSA cu ISO/IEC 9796-2). |
| `src/system/system.controller.ts` | `/health` (pentru Docker, monitorizare și aplicație): verifică și baza de date (`SELECT 1`; 503 dacă nu răspunde în 5 s) și întoarce versiunile: protocolul, versiunea minimă a aplicației, versiunea serverului (din `package.json`). |

**Testele serverului** (97: 66 pe PostgreSQL real, 31 fără bază)

| Fișier | Ce face |
| --- | --- |
| `test/helpers.ts` | Baza de test (o **golește** la fiecare suită!), pornirea serverului pe un port liber, clienți cu și fără token, datele unui scrutin de test. |
| `test/election-flow.e2e.test.ts` | 18 teste: tot fluxul, de la creare la verificarea publică, cu toate încercările de fraudă (și chitanța recuperată după credential, rezultatul care nu se mai poate modifica din SQL, un DSC revocat refuzat cu `PA_DSC_REVOKED`, exportul rezultatului și `/health` cu versiunile). |
| `test/commission-security.e2e.test.ts` | 3 teste: sesiunile comisiei (token-ul membrului doar la intrare, expirarea, ieșirea, revocarea); confirmarea dublă (cerută de un membru, aprobată de altul, ambii în jurnal); cererile validate, respinse, retrase, expirate și două aprobări simultane. |
| `test/active-auth.e2e.test.ts` | 5 teste: politica Active Authentication; cipul cu DG15 semnează provocarea serverului (de unică folosință); provocarea altui scrutin, expirată, alta decât cea semnată, o semnătură greșită; documentul fără DG15 la cele două politici; scrutinele cu OCR. |
| `test/crl.test.ts` | 6 teste, fără bază: CRL-ul PKI-ului de test (DSC valid trece, cel revocat pică), CRL semnat de altcineva, CRL vechi, CSCA revocat, `CRL_REQUIRED`, încărcarea din director, descărcarea cu cache de pe un server HTTP local. |
| `test/interval.e2e.test.ts` | 5 teste: vot înainte de deschidere, scrutin cu închiderea în trecut, voturi simultane cu ore crescătoare, ceasuri diferite, închiderea automată. |
| `test/commission.e2e.test.ts` | 8 teste: membrii și rolurile, modificarea și ștergerea, votul alb, scoaterea din lista de eligibili, scrutinul „doar NFC”, cipul original (semnătura lui verificată, copia refuzată), cvorumul și anularea (și trigger-ul stării finale). |
| `test/rate-limit.e2e.test.ts` | 6 teste: ghicirea token-ului oprită cu 429, `RATE_LIMIT=off` oprește și limita strictă, rutele publice neafectate, `/health` (și baza), blocarea păstrată după repornire și văzută de altă instanță, două instanțe care împart aceeași limită. |
| `test/config.test.ts` | 3 teste, fără bază: în producție, `SESSION_SECRET` și `CORS_ORIGINS` sunt obligatorii. |
| `test/chip-auth.test.ts` | 4 teste, fără bază: Active Authentication cu ECDSA și cu RSA (ISO 9796-2), o cheie de necitit, DG14. |
| `test/database.e2e.test.ts` | 6 teste, „ca în producție”: `schema.sql` creează exact schema migrărilor; trei migrări pornite deodată; conexiuni libere tăiate de server; o tranzacție tăiată în plină desfășurare; înregistrări simultane (aceeași persoană de pe două telefoane); o parolă cu caractere speciale dată prin `DATABASE_PASSWORD`. |
| `test/cli.e2e.test.ts` | 2 teste lungi: CLI-urile reale, ca procese separate (keygen cu cheie criptată și necriptată, decrypt, verificare online și offline, pe un fir și pe două, un fișier Benaloh incomplet → codul 2); t-din-n cu CLI-ul (keygen, share, confirm, decriptare de 2 din 3, verificare). |
| `test/advanced.e2e.test.ts` | 6 teste: două scrutine pe buletin (și modificarea lor), revotul (refuzat fără setare și de trigger, permis cu ea), t-din-n cu o contestație întemeiată și decriptarea de 2 din 3, autoritatea de înregistrare (un credential inserat direct în bază nu votează și e prins de verificator), urna și autoritatea rulate separat, validarea pe fire și pachetul de audit în flux. |
| `test/pg-options.test.ts` | 7 teste, fără bază de date: când se cere SSL, când și cu ce CA se verifică certificatul (Supabase implicit, `DATABASE_CA` ca PEM sau cale, `off`), `DATABASE_PASSWORD`, adresele copiate greșit, `DATABASE_POOL_MAX`. |
| `test/schema-sql.test.ts` | 2 teste, fără bază: `sql/schema.sql` e la zi cu migrările și le conține pe toate, în ordine, într-o tranzacție. |
| `test/health.test.ts` | 3 teste, fără bază: `/health` cu baza indisponibilă (503, fără adresa bazei în răspuns) și disponibilă, cu versiunile; `MIN_APP_VERSION`. |
| `test/backup.test.ts` | 2 teste, fără bază: comanda `pg_dump` (imaginea după versiunea serverului, certificatul verificat, parola doar în mediu) pentru Supabase și pentru baza locală. |
| `test/master-list.test.ts` | 2 teste, fără bază: o listă construită cu PKI-ul de test (rădăcina greșită și lista modificată respinse); certificatele din `csca/` sunt CSCA-uri românești valabile. |

## 4.6 `apps/web`: site-ul

Panoul comisiei și pagina publică a fiecărui scrutin. React + Vite + React Router.

**Configurare**

| Fișier | Ce face |
| --- | --- |
| `package.json` | `@evoting/web`, dependențele, scripturile `dev`, `build`, `lint`, `typecheck`. |
| `index.html` | Pagina în care React își „montează” aplicația (`<div id="root">`). Nu conține niciun script scris direct în ea (politica CSP le-ar bloca): tema se pune din `public/tema.js`. |
| `public/tema.js` | Tema aleasă (luminoasă sau întunecată), pusă înainte de prima afișare, ca pagina să nu clipească. |
| `vite.config.ts` | Configurarea Vite: pluginul React și `worker.format: 'es'` (Web Workers-ii verificatorului, ca module ES). |
| `vitest.config.ts` | Configurarea testelor: aceeași configurare Vite, plus mediul `jsdom`, fișierele `test/**/*.test.tsx`, pregătirea din `test/setup.ts` și `VITE_API_URL` gol (testele merg mereu pe serverul integrat). |
| `tsconfig.test.json` | Verificarea tipurilor pentru teste (`src` plus `test`), inclusă în `npm run typecheck` și în build. |
| `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json` | TypeScript pentru codul site-ului (cu tipurile browserului) și pentru fișierul de configurare Vite. |
| `.oxlintrc.json` | Reguli de lint specifice site-ului (componentele React). |
| `.env.example` | `VITE_API_URL`: adresa serverului. Necompletat = serverul integrat. |
| `.gitignore` | Fișierele generate de Vite. |
| `Dockerfile`, `nginx.conf` | Imaginea site-ului: build cu Vite, apoi nginx livrează fișierele; orice rută necunoscută primește `index.html` (React Router o tratează). `nginx.conf` e un șablon (`CSP_CONNECT_SRC` din mediu) și trimite antetele de securitate: Content-Security-Policy strictă (doar resurse de pe același server, nicio încadrare a site-ului), X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, Cross-Origin-Opener-Policy, HSTS. |
| `public/favicon.svg` | Iconița din tab-ul browserului. |
| `README.md` | Comenzile și structura. |

**Codul**

| Fișier | Ce face |
| --- | --- |
| `src/main.tsx` | Pornirea: importă stilurile și montează `App` în `index.html`. |
| `src/App.tsx` | Lista rutelor: `/` (scrutinele), `/scrutin/:id` (pagina publică), `/scrutin/:id/proces-verbal` (procesul-verbal), `/comisie`, `/comisie/nou`, `/comisie/membri`, `/comisie/:id`, `/comisie/:id/editare`, `/despre`. Rutele comisiei sunt copiii unei singure rute `comisie` învelite în `AdminGate`, deci token-ul se verifică o dată pentru tot panoul. |
| `src/api/index.ts` | `server`: cel instalat (`VITE_API_URL`) sau cel integrat, care rulează în browser, cu datele păstrate în `localStorage` (fără latență și fără stocare când rulează testele); `demoTools`; `resetDemo` (scrutine de demonstrație noi). |
| `src/api/config.ts` | Citește `VITE_API_URL`. |
| `src/api/admin.ts` | Token-ul comisiei în `sessionStorage` (dispare la închiderea tab-ului), identitatea autentificată într-un context React (`useAdmin`), `canEdit` (doar rolul `comisie` vede butoanele care schimbă ceva). |
| `src/lib/format.ts` | Re-exportă formatările comune din `@evoting/api`. |
| `src/lib/theme.ts` | Tema site-ului (automată, luminoasă, întunecată), păstrată în `localStorage` și pusă pe `<html data-theme>`; pe „automat” urmează sistemul și când acesta se schimbă. |
| `src/lib/useTabParam.ts` | Tab-ul ales, ținut în adresă (`?tab=rezultat`), ca linkurile și „Înapoi” să ducă la el. |
| `src/lib/usePageTitle.ts` | Titlul din bara browserului: „Rezultat – Vot verificabil”. |
| `src/lib/clipboard.ts` | Copierea unui text: clipboard-ul browserului sau, pe o adresă fără HTTPS, varianta veche, cu o zonă de text ascunsă. |
| `src/lib/useAsync.ts` | Hook-ul de încărcare a datelor, construit din cel comun (`createUseAsync` din `@evoting/api`) cu React-ul site-ului. |
| `src/lib/trusteeTokens.ts` | Token-urile trustees păstrate în `sessionStorage` (doar în acest tab) până când comisia confirmă că le-a transmis; comanda `keygen` a fiecărui trustee și fișierul `.txt` cu toate comenzile. |
| `src/lib/verify-workers.ts` | Verificarea în paralel în browser: `createBrowserWork` pornește câte un **Web Worker** pe nucleu (cel mult 16), legat de bazinul din `@evoting/crypto`. |
| `src/lib/verify.worker.ts` | Codul unui Web Worker: primește o bucată din board și o verifică (aceeași funcție ca firele din Node). |
| `src/components/layout/Layout.tsx` | „Sari la conținut”, bara de sus (sigla, meniul, pe serverul integrat eticheta „Mod demonstrativ”, butonul temei) și locul paginii. Pe telefon, bara are două rânduri. |
| `src/components/layout/ErrorBoundary.tsx` | „A apărut o eroare neașteptată”, cu mesajul și „Reîncarcă”, la rădăcină și pe fiecare pagină. |
| `src/pages/Privacy.tsx` | „Confidențialitate” (`/confidentialitate`, din subsol), același text ca în aplicație. |
| `src/components/layout/AdminGate.tsx` | Login-ul comisiei: cere token-ul, îl schimbă pe o sesiune (`/admin/login`; în browser rămâne doar sesiunea), o verifică (o dată) la `/admin/check` și pune identitatea (nume, rol, confirmarea dublă) în context; token-ul se uită doar la 401, iar la o eroare de rețea apar „Încearcă din nou” și „Intră cu alt token”. Același formular și pe serverul integrat, unde token-ul administratorului (`demonstratie`) e deja completat, iar serverul integrat verifică token-ul ca cel real (membrii adăugați din panou intră cu token-ul lor). |
| `src/components/ui/` | Componente mici: `StatusBadge` (eticheta stării), `Hash` (hash scurtat, copiat la click), `Stat` (o cifră cu etichetă), `Countdown` („se închide peste 2 zile”, reîmprospătat la fiecare minut), `ContestList` (opțiunile grupate pe scrutine), `Feedback` (`Loading`, `ErrorBox`, `Message`), `Icon` (bifa, săgețile, lacătul, copierea, desenate), `BackLink` (legătura „înapoi”), `Turnout` (participarea ca bară, cu semnul cvorumului), `Stamp` (ștampila „VERIFICAT”), `Tabs` (tab-urile WAI-ARIA, cu săgețile), `Fingerprint` (amprenta de culoare a unui hash), `CopyButton` („Copiază”, apoi „Copiat”, anunțat și cititoarelor de ecran), `index.ts` (exporturile). `Hash` și `CopyButton` copiază și pe o adresă fără HTTPS (`src/lib/clipboard.ts`). |
| `src/pages/Home.tsx` | Pagina de start: ideea într-o frază, ultimele buletine de pe registru (lanțul de hash-uri) și scrutinele pe etape (cel deschis mare, cu participarea; „Urmează”; „Încheiate”, cu cel mai votat). |
| `src/pages/About.tsx` | „Cum funcționează”: explicația publică, pentru alegători și observatori; la final, „Modul demonstrativ” cu butonul „Reîncepe demonstrația” și „Licențe” (MIT, fonturile, pachetele, textele integrale). |
| `src/lib/licente.generated.ts` | Licențele componentelor site-ului, generate de `scripts/third-party-licenses.mjs`. |
| `src/pages/commission/CommissionList.tsx` | Panoul comisiei: cine e autentificat și cu ce rol, tabelul scrutinelor, butoanele „Membri”, „Scrutin nou”, „Ieșire”. |
| `src/pages/commission/CommissionNew.tsx` | Crearea unui scrutin (folosește `ElectionForm`); după creare, deschide pagina scrutinului cu token-urile trustees. |
| `src/pages/commission/CommissionEdit.tsx` | Modificarea unui scrutin în configurare (același formular, fără trustees și prag): titlul, intervalul, scrutinele și candidații, votul alb, „doar NFC”, revotul, cvorumul. |
| `src/pages/commission/ElectionForm.tsx` | Formularul comun: titlu, interval, candidați (adăugare, ștergere, mutare), **mai multe scrutine pe același buletin** („+ Încă un scrutin”, cu titlul fiecăruia), vot alb, „doar NFC” (cu politica Active Authentication: „Dacă e disponibilă” sau „Obligatorie”), **revotul**, **cvorumul**, trustees și **pragul** („toți” sau „oricare t din n”) doar la creare. |
| `src/pages/commission/CommissionElection.tsx` | Pagina unui scrutin pentru comisie: starea, ceasul, acțiunile (modifică, șterge, deschide, închide, **anulează** cu motiv, toate cu confirmare; cu confirmarea dublă, „Da, cere închiderea” și „Da, cere anularea”), etapele, statisticile (au votat, cvorumul din setare), trustees (cu rundele cheii t-din-n), opțiunile grupate pe scrutine, importul, hash-ul de publicat, jurnalul. |
| `src/pages/commission/CommissionMembers.tsx` | Membrii comisiei: creare (token-ul afișat o singură dată), listă, revocare. |
| `src/pages/commission/parts/` | Bucățile paginii de mai sus: `Steps` (configurare → vot → numărare → rezultat), `PendingActions` („Confirmarea dublă”: cererile în așteptare, cu „Aprobă” pentru alt membru și „Retrage cererea” pentru cel care a cerut), `ResultExport` („Export rezultate (CSV)” și „(JSON)”), `TrusteeTokens` (comenzile trustees, păstrate în tab până la „Am transmis token-urile”, descărcabile ca `.txt`), `KeyCeremony` („Mod rapid”: cheile tuturor trustees generate în browser, cu fișierul de chei criptat), `AutoDecrypt` (decriptarea automată din fișierul de chei, cu verificarea registrului înainte), `IdentityPurge` (ștergerea datelor personale după perioada de contestații, cu confirmare dublă), `EligibleImport` (CSV lipit sau din fișier, și cu votul deschis; modul „Adaugă” sau „Scoate”, scoaterea cu confirmare), `ElectronicVoters` (după închidere: lista de la secție, rândurile celor care au votat electronic, descărcarea lor ca CSV; 2.22), `BoardHead` (`poziție:hash` de publicat independent), `AuditLog` (jurnalul, cu acțiunile traduse, scoaterile din listă rezumate ca numere și înregistrările alegătorilor doar numărate), `DemoToolsPanel` (caseta de demonstrație: trustees își generează cheile, votează 10 alegători de test, trustees decriptează). |
| `src/pages/election/ElectionPublic.tsx` | Pagina publică a unui scrutin: starea, ceasul, participarea (bara cu cvorumul), legătura spre procesul-verbal și cele cinci tab-uri, cu tab-ul ales în adresă (la un scrutin numărat, implicit rezultatul). |
| `src/pages/election/ProcesVerbal.tsx` | **Procesul-verbal**: date generale (interval, anularea, înregistrarea, opțiunile pe scrutine, politica de vot, trustees și pragul, autoritatea de înregistrare, cheia publică), participarea (eligibili, înregistrați OCR/NFC, buletine, alegători, cvorumul), rezultatul pe scrutine, ultimul hash, verificarea publică rulată la cerere, semnăturile comisiei. |
| `src/pages/election/tabs/BoardTab.tsx` | „Registrul public” (board-ul), câte 50 de intrări pe pagină (cele mai noi primele), și căutarea după codul de urmărire, verificată în browser față de codul căutat (nu față de ce scrie ulterior în câmp). La trecerea peste un rând, „hash-ul anterior” se aprinde împreună cu codul spre care arată. |
| `src/pages/election/tabs/ResultTab.tsx` | Rezultatul, pe o foaie ca de proces-verbal, cu bare proporționale, pe scrutine; votul alb separat, la final. Până la numărare, „Urna e sigilată”; la scrutinul anulat, explicația. |
| `src/pages/election/tabs/VerificationTab.tsx` | **Verificatorul public în browser**: descarcă pachetul de audit și rulează `verifyElection`, cu bară de progres și opțional hash-ul publicat independent; bifa „în paralel, pe N fire” (Web Workers, implicit pornită); timpul și numărul de fire în rezultat; descărcarea pachetului ca JSON. Când totul trece, apare ștampila „VERIFICAT”. |
| `src/pages/election/tabs/BenalohTab.tsx` | Verificarea unui buletin auditat (provocarea Benaloh): după codul scurt afișat de aplicație (buletinul luat de pe server) sau cu datele copiate din aplicație. Trei rezultate distincte: verde (corect), roșu (aplicația a criptat altceva), galben (text incomplet, alt scrutin, JSON greșit: nu se poate verifica, dar nu e o acuzație). |
| `src/pages/election/tabs/ParametersTab.tsx` | Parametrii publici: cheia scrutinului și pragul, opțiunile pe scrutine, politica de vot, cheile trustees și (t-din-n) cheile de verificare Y′ⱼ, cheia autorității de înregistrare, felul înregistrării. |
| `src/styles/` | CSS-ul, pe teme, importat în ordine de `index.css`: `tokens` (fontul, culorile pentru zi și noapte, mărimile), `base` (și focusul vizibil, „mai puține animații”), `layout`, `cards`, `home` (pagina de start), `forms`, `feedback`, `tables`, `results`, `verification` (și ștampila), `utilities`, `responsive` (tabletă și telefon), `print` (procesul-verbal și tipărirea: fără bara de sus și fără butoane, alb-negru). |
| `src/assets/fonts/` | Atkinson Hyperlegible Next (400, 600, 700, 800) și Mono (400, 700), aceleași fișiere ca în aplicație, cu licența OFL. |

**Testele site-ului** (`test/`, rulate cu `npm test -w @evoting/web`)

| Fișier | Ce face |
| --- | --- |
| `test/setup.ts` | Fiecare test pornește intrat în panoul comisiei; după fiecare test golește pagina și `sessionStorage`; așteptări de până la 20 s (serverul integrat face criptografie reală). |
| `test/render.tsx` | `renderAt(adresă)` pornește tot site-ul, cu rutele reale, ca și cum ar fi deschis în browser; `demoElection(stare)` găsește un scrutin de demonstrație. |
| `test/public.test.tsx` | 9 teste: pagina de start (pe etape, cu ultimele buletine); pagina scrutinului (rezultatul deschis singur, tab-urile cu săgețile și în adresă; urna sigilată și bara participării); căutarea pe board fără alarma falsă după editarea câmpului; un cod inexistent; Benaloh (verde, roșu, galben); verificatorul public (șase pași trecuți și ștampila); hash-ul publicat greșit (fără ștampilă); procesul-verbal (cu anul în date și cu verificarea rulată din pagină). |
| `test/commission.test.tsx` | 13 teste: intrarea în panou (token greșit, al administratorului, al unui observator); „Închide votul” cu confirmare; token-urile trustees păstrate până la „Am transmis”; „Scoate” din lista de eligibili; „doar NFC” salvat și la modificare; modificarea care păstrează scrutinele de pe buletin, revotul și cvorumul; panoul comisiei cu token greșit; formularul cu două scrutine pe buletin, revot și pragul „2 din 3”; „Anulează scrutinul” cu motiv și confirmare (și numele anulării în jurnal); pragul „t din n” care revine la „toți”; membrii (copierea token-ului, revocarea cu confirmare). |

## 4.7 `apps/mobile`: aplicația alegătorului

Expo SDK 57 + React Native + Expo Router, plus două module native Kotlin.

**Configurare**

| Fișier | Ce face |
| --- | --- |
| `package.json`, `package-lock.json` | Dependențele aplicației, instalate separat de restul monorepo-ului (`cd apps/mobile && npm install`); testele cu `npm test` (jest-expo). |
| `index.ts` | Intrarea aplicației (`main`): întâi `src/lib/polyfills.ts` (numerele aleatoare pentru Hermes și ecranul de eroare), apoi Expo Router. Altfel, un layout încărcat înaintea celui principal ar folosi `crypto` înainte să existe (9.58). |
| `app.json` | Configurarea Expo: numele „Vot verificabil”, pachetul Android `ro.udjg.evoting`, permisiunile (cameră, NFC, vibrația), aspectul automat (zi sau noapte, după telefon), iconițele, fontul (`expo-font`), pluginurile (router, camera cu textul permisiunii, SecureStore, notificările, deblocarea cu amprentă/față, excluderile Android, HTTP în rețeaua locală). |
| `metro.config.js` | Metro (unealta care împachetează JavaScript-ul aplicației) urmărește și `packages/`, ca pachetele comune să fie văzute. |
| `tsconfig.json` | TypeScript pentru Expo. |
| `.env.example` | `EXPO_PUBLIC_API_URL`: serverul implicit (pe telefon, IP-ul calculatorului, nu `localhost`). Necompletat = serverul integrat. Se poate schimba și din aplicație (Profil → Server). |
| `plugins/with-packaging-excludes.js` | Plugin Expo: la generarea proiectului Android, adaugă excluderea fișierelor `META-INF` duplicate aduse de BouncyCastle (altfel build-ul Android pică). |
| `plugins/with-cleartext-lan.js` | Plugin Expo: permite HTTP necriptat în build-ul release (Android îl blochează implicit), pentru un server pe calculatorul din aceeași rețea Wi-Fi; aplicația îl acceptă doar pe adrese locale (`checkServerUrl`). |
| `plugins/with-release-signing.js` | Plugin Expo: build-ul release se semnează doar cu cheia proprie, din variabilele `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`; fără ele, se oprește cu o eroare explicită, în loc să folosească `debug.keystore` (aceeași cheie pentru toate proiectele React Native). |
| `app.config.js`, `scripts/version-code.js` | Configurația Expo calculată peste `app.json`: `versionCode` (Android) din versiunea semantică, MAJOR·1.000.000 + MINOR·1.000 + PATCH, deci crește la fiecare versiune. |
| `assets/` | Iconița (urna cu buletinul bifat), iconița adaptivă Android (fundal, desen, varianta monocromă), `logo.png` (în aplicație), `splash-icon.png`, favicon-ul pentru web; `fonts/`: Atkinson Hyperlegible Next (cinci greutăți) și Mono (două), cu licența OFL. |
| `scripts/iconite.py` | Desenează toate imaginile din `assets/` (Python cu Pillow: `python scripts/iconite.py`), de patru ori mai mari, micșorate apoi, ca marginile să fie netede. |
| `README.md` | Comenzile și structura. |

**Modulele native**

| Fișier | Ce face |
| --- | --- |
| `modules/evoting-nfc/expo-module.config.json` | Declară modulul pentru Expo (autolinking). |
| `modules/evoting-nfc/android/build.gradle` | Dependențele Kotlin: JMRTD, SCUBA, BouncyCastle. |
| `modules/evoting-nfc/android/src/main/AndroidManifest.xml` | Permisiunea NFC. |
| `modules/evoting-nfc/.../EvotingSecurityModule.kt` | Protecțiile Android: FLAG_SECURE pornit și oprit din aplicație și **seiful cheilor de vot** (o pereche RSA-2048 în Android Keystore, folosibilă 120 s după deblocare; `vaultSeal` fără deblocare, `vaultUnseal` cu ea; codurile AUTH_REQUIRED, KEY_INVALIDATED, NO_KEY). |
| `modules/evoting-nfc/.../EvotingNfcModule.kt` | Citirea CEI: `isSupported`, `isEnabled`, `readDocument(can, challenge)` (`challenge`: provocarea serverului pentru Active Authentication, la înscrierea într-un scrutin „doar NFC”; null la crearea profilului) (modul cititor NFC → IsoDep → PACE cu CAN-ul → DG1 și SOD, întoarse în base64, apoi Active Authentication dacă cipul are DG15 și Chip Authentication dacă are DG14, cu rezultatul în `chip`), `cancel`. Nu încearcă niciodată PIN-ul. |
| `modules/evoting-ocr/...` | La fel, pentru OCR: `recognizeText(uri)` cu ML Kit, local, întoarce textul brut. |

**Codul**

| Fișier | Ce face |
| --- | --- |
| `src/app/_layout.tsx` | Rama aplicației: polyfill-ul pentru numere aleatoare (importat primul), profilul (`ProfileProvider`), sesiunile, blocarea (`LockGate`), navigarea și titlurile ecranelor. |
| `src/app/index.tsx` | Pornirea: fără profil, spre „Bun venit”; cu profil, direct la scrutine. |
| `src/app/bun-venit.tsx` | Prima pornire: logo-ul, titlul și cei trei pași ai alegătorului, pe o foaie, și butonul „Începe”. |
| `src/app/profil-nou/` | **Profilul din buletin**: `index.tsx` (cum îl citim: cartea electronică prin NFC, recomandată; scanarea cu camera; datele de mână), `nfc.tsx` (CAN-ul, citirea cipului, erorile spuse pe înțeles), `ajutor-nfc.tsx` („Cum citești cipul”: cei șapte pași, setările NFC, variantele fără cip sau votul la secție), `scanare.tsx` (camera și OCR-ul nativ, sau rândurile MRZ scrise), `manual.tsx` (nume, prenume, CNP verificat; data nașterii se ia din CNP), `confirma.tsx` (datele, de confirmat; la actualizarea cu cipul, doar aceeași persoană), `securitate.tsx` (blocarea cu amprentă, față sau PIN). |
| `src/app/(tabs)/` | Cele trei file, cu bara de jos (`_layout.tsx`): `scrutine.tsx` (salutul, scrutinele la care poți vota acum, evidențiate, apoi „Ai votat”, „Urmează”, „Încheiate”), `voturi.tsx` („Voturile mele”: chitanța fiecărui vot, verificabilă la o atingere), `profil.tsx` (buletinul, blocarea, serverul, explicațiile, măsurătorile, ștergerea profilului). |
| `src/app/scrutin/[id]/index.tsx` | Pagina scrutinului: starea, timpul, ce trebuie știut (câte opțiuni, vot alb, revot, „doar cu cartea electronică”), progresul (înscriere → vot → verificare), acțiunea următoare fixată jos („Votează” face singur înscrierea cu buletinul din profil), amintirile, candidații sau rezultatul; pe serverul integrat, „Încheie votul acum și publică rezultatul”. |
| `src/app/scrutin/[id]/cip.tsx` | **„Confirmă cu cipul”**: la scrutinele „doar NFC”, înscrierea cu cipul citit chiar atunci (provocarea serverului semnată de cip); CAN-ul vine din profil sau se cere o dată. |
| `src/app/scrutin/[id]/vot.tsx` | Votul: alegerea pe buletinul desenat ca pe hârtie (atingerea pune ștampila „VOTAT”; câte o alegere în fiecare scrutin de pe buletin), apoi verificarea alegerii, cu criptarea făcută singură, pe telefon, și trimiterea, confirmată cu amprenta, fața sau PIN-ul dacă blocarea e pornită; auditul Benaloh la cerere; chitanța recuperată dacă răspunsul s-a pierdut pe drum; amintirile anulate după vot. |
| `src/app/scrutin/[id]/confirmare.tsx` | „Ai votat!” (ștampila mare „VOTAT”, cu data, din `VoteSuccess`): verificarea automată în registrul public, pas cu pas, și chitanța (bonul cu codul de urmărire, de copiat sau de trimis). |
| `src/app/scrutin/[id]/verifica.tsx` | Votul de pe acest telefon se verifică singur (registrul, hash-urile recalculate local, votul înlocuit la revot); dedesubt, căutarea oricărui cod de urmărire. |
| `src/app/setari/server.tsx` | **Serverul**: cel integrat sau cel al instituției (adresa verificată: HTTPS, sau HTTP doar în rețeaua locală; „Testează conexiunea” cheamă `/health`); salvarea repornește aplicația; pe serverul integrat, „Reîncepe demonstrația”. |
| `src/app/confidentialitate.tsx` | „Confidențialitate”: ce date se folosesc, unde stau, cât timp se păstrează și cum se șterg (același text ca pe site). |
| `src/app/despre.tsx` | „Cum funcționează”: cinci idei pe înțeles, fiecare cu detaliile tehnice la cerere. |
| `src/app/masuratori.tsx` | **Măsurătorile pe telefon**: criptarea, verificarea și auditul unui buletin, de 10/20/50 de ori, pe o cheie de test locală; mediana, p95, maximul; rezultatul copiat ca JSON. |
| `src/app/licente.tsx`, `src/lib/licente.generated.ts` | „Licențe” (din Profil): licența aplicației, bibliotecile pentru cip (JMRTD și SCUBA, LGPL-2.1, cu textul integral), Bouncy Castle, ML Kit, fonturile (OFL-1.1) și pachetele din bundle; datele sunt generate de `scripts/third-party-licenses.mjs`. |
| `src/components/ui/` | `Screen` (derulabil, cu butoanele principale fixate jos), `Card`, `Button` și `LinkButton`, `Tag` și `StatusTag` (starea ca punct colorat), `Notice`, `Field`, `Typography` (scara tipografică: `Display`, `H1`, `H2`, `P`), `Text` și `TextInput` (fontul aplicației, cu fișierul potrivit greutății), `CheckMark` (bifa desenată), `Segmented` (alegerea aspectului), `Loading`, `Icon` (iconițele filelor, desenate din forme simple), `Layout.tsx` (`Section`, `Row`, `SwitchRow`, `Details` pentru „Detalii tehnice”, `Footer`, `Step`, `Chevron`), `Motion.tsx` (mișcarea: `FadeIn`, apăsarea butoanelor și a cardurilor, `Meter` pentru bare, `PulseDot`; toate se opresc la „mai puține animații”), `tones.ts`, `index.ts`. |
| `src/components/election/` | `ElectionCard` și `VoteNowCard` (scrutinul în listă; cel de votat acum, evidențiat), `ProgressSteps` (înscriere → vot → verificare), `PrimaryAction` (`actionPlan`: ce poate face alegătorul acum, ca funcție testabilă), `CandidateList`, `ResultCard` (barele se umplu pe rând), `Turnout` (participarea ca bară, cu linia cvorumului), `Reminders`. |
| `src/components/election/FinalCheckCard.tsx` | „Votul tău a fost numărat”, cu „Vezi detaliile” (sau ce a găsit verificarea). |
| `src/components/identity/` | `IdentityCard` (buletinul desenat ca un card, cu CNP-ul ascuns), `ChipStatus` (cipul original sau nu, cu detaliile tehnice: grupurile de date, PACE, Chip Authentication, Active Authentication), `MrzSummary` (datele citite și fiecare cifră de control), `KeyValueRow`. |
| `src/components/vote/` | `CandidateOption.tsx` (`BallotSheet`: buletinul ca pe hârtie; `CandidateOption`: o căsuță, cu ștampila când e aleasă; `ChosenOption`: căsuța ștampilată la verificare), `Stamp` (ștampila „VOTAT”: tuș, chenar dublu, goluri de cerneală, apăsarea), `BallotReview` (verificarea alegerii, criptarea în curs, detaliile tehnice ascunse implicit), `CipherPreview` („Ce primește serverul”: începutul criptotextelor reale), `VoteSuccess` („Ai votat!”: ștampila mare și vibrația), `VerifiedSteps` (verificarea automată, pas cu pas), `Ticket` (chitanța ca un bon), `BenalohAudit`. |
| `src/lib/profile.tsx` | **Profilul**: `Identity` (nume, CNP, document, cum a fost citit, datele de pe cip și CAN-ul), `registerWithProfile` (înscrierea la un scrutin, cu o pereche de chei nouă), `registerWithChipChallenge` (înscrierea cu provocarea serverului), `needsLiveChip`, `activeAuthBlocked`, `NeedsChipError`, `NeedsLiveChipError`, starea blocării. |
| `src/lib/keys.ts` | Toate cheile din SecureStore, într-un singur loc (profilul, blocarea, serverul ales, registrul serverelor, tema, sesiunile fiecărui server). |
| `src/lib/wipe.ts` | **„Șterge profilul”**: tot ce a păstrat aplicația, pentru toate serverele din registru, plus serverul integrat, seiful și amintirile. |
| `src/lib/vault.ts` | **Seiful cheilor de vot**: sigilarea cheii secrete cu cheia publică din Keystore și deschiderea ei după deblocare (cerută o dată, cu amprentă puternică sau PIN), cu erorile pentru deblocarea anulată și cheia invalidată. |
| `src/lib/secure-screen.ts` | `useSecureScreen`: FLAG_SECURE cât timp un ecran sensibil e în față (numărat pe ecranele suprapuse). |
| `src/lib/final-checks.tsx` | **Verificarea finală automată**: la pornire, la reîmprospătare și la revenirea în prim-plan, pentru scrutinele numărate la care s-a votat de pe telefon. |
| `src/lib/send-ballot.ts` | `sendBallot`: trimiterea votului cu recuperarea chitanței din registru când răspunsul se pierde; „Reîncearcă” verifică întâi. |
| `src/lib/update-gate.tsx` | **„Actualizează aplicația”**, după `/health` al serverului instituției. |
| `src/lib/lock.tsx` | **Blocarea** (`expo-local-authentication`): ce metode are telefonul, dialogul sistemului (biometrie „weak”, ca fața să apară unde Android o oferă aplicațiilor, cu PIN-ul ca rezervă), ecranul de blocare la pornire și după un minut în fundal, confirmarea trimiterii votului. |
| `src/lib/session.tsx` | Per scrutin: credentialul, înregistrarea, chitanța și momentul ultimei verificări, **niciodată opțiunea aleasă**; separat pentru fiecare server. |
| `src/lib/storage.ts` | SecureStore (criptat cu o cheie din Android Keystore) pe telefon, `localStorage` pe web; citirea sincronă a serverului ales. |
| `src/lib/local-server.ts` | Unde își ține serverul integrat datele: un fișier JSON în folderul privat al aplicației (`expo-file-system`); ștergerea lui la „Reîncepe demonstrația”. |
| `src/lib/election-view.ts`, `errors.ts`, `pending-identity.ts` | Timpul spus pe înțeles („Se închide peste 4 zile”) și gruparea scrutinelor; erorile serverului pe înțeles; buletinul citit, ținut în memorie până la confirmare. |
| `src/lib/theme.tsx` | **Aspectul**: paletele de zi și de noapte, `ThemeProvider` (automat după telefon sau ales în Profil, păstrat), `useTheme`, `makeStyles` (stilurile unei componente pentru paleta curentă, create o dată per paletă), fontul (`fontFiles`, `fontFamilyFor`). |
| `src/lib/crash.tsx` | Ecranul de eroare (`CrashScreen`, la rădăcină) și handler-ul global (`installCrashHandler`): o eroare neprinsă apare pe ecran, cu mesajul și „Încearcă din nou”, în loc să închidă aplicația. |
| `src/lib/polyfills.ts`, `native.ts`, `notifications.ts`, `format.ts`, `useAsync.ts`, `useNow.ts` | Numerele aleatoare în Hermes (și pornirea handler-ului de erori), modulele native (lipsesc pe web și în teste), amintirile locale (`expo-notifications`), formatările comune, hook-ul de încărcare și ora curentă actualizată la 30 s (timpul rămas scade singur). |
| `src/api/config.ts` | Serverul ales: setarea din aplicație, apoi `EXPO_PUBLIC_API_URL`, altfel cel integrat; `checkServerUrl` (HTTPS, sau HTTP doar pe adrese din rețeaua locală), `checkServerHealth`. |
| `src/api/index.ts` | Clientul HTTP spre serverul ales sau serverul integrat (datele în `local-server.ts`, înscrierea deschisă, uneltele demonstrative `demoTools`). |
| `test/components.test.tsx` | 16 teste (jest-expo, React Native Testing Library, pe serverul integrat): vezi 11.4.1. |
| `test/accessibility.test.tsx` | 5 teste: textul mărit, etichetele pentru TalkBack, ajutorul pentru citirea cipului (11.4.1). |
| `test/wipe.test.ts`, `vault.test.ts`, `final-checks.test.tsx`, `send-ballot.test.ts`, `update.test.tsx`, `privacy.test.tsx` | Ștergerea pe toate serverele, seiful și FLAG_SECURE, verificarea finală automată, răspunsul pierdut și „Reîncearcă”, ecranul de actualizare, „Confidențialitate” (11.4.1). |
| `plugins/with-r8.js` | R8 în build-ul release: minify și shrinkResources, cu regulile `proguard-rules.pro` explicate pe rând. |
| `test/crash.test.tsx` | 3 teste: ecranul de eroare (11.4.1). |

## 4.8 `tools`: programele din linia de comandă

| Fișier | Ce face |
| --- | --- |
| `README.md` | Comenzile celor patru programe (trei în Node, verificatorul independent în Python). |
| `trustee/src/cli.ts` | Programul `evoting-trustee`: citește argumentele și pornește una din comenzi. |
| `trustee/src/commands/keygen.ts` | Generează local xᵢ, scrie fișierul de cheie **înainte** de trimitere (ca cheia să nu se poată pierde), apoi trimite doar Yᵢ cu dovada. Refuză să suprascrie un fișier existent. |
| `trustee/src/commands/dkg.ts` | **t-din-n**: `share` (angajamentele și părțile criptate, după ce toți au trimis cheia) și `confirm` (deschide părțile primite, le verifică și confirmă, sau depune singur contestația împotriva celui care a greșit). |
| `trustee/src/commands/decrypt.ts` | După închidere: deschide fișierul de cheie (cu parola, dacă e criptat), descarcă tot, **verifică board-ul și agregatul** cu verificatorul public (pe toate nucleele, de la 32 de buletine în sus), apoi calculează și trimite decriptarea parțială. |
| `trustee/src/commands/status.ts` | Starea scrutinului, pragul și, pentru fiecare trustee, cheia, părțile, confirmarea și decriptarea. |
| `trustee/src/key-file.ts` | Fișierul de cheie: permisiuni 600, niciodată suprascris, opțional **criptat cu parolă** (scrypt pentru a obține cheia din parolă, AES-256-GCM pentru criptare; o parolă greșită sau un fișier modificat sunt detectate). |
| `trustee/src/password.ts` | Parola: din `--password`, din `TRUSTEE_KEY_PASSWORD` sau cerută în terminal fără ecou (de două ori la creare, minimum 8 caractere). |
| `trustee/src/output.ts` | Bife verzi, cruci roșii, oprirea cu eroare (prin `CliExit`, fără `process.exit()`; vezi 9.16). |
| `verifier/src/cli.ts` | Programul `evoting-verify`: verificarea completă sau `audit-ballot`. |
| `verifier/src/commands/verify.ts` | Descarcă pachetul de audit (sau îl citește dintr-un fișier salvat), rulează `verifyElection` **pe mai multe fire** (`--workers N`; implicit toate nucleele, dar cel mult un fir la 16 buletine; `--workers 1` = un singur fir), afișează fiecare pas cu timpul lui și numărul de fire. Codul de ieșire: 0 dacă trece tot, 1 dacă pică ceva, 2 la o eroare de utilizare. |
| `verifier/src/commands/audit-ballot.ts` | Provocarea Benaloh dintr-un fișier exportat de aplicație (și cu mai multe alegeri). Codul 0: corect; 1: aplicația a criptat altceva; 2: fișierul e incomplet sau nu e JSON (nu se poate verifica). |
| `verifier/src/output.ts` | Culori și oprirea cu eroare (prin `CliExit`, fără `process.exit()`). |
| `verifier-python/evoting_verify/` | **Verificatorul independent**, în Python, scris doar după `docs/SPECIFICATIE.md`: `group.py` (Edwards25519, ristretto255, decodarea Ed25519), `encoding.py` (hex, scalari, puncte, JSON canonic cu ordinea UTF-16, LP, `hashToScalar`), `ed25519.py` (verificarea strictă), `protocol.py` (dovezile, buletinul, registrul, DKG, numărarea, jurnalul, Benaloh), `rfc3161.py` (marca de timp: CMS și BER, semnătura, lanțul, „timeStamping”), `verifier.py` (cei opt pași), `cli.py` (raportul, `--json`, codurile 0/1/2, `audit-ballot`). |
| `verifier-python/tests/` | `test_vectors.py` (toți vectorii din `docs/test-vectors.json`, inclusiv cele 32 de scrutine, pas cu pas ca verificatorul în TypeScript) și `test_cli.py` (codurile de ieșire, JSON-ul, fluxul NDJSON, `--head`, Benaloh). |
| `verifier-python/README.md`, `requirements.txt` | Instalarea (`pip install -r …`), comenzile și ce a găsit la scriere. |
| `simulator/src/cli.ts` | `evoting-simulate`: alegeri complete cu alegători sintetici contra serverului real, în opt etape, cu metrici de performanță și raport JSON. Verificarea publică se măsoară de două ori: pe un fir și pe toate nucleele (`--workers N`), cu accelerarea și confirmarea că rapoartele sunt identice. |
| `simulator/src/lib/` | `metrics.ts` (medie, mediană, percentila 95, maximul), `pool.ts` (alegători în paralel), `synthetic.ts` (CNP-uri și MRZ-uri fictive reproductibile, cipuri de test), `output.ts`. |
| `*/package.json`, `*/tsconfig.json`, `*/.gitignore` | Configurarea fiecărui program; `bin` dă numele comenzii. |

## 4.9 `demos`: demonstrațiile

| Fișier | Ce face |
| --- | --- |
| `attacks/src/cnp-dictionary.ts` | Demonstrația 1: SHA-256(CNP) se sparge prin încercări; HMAC fără cheie nu. |
| `attacks/src/deterministic-encryption.ts` | Demonstrația 2: votul ghicit la RSA „de manual”; imposibil la ElGamal. |
| `attacks/src/bsgs-vs-key.ts` | Demonstrația 3: totalurile se află în milisecunde, cheia secretă nu. |
| `attacks/src/api-bruteforce.ts` | Demonstrația 4: ghicirea token-ului comisiei oprită de limitarea de rată (401, apoi 429). |
| `attacks/src/tamper-board.ts` | Demonstrația 5: un administrator modifică un buletin direct în baza de date; verificatorul arată exact care; la final se restaurează. |
| `attacks/README.md`, `package.json`, `tsconfig.json` | Comenzile și configurarea. |
| `macheta/` | Prima variantă a criptografiei (ElGamal pe grupul MODP-2048, într-o pagină HTML, cu 22 de teste proprii), păstrată pentru capitolul despre evoluția soluției. |

## 4.10 `docs`: documentația

| Fișier | Ce conține |
| --- | --- |
| `GHID-COMPLET.md` | Acest ghid. |
| `DIAGRAME.md` | Diagramele Mermaid: arhitectura, stările scrutinului, votul, cheia t-din-n, numărarea și verificarea, schema bazei. |
| `DOCUMENTATIE.md` | Documentația tehnică, pentru lucrare: formulele, pașii, modelul de amenințare, rezultatele măsurate. |
| `ANALIZA.md` | Ce e bun, ce nu, ce s-a rezolvat și planul pe etape. |
| `AUDIT-CRIPTOGRAFIC.md` | Auditul codului criptografic (15 decembrie, actualizat pe 18): ce s-a verificat, ce s-a găsit și ce s-a reparat, plus verificarea independentă (specificația, vectorii, verificatorul în Python). |
| `SPECIFICATIE.md` | Specificația protocolului (versiunea 2), de sine stătătoare: codificările, hash-urile, dovezile, registrul, DKG, numărarea, jurnalul, marca de timp, pachetul de audit și regulile celor opt pași ai verificatorului. |
| `test-vectors.json` | Vectorii de test, generați de `scripts/test-vectors.mjs`: primitivele (cu RFC 9496 și RFC 8032), dovezile, DKG, două mărci de timp, două scrutine complete și 30 de variante modificate, cu rezultatul așteptat. |
| `evaluare/simulare-*.json` | Rapoartele simulărilor cu 100, 1.000 și 10.000 de alegători. |
| `evaluare/verificare-paralela-18-nov.json` | Verificarea aceluiași pachet de 1.000 de buletine pe 1, 2, 4, 8 și 16 fire (mediana a trei rulări, plus rulările brute). |
| `evaluare/supabase-02-dec.json` | Scrutinul simulat cu baza pe Supabase (40 de alegători), înainte și după reducerea drumurilor până la bază (9.27). |
| `evaluare/scalare-validare-03-dec.json` | 400 de alegători cu validarea pe server într-un fir și pe 15 fire (`BALLOT_WORKERS`). |
| `evaluare/telefon-03-dec.json` | Măsurătorile de pe telefonul real (Samsung SM-S948B): criptarea, verificarea și auditul unui buletin cu 4 opțiuni, de 50 de ori (Partea 12). |

---

# Partea 5. Un vot urmărit prin cod, de la deget la rezultat

Aici reluăm povestea din Partea 1.4, dar de data asta cu fișierele, funcțiile, rutele HTTP și tabelele atinse la fiecare pas. Dacă deschizi fișierele în paralel, vezi exact unde se întâmplă fiecare lucru.

O **cerere HTTP** e un mesaj trimis de un program (site, telefon, CLI) serverului: o metodă (`GET` = citește, `POST` = trimite/creează, `PATCH` = modifică, `DELETE` = șterge), o adresă (ruta, de exemplu `/elections/abc/open`), opțional un **antet** `Authorization: Bearer <token>` și un corp JSON. Serverul răspunde cu un **cod de stare** (200 = bine, 201 = creat, 204 = bine, fără conținut, 400 = date greșite, 401 = neautentificat, 403 = interzis, 404 = nu există, 409 = conflict cu starea curentă, 429 = prea multe cereri) și un corp JSON.

```
 telefon / site / CLI            serverul (NestJS)                              PostgreSQL
 ────────────────────            ─────────────────────────────────────          ──────────
 @evoting/api                    controller  ──▶  guard (cine are voie?)
 (client/http.ts)   ── HTTPS ──▶     │            limită de rată
                                     ▼
                                 serviciu  ──▶  validate.ts (datele)
                                     │          @evoting/crypto (dovezi)
                                     ▼
                                 Database.transaction(...)  ──── SQL ────▶      tabele
                    ◀── JSON ──  răspuns
```

## Pasul 1. Comisia intră în panou

- **Site:** `AdminGate.tsx` cere token-ul, îl schimbă pe o sesiune (`POST /admin/login`) și pune doar sesiunea în `sessionStorage` (`api/admin.ts`).
- **Cerere:** `GET /admin/check` cu `Authorization: Bearer <token>`.
- **Server:** `AdminGuard.identify` (`admin/admin.guard.ts`) compară token-ul cu `ADMIN_TOKEN` în timp constant; dacă nu e el, caută `SHA-256(token)` în `commission_members`, doar printre membrii nerevocați. Ruta are limita strictă de rată, deci ghicirea e oprită după 30 de încercări pe minut.
- **Răspuns:** `{ id, name, role }`. Site-ul îl ține în contextul React: un observator vede pagini fără butoane de acțiune.

## Pasul 2. Comisia creează scrutinul

- **Site:** `ElectionForm.tsx` → `api.createElection(input)`.
- **Cerere:** `POST /elections` cu titlul, intervalul, candidații, trustees, `allowBlank` și `requireNfc` („doar NFC”).
- **Server:** `CommissionGuard` (rolul `comisie`) → `ElectionsService.create` (`elections/elections.service.ts`):
  1. verifică datele cu `validate.ts`: titlu de cel mult 200 de caractere, închiderea după deschidere, între 2 și 50 de candidați, între 1 și 10 trustees;
  2. construiește ID-ul din titlu (`slug`, fără diacritice) plus 6 caractere aleatoare;
  3. într-o **tranzacție**: `INSERT` în `elections`, în `candidates` (votul alb, dacă e cerut, ultimul, cu `kind = 'blank'`) și în `trustees` (doar `SHA-256` al fiecărui token), plus o linie în `audit_log` (`election.create`, actorul `comisie:<nume>`).
- **Răspuns:** scrutinul și token-urile trustees **în clar, o singură dată**. Site-ul le afișează ca un rând de comandă pentru fiecare trustee (`parts/TrusteeTokens.tsx`).
- **Corecturi:** cât timp scrutinul e în `draft`, `PATCH /elections/:id` (`ElectionsService.update`) schimbă titlul, intervalul, candidații sau votul alb, iar `DELETE /elections/:id` (`remove`) șterge tot. Ambele blochează întâi rândul scrutinului (`SELECT … FOR UPDATE`), ca o deschidere simultană să nu se amestece cu modificarea.

## Pasul 3. Fiecare trustee își generează cheia

- **Pe calculatorul trustee-ului:** `npx evoting-trustee keygen --api … --election … --trustee … --token … --encrypt` (`tools/trustee/src/commands/keygen.ts`):
  1. citește scrutinul (`GET /elections/:id`) și verifică faptul că trustee-ul există și nu și-a trimis deja cheia;
  2. cere o parolă (`password.ts`), dacă s-a cerut criptarea;
  3. `generateTrusteeKey` (`packages/crypto/src/trustee.ts`): xᵢ aleator, Yᵢ = xᵢ·G, dovada Schnorr legată de scrutin și de trustee;
  4. **scrie fișierul de cheie înainte de trimitere** (`key-file.ts`: permisiuni 600, niciodată suprascris, cheia secretă criptată cu scrypt + AES-256-GCM dacă există parolă).
- **Cerere:** `POST /elections/:id/trustees` cu `Authorization: Bearer <token-trustee>` și `{ trusteeId, publicKeyShare, proof }`.
- **Server:** `TrusteesService.submitKey`: blochează scrutinul, găsește trustee-ul după `SHA-256(token)`, verifică că token-ul e chiar al acestui trustee, că scrutinul e în configurare, că nu a mai trimis cheia și că **dovada Schnorr** e validă. Salvează Yᵢ. Dacă toți au trimis, calculează **Y = ΣYᵢ** și îl scrie în `elections.public_key`.

## Pasul 4. Lista de eligibili și deschiderea

- **Site:** `parts/EligibleImport.tsx` → `POST /elections/:id/eligible`, corp `text/csv` (un CNP pe linie).
- **Server:** `ElectionsService.importEligible`:
  1. pentru fiecare linie: `isValidCnp`; cele invalide apar în răspuns doar ca număr de linie și o **mască** (`50…12`), ca un CNP greșit să nu ajungă în jurnale;
  2. `cnpHmac(CNP_HMAC_KEY, cnp)`; CNP-ul în clar nu se scrie nicăieri;
  3. într-o tranzacție, permisă în `draft` **sau** `open`: `INSERT … ON CONFLICT DO NOTHING` în `eligible_voters`, câte 1.000 deodată; în jurnal intră doar numerele (importați, duplicate, invalide).
  4. dacă cineva a fost adăugat din greșeală, modul „Scoate” trimite CSV-ul la `POST /elections/:id/eligible/remove`: cine n-a votat e scos (cu tot cu înregistrare, dacă are), cine a votat rămâne (9.18).
- **Deschiderea:** `POST /elections/:id/open` → `ElectionsService.open`: doar din `draft`, cu toate cheile trimise, lista nevidă și **data închiderii încă în viitor**. Starea devine `open`.

## Pasul 5. Ana se înregistrează

**O singură dată, profilul** (`apps/mobile/src/app/profil-nou/`): Ana își citește buletinul, iar aplicația îl păstrează criptat (`lib/profile.tsx`, în SecureStore).

- **Cu cipul** (`nfc.tsx`, recomandat): `nfcModule.readDocument(can)` (Kotlin, JMRTD) întoarce DG1 și SOD, păstrate în profil;
- **Cu camera** (`scanare.tsx`): modulul Kotlin `EvotingOcr` întoarce textul, iar `parseMrz` (`packages/api/src/identity/mrz.ts`) verifică cifrele de control și reconstituie CNP-ul; Ana vede datele în `MrzSummary`, apoi le confirmă (`confirma.tsx`).

**La fiecare scrutin**, când Ana apasă „Votează” (`scrutin/[id]/index.tsx` → `registerWithProfile`):

1. `generateCredential()` creează perechea Ed25519 **pe telefon**, doar pentru acest scrutin;
2. cu cip: `POST /elections/:id/register/nfc` cu `{ dg1, sod, credentialPubkey }`; fără cip: `POST /elections/:id/register/ocr` cu `{ cnp, credentialPubkey }`.

**Varianta NFC, pe server:** `RegistrationService.registerNfc` face întâi **Passive Authentication** (`nfc/passive-auth.ts`), apoi extrage CNP-ul din DG1 și verifică faptul că actul nu e expirat.

**Pe server, în ambele cazuri** (`RegistrationService.register`):

1. cheia publică trebuie să fie un punct Ed25519 valid;
2. calculează `HMAC(CNP)`; blochează scrutinul **partajat** (`FOR SHARE`: alte înregistrări pot rula în același timp, dar nu o închidere, o scoatere din listă sau un vot); înregistrarea e permisă în `draft` și `open`; la un scrutin „doar NFC”, o înregistrare prin OCR e refuzată aici, cu `403`;
3. într-o singură interogare: CNP-ul e în `eligible_voters` (altfel `403`)? persoana e deja înregistrată, cu ce credential? a votat cu el?
4. dacă persoana e **deja înregistrată**: dacă a votat → `409`; dacă noua înregistrare are un nivel de încredere mai mic (OCR peste NFC) → `409`; altfel șterge înregistrarea veche și provocările ei (**re-înregistrare**, de exemplu după schimbarea telefonului);
5. `INSERT` în `registrations`; în jurnal intră doar credentialul și metoda, **nu** HMAC-ul (care ar lega credentialul de persoană).

**Pe telefon:** `session.tsx` păstrează credentialul și înregistrarea în `SecureStore`.

## Pasul 6. Ana își criptează votul

- **Telefon:** `vot.tsx` → `prepareBallot(election, credential, poziție)` (`packages/api/src/voter.ts`) → `encryptBallot` (`packages/crypto/src/ballot.ts`):
  1. pentru fiecare opțiune j: un r nou, criptotextul Enc(1) pentru opțiunea aleasă și Enc(0) pentru celelalte, plus **dovada 0/1**, cu contextul (scrutin, cheie, număr de opțiuni, credential, poziția j);
  2. **dovada sumei** (Chaum-Pedersen) pe suma criptotextelor;
  3. semnătura Ed25519 peste amprenta buletinului (`ballotDigest`).
- **Opțional, auditul Benaloh:** `BenalohAudit.tsx` → `auditBallot` verifică local, iar datele (criptotextele, opțiunea, r-urile) se pot copia și verifica pe site (`tabs/BenalohTab.tsx`) sau cu `evoting-verify audit-ballot`. Buletinul auditat se aruncă; votul se recriptează.
- **Verificarea alegerii:** `BallotReview.tsx` arată opțiunea aleasă; criptarea se face singură, la intrarea pe acest ecran; amprenta buletinului stă sub „Detalii tehnice”. Trimiterea se confirmă cu amprenta, fața sau PIN-ul, dacă blocarea e pornită (`lib/lock.tsx`).

## Pasul 7. Ana se autentifică

`submitBallot` (`packages/api/src/voter.ts`) cheamă întâi `authenticate`:

1. `POST /auth/challenge` cu `{ electionId, credentialPubkey }` → `AuthService.challenge`: credentialul trebuie să fie înregistrat; șterge provocările expirate; inserează în `auth_challenges` un nonce de 32 de octeți, valabil 2 minute;
2. telefonul semnează `evoting/v1/auth|<scrutin>|<credential>|<nonce>`;
3. `POST /auth/verify` cu `{ challengeId, signature }` → `AuthService.verify`: `DELETE … RETURNING` (provocarea se **consumă** la prima încercare, reușită sau nu), verifică expirarea și semnătura, apoi semnează o sesiune HMAC de 10 minute (`signSession`).

## Pasul 8. Ana trimite votul

- **Cerere:** `POST /elections/:id/ballots` cu `Authorization: Bearer <sesiune>` și buletinul.
- **Server:** `BallotsService.cast` (`ballots/ballots.service.ts`):
  1. verifică sesiunea (semnătura HMAC și expirarea) și faptul că sesiunea și buletinul sunt pentru acest scrutin și acest credential;
  2. citește parametrii (`ElectionsRepository.params`): scrutinul trebuie să fie `open`, iar ora curentă **între deschidere și închidere** (altfel `409 Votul nu a început încă` / `Votul s-a încheiat`);
  3. **în afara tranzacției**, pentru că durează ~25 ms: `verifyBallot` (forma, semnătura, toate dovezile);
  4. **în tranzacție, cu rândul scrutinului blocat** (`SELECT … FOR UPDATE`): scrutinul încă deschis; apoi, într-o singură interogare (`castState`): credentialul e înregistrat, n-a mai votat, și ultima intrare de pe board; ia **ora primirii acum**, după blocare (`boardTime`, niciodată mai devreme decât intrarea anterioară), și verifică din nou intervalul; `appendEntry` calculează poziția, hash-ul anterior, `ballotHash` și hash-ul intrării; `INSERT` în `ballots`.
- **Dacă două voturi cu același credential sosesc deodată:** blocarea le pune la coadă, iar constrângerea `UNIQUE (election_id, credential_pubkey)` o oprește pe a doua chiar și în cel mai rău caz → `409`.
- **Răspuns:** chitanța `{ seq, trackingCode, ballotHash, receivedAt }`. Telefonul o păstrează în `SecureStore` și afișează `confirmare.tsx`, care verifică imediat votul în registrul public (pasul 9).
- **Dacă răspunsul se pierde pe drum** (votul a intrat, dar rețeaua a căzut): o nouă încercare primește `409 a votat deja`, iar `vot.tsx` cheamă `recoverReceipt` → `GET /elections/:id/board/credential/<cheia publică>`. Telefonul verifică local lanțul intrării găsite și semnătura ei (făcută cu cheia lui secretă), apoi păstrează chitanța ca și cum ar fi primit-o normal.

## Pasul 9. Ana își verifică votul

- **Telefon:** `confirmare.tsx`, apoi oricând `verifica.tsx` (din „Voturile mele”) → `verifyOwnBallot` → `GET /elections/:id/board/:cod` → `checkOwnEntry` (`packages/crypto/src/board.ts`): recalculează `ballotHash` din conținutul intrării, îl compară cu amprenta păstrată la trimitere, recalculează hash-ul intrării și îl compară cu codul. Pe site, `tabs/BoardTab.tsx` face aceeași verificare în browser.

## Pasul 10. Închiderea

- **Manual:** `POST /elections/:id/close` (comisia).
- **Automat:** `AutoCloseService` (`elections/auto-close.service.ts`) rulează la fiecare minut `closeExpired`, care închide scrutinele deschise cu data închiderii trecută; actorul din jurnal e `server`, cu `automatic: true`.
- **În ambele cazuri,** `ElectionsService.close`: blochează scrutinul, citește toate criptotextele de pe board, `computeAggregate` adună pe coloane (câte o sumă per opțiune), scrie agregatul în `elections.aggregate`, starea devine `closed`, iar în jurnal intră și ultimul `seq:hash`.
- **Pentru secție (2.22):** `parts/ElectronicVoters.tsx` → `POST /elections/:id/electronic-voters`, corp `text/csv` (lista de la secție) → `ElectionsService.electronicVoters`: HMAC-ul fiecărui CNP, căutat printre înregistrările cu un vot pe board; răspunsul are liniile celor care au votat, iar site-ul arată rândurile lor din fișier.

## Pasul 11. Comisia publică hash-ul board-ului

Pe tot parcursul votului, panoul afișează `poziție:hash` al ultimei intrări (`parts/BoardHead.tsx`, ruta `GET /elections/:id/board-head`). Comisia îl publică periodic pe un canal independent. Orice verificare ulterioară poate primi valoarea cu `--head` și verifică faptul că istoria n-a fost rescrisă.

## Pasul 12. Trustees decriptează

- **Pe calculatorul trustee-ului:** `npx evoting-trustee decrypt --key <fișier> --token <token>` (`commands/decrypt.ts`):
  1. deschide fișierul de cheie (cere parola dacă e criptat);
  2. descarcă pachetul de audit (`GET /elections/:id/audit-bundle`) și verifică faptul că scrutinul e închis, cheia îi aparține și n-a trimis deja;
  3. **rulează verificatorul public** pe tot (cheile, lanțul, credentialele, dovezile, agregatul). Dacă ceva pică, se oprește: altfel un server rău-intenționat i-ar putea da spre decriptare un buletin individual în loc de agregat;
  4. `partialDecrypt`: Dᵢⱼ = xᵢ·Aⱼ pentru fiecare opțiune, cu dovada Chaum-Pedersen.
- **Cerere:** `POST /elections/:id/tally/partial`.
- **Server:** `TallyService.submitPartial`: verifică token-ul, starea `closed`, dovezile (`verifyPartialDecryption`), salvează în `partial_decryptions`. După ultimul trustee, `publishResult`: `combinePartialDecryptions` (Bⱼ − ΣDᵢⱼ = Tⱼ·G, apoi baby-step giant-step), `INSERT` în `results`, starea devine `tallied`.

## Pasul 13. Oricine verifică

- **Site:** `tabs/VerificationTab.tsx` (sau butonul din procesul-verbal, `ProcesVerbal.tsx`). **Linia de comandă:** `npx evoting-verify --api … --election … [--head SEQ:HASH]`.
- **Server:** `GET /elections/:id/audit-bundle` → `ElectionsRepository.auditBundle`: scrutinul, înregistrările publice (doar credentialele), tot board-ul, agregatul, decriptările parțiale și rezultatul, citite într-o **singură tranzacție `REPEATABLE READ`**, ca un vot sosit între două citiri să nu facă pachetul inconsistent.
- **Verificare:** `verifyElection` (`packages/crypto/src/verify.ts`), în șase pași:

| Pas | Ce reface |
| --- | --- |
| 0. Cheile | Dovada Schnorr a fiecărui Yᵢ și Y = ΣYᵢ. |
| 1. Lanțul | Pozițiile 1, 2, 3…, fiecare `prevHash`, `ballotHash` recalculat, hash-ul fiecărei intrări; orele primirii crescătoare și în intervalul scrutinului; opțional, hash-ul publicat independent. |
| 2. Credentialele | Fiecare credential e în lista publică de înregistrări, votează o singură dată, semnătura buletinului e validă. |
| 3. Dovezile | Dovezile 0/1 și ale sumei, pentru fiecare buletin. |
| 4. Agregatul | Recalculat de la zero și comparat cu cel publicat. |
| 5. Decriptarea | Dovezile fiecărui trustee, combinarea, totalurile publicate și suma lor față de numărul de buletine. |

Fiecare problemă are un loc exact („buletinul #42: Hash-ul anterior nu corespunde intrării dinainte”). Verificatorul CLI iese cu codul 0 doar dacă trec toate.

---

# Partea 6. Baza de date: cele optsprezece tabele

Baza de date e **PostgreSQL** (local în Docker sau online pe Supabase). Tabelele se creează automat la pornirea serverului, din fișierele `apps/backend/migrations/*.sql` (de la `001_init.sql` la `018_active_authentication_challenges.sql`), aplicate în ordine și o singură dată (`src/db/migrate.ts` ține evidența în tabela tehnică `schema_migrations`). Aceeași schemă, într-un singur fișier de lipit în SQL Editor-ul din Supabase, e `apps/backend/sql/schema.sql` (generat din migrări, vezi 9.25). Pe toate tabelele e pornit **Row Level Security** fără reguli (migrările 002 și 003), ca pe Supabase datele să nu fie accesibile prin API-ul public al platformei.

Câteva cuvinte SQL folosite mai jos: **PK** (*primary key*, cheia primară: identifică unic un rând), **FK** (*foreign key*: valoarea trebuie să existe în altă tabelă), **UNIQUE** (nu pot exista două rânduri cu aceeași valoare), **CHECK** (o condiție pe care orice rând trebuie s-o respecte), **jsonb** (o coloană cu un obiect JSON).

| Tabela | Ce ține | Reguli importante | Cine scrie |
| --- | --- | --- | --- |
| `elections` | ID, titlu, stare (`draft`, `open`, `closed`, `tallied`, `cancelled`), `opens_at`, `closes_at`, cheia publică Y, `require_nfc`, cvorumul (`quorum_numerator`/`quorum_denominator`), `allow_revote`, `threshold` (t, sau gol = toți), `registrar_pubkey`, anularea (`cancelled_at`, `cancel_reason`), agregatul, data creării, `protocol_version` (1 = scrutinele de dinainte de 1.0, 2 = cele noi), `purged_at` și `purged_eligible` (ștergerea datelor de identitate), `active_auth` (politica Active Authentication: `if-available` sau `required`) | `CHECK (closes_at > opens_at)`; starea doar din cele cinci valori; cvorumul o fracție subunitară; anularea completă exact la scrutinele anulate; `tallied` și `cancelled` nu se mai schimbă (trigger); ștergerea datelor de identitate e definitivă (trigger) | comisia (creare, modificare, ștergere, deschidere, închidere, anulare), serverul (cheia, agregatul, închiderea automată) |
| `contests` | scrutinele de pe buletin: ID, scrutinul, titlul, poziția (de obicei unul singur, cu titlul scrutinului) | `UNIQUE (election_id, position)` | comisia |
| `candidates` | ID, scrutinul, nume, descriere, poziția pe buletin, `kind` (`candidate` sau `blank`), `contest` (scrutinul de pe buletin) | `UNIQUE (election_id, position)`; FK `(election_id, contest)` spre `contests` | comisia |
| `trustees` | ID, scrutinul, nume, poziție (indicele j − 1), `token_hash`, `key_commitment` (angajamentul cheii, protocolul 2) și data lui, Yᵢ, dovada Schnorr; la t-din-n: angajamentele Feldman, părțile criptate, confirmarea, cheia de verificare Y′ⱼ | **niciodată xᵢ și nicio parte în clar**; token-ul în clar nu se păstrează | comisia (creare), trustee-ul (Yᵢ, părțile, confirmarea), serverul (Y′ⱼ) |
| `eligible_voters` | perechea (scrutin, `cnp_hmac`); la protocolul 2, `cnp_hmac` e pseudonimul CNP-ului la acel scrutin | PK pe pereche: un CNP o singură dată per scrutin; după ștergerea datelor de identitate, nimic nu mai intră (trigger) | comisia (importul) |
| `registrations` | scrutinul, `cnp_hmac` (gol după ștergerea datelor de identitate), credentialul (cheia publică Ed25519), metoda (`ocr`/`nfc`), nivelul (`optic`/`criptografic`), `registrar_signature` (semnătura autorității de înregistrare), data | `UNIQUE (scrutin, cnp_hmac)`: o singură înregistrare activă per persoană; `UNIQUE (scrutin, credential)`; FK spre `eligible_voters` | autoritatea de înregistrare |
| `ballots` | **board-ul**: scrutinul, `seq` (poziția), credentialul, criptotextele, dovezile, semnătura, `ballot_hash`, `prev_hash`, `hash` (codul de urmărire), `received_at` (text ISO, exact cum intră în hash), `round` (al câtelea vot al credentialului) | PK `(scrutin, seq)`; `hash` unic; `UNIQUE (scrutin, credential, round)`, iar un trigger permite runda 2+ doar la scrutinele cu revot și doar în ordine; FK spre `registrations`; append-only (trigger-e: fără `UPDATE`, `DELETE`, `TRUNCATE`) | urna |
| `partial_decryptions` | scrutinul, trustee-ul, Dᵢⱼ (`shares`), dovezile, data | PK `(scrutin, trustee)`: o decriptare per trustee; append-only (trigger-e, migrarea 005) | trustee-ul |
| `results` | scrutinul, totalurile (jsonb), numărul de buletine, data publicării | un rând per scrutin; append-only (trigger-e, migrarea 005) | serverul, după ultima decriptare |
| `audit_log` | ID, scrutinul (gol pentru acțiunile fără scrutin), actorul (`comisie:Maria Pop`, `trustee:…-t1`, `alegător`, `server`), acțiunea, detaliile (jsonb), ora; **lanțul de hash-uri**: `seq`, `prev_hash`, `entry_hash`, `payload_text`, `created_text` | fără CNP-uri și fără HMAC-uri; append-only (fără `UPDATE`, `DELETE`, `TRUNCATE`); lanțul îl calculează un trigger la fiecare `INSERT`, deci nu poate fi ocolit (migrarea 013) | toți |
| `commission_members` | ID, nume, rol (`comisie`/`observator`), `token_hash`, data creării, data revocării | `token_hash` unic; rândul nu se șterge la revocare | comisia |
| `commission_sessions` | sesiunile panoului: SHA-256 al token-ului de sesiune, membrul (`root` pentru `ADMIN_TOKEN`), numele, rolul, crearea, expirarea, închiderea | token-ul în clar nu se păstrează; expiră după `ADMIN_SESSION_MINUTES` fără activitate și cel mult după 12 ore; se închid la ieșire și la revocarea membrului (migrarea 017) | serverul, la intrare și la fiecare cerere |
| `pending_actions` | cererile confirmării duble: scrutinul, acțiunea (`close`, `cancel`, `purge`), motivul, cine a cerut și când, expirarea, starea (`pending`, `approved`, `rejected`, `withdrawn`, `expired`, `failed`), cine a hotărât și când, eroarea | `CHECK`: cine aprobă nu e cel care a cerut; o singură cerere în așteptare pentru aceeași acțiune (index unic parțial) (migrarea 017) | comisia |
| `nfc_challenges` | provocările pentru Active Authentication: ID, scrutinul, nonce-ul (8 octeți), crearea, expirarea, folosirea | de unică folosință, 5 minute; fără date despre persoană; se șterg cu scrutinul și la o oră după expirare (migrarea 018) | serverul (autoritatea de înregistrare) |
| `auth_challenges` | ID, scrutinul, credentialul, nonce-ul, expirarea | se șterg la folosire, la expirare și la ștergerea scrutinului (`ON DELETE CASCADE`) | serverul, la autentificare |
| `board_timestamps` | marca de timp RFC 3161 a registrului de la închidere: intrarea marcată (`board_seq`, `board_head`), amprenta, autoritatea, răspunsul ei (`token`, base64) și ora semnată, încercările și ultima eroare | un rând per scrutin; marca primită nu se mai schimbă și nu se șterge (trigger, migrarea 014) | serverul, la închidere și la reîncercări |
| `audited_ballots` | buletinele auditate (Benaloh): codul scurt, scrutinul, criptotextele și numerele aleatoare r | doar forma se verifică; fără credential și fără identitate (migrarea 015) | aplicația, prin ruta publică |
| `rate_limits` | contoarele limitării stricte de rată: cheia (SHA-256 al rutei și al adresei IP, nu adresa), treapta, numărul de cereri, sfârșitul ferestrei, blocarea | PK `(key, throttler)`; o singură instrucțiune atomică pe cerere; cele expirate se șterg la 10 minute (migrarea 011) | serverul, pe rutele sensibile |

Diagrama tabelelor și a legăturilor dintre ele e în `DIAGRAME.md` (6).

**Ce leagă tabelele, pe scurt:** un rând din `ballots` cere un rând în `registrations` (cu același credential), care cere un rând în `eligible_voters` (cu același HMAC). Deci baza de date însăși refuză un vot de la cineva neînregistrat sau o înregistrare a cuiva care nu e pe listă, chiar dacă codul serverului ar avea o greșeală.

**Cine așteaptă pe cine:** fiecare acțiune care schimbă starea unui scrutin îi blochează întâi rândul din `elections` (`SELECT … FOR UPDATE`) până la sfârșitul tranzacției: deschiderea, închiderea, importul și scoaterea din listă, fiecare vot (așa primesc voturile simultane poziții și ore în ordine pe board). Înregistrarea îl blochează doar **partajat** (`FOR SHARE`): mai multe înregistrări merg deodată, dar niciuna în timpul unei închideri, al unei scoateri din listă sau al unui vot.

**Unde e identitatea:** singura legătură cu persoana reală e `cnp_hmac`, iar cheia HMAC nu e în bază. La scrutinele noi (protocolul 2), `cnp_hmac` e un pseudonim diferit la fiecare scrutin, deci aceeași persoană nu se poate lega între scrutine. După perioada de contestații, comisia șterge definitiv aceste amprente (9.61). Un test e2e caută fiecare CNP de test în toate tabelele, ca text, și nu-l găsește.

**Ce știe totuși cine administrează serverul:** cu cheia HMAC (din configurarea serverului) și cu lista de CNP-uri importată, operatorul poate afla **cine** s-a înregistrat și cine a votat (participarea), dar **nu și cum** a votat: conținutul votului e criptat cu cheia trustees. Așa e și la Helios și la votul pe hârtie (lista semnată arată cine a votat).

---

# Partea 7. API-ul: toate rutele serverului

Serverul are **46 de rute**. Când urna și autoritatea de înregistrare rulează separat (`EVOTING_ROLE`), autoritatea servește doar cele trei rute de înregistrare (OCR, NFC și provocarea pentru Active Authentication; și `/health`), iar urna pe toate celelalte. Toate cer și întorc JSON, cu o excepție: importul de eligibili primește `text/csv`.

**Publice** (fără niciun token):

| Metodă | Ruta | Ce întoarce |
| --- | --- | --- |
| GET | `/elections` | Lista scrutinelor, cu candidații, trustees și statisticile. |
| GET | `/elections/:id` | Un scrutin. |
| GET | `/elections/:id/board` | Tot board-ul (pentru arhivă). |
| GET | `/elections/:id/board/page?page=1&size=50` | O pagină din board, cele mai noi intrări primele (cel mult 500 pe pagină). |
| GET | `/elections/:id/board/:cod` | Intrarea cu acest cod de urmărire (404 dacă nu există). |
| GET | `/elections/:id/board/credential/:cheie` | Intrarea votată de acest credential (404 dacă n-a votat): aplicația își recuperează așa chitanța când răspunsul la vot s-a pierdut. |
| GET | `/elections/:id/board-head` | Poziția și hash-ul ultimei intrări. |
| GET | `/elections/:id/registrations` | Credentialele înregistrate (fără nicio legătură cu persoana). |
| GET | `/elections/:id/tally` | Agregatul și decriptările parțiale primite. |
| GET | `/elections/:id/result` | Rezultatul (404 până la publicare). |
| GET | `/elections/:id/audit-bundle` | Tot ce trebuie verificatorului, dintr-un singur instantaneu. |
| GET | `/elections/:id/audit-bundle/stream` | Același pachet, în flux (NDJSON): prima linie antetul (scrutinul, înregistrările, numărarea, rezultatul, ultimul hash), apoi câte o linie per buletin, citite din bază câte 1.000. Pentru board-uri mari; folosit de `evoting-verify`. |
| GET | `/elections/:id/audited-ballots/:cod` | Un buletin auditat (Benaloh), după codul lui scurt (ABCD-EFGH): criptotextele și r-urile, pentru verificarea pe alt dispozitiv. |
| GET | `/health` | `{ ok: true, database: true, latencyMs, protocolVersion, minAppVersion, serverVersion }` dacă și baza răspunde; **503** dacă nu răspunde în 5 s (tot cu versiunile). Pentru Docker, monitorizare și aplicație (care află dacă trebuie actualizată). |

**Comisia** (`Authorization: Bearer <token de sesiune>`, primit la `/admin/login` în schimbul `ADMIN_TOKEN` sau al token-ului unui membru; „orice rol” include observatorii, „comisie” doar rolul `comisie`):

| Metodă | Ruta | Cine | Ce face |
| --- | --- | --- | --- |
| POST | `/admin/login` | oricine are un token de membru (limită strictă) | `{ token }` → `{ token: cs_…, expiresAt, admin }`: sesiunea, valabilă cât e folosită (`ADMIN_SESSION_MINUTES`) și cel mult 12 ore. Token-ul membrului nu mai e primit pe celelalte rute. |
| POST | `/admin/logout` | orice rol | Închide sesiunea curentă. |
| GET | `/admin/check` | orice rol | Cine sunt: `{ id, name, role, dualControl, sessionExpiresAt }`. |
| GET | `/admin/members` | orice rol | Lista membrilor (fără token-uri). |
| POST | `/admin/members` | comisie (limită strictă) | Membru nou; token-ul se întoarce o singură dată. |
| DELETE | `/admin/members/:id` | comisie | Revocă un membru. |
| POST | `/elections` | comisie | Creează un scrutin; întoarce token-urile trustees o singură dată. |
| PATCH | `/elections/:id` | comisie | Modifică titlul, intervalul, scrutinele și candidații, votul alb, „doar NFC”, cvorumul, revotul (doar în `draft`; trustees și pragul nu). |
| DELETE | `/elections/:id` | comisie | Șterge scrutinul (doar în `draft`). |
| POST | `/elections/:id/eligible` | comisie | Importă CNP-uri dintr-un CSV (în `draft` sau `open`). |
| POST | `/elections/:id/eligible/remove` | comisie | Scoate CNP-uri din listă (CSV, în `draft` sau `open`). Înregistrarea celor care n-au votat se șterge și ea; cine a votat rămâne. Răspunde cu numerele: scoși, înregistrări șterse, absenți din listă, păstrați pentru că au votat, invalide. |
| POST | `/elections/:id/electronic-voters` | comisie (doar rolul `comisie`) | Doar după închidere (`closed` sau `tallied`): care dintre CNP-urile din CSV (lista de la secție) au votat electronic. Răspunde cu numerele (verificați, au votat), liniile celor care au votat și liniile invalide (mascate); în jurnal, `voters.electronic`, doar cu numerele (2.22). |
| POST | `/elections/:id/open` | comisie | Deschide votul. |
| POST | `/elections/:id/close` | comisie | Închide votul și publică agregatul. Cu confirmarea dublă pornită (`DUAL_CONTROL`, implicit), **409**: închiderea se cere prin `/actions`. |
| POST | `/elections/:id/cancel` | comisie | Anulează scrutinul (`{ reason }`, cel puțin 5 caractere), cu votul deschis sau închis, înainte de rezultat. Cu confirmarea dublă: 409, prin `/actions`. |
| GET | `/elections/:id/actions` | orice rol | Cererile confirmării duble ale scrutinului (cele expirate trec în `expired`). |
| POST | `/elections/:id/actions` | comisie | `{ action: close / cancel / purge, reason?, confirm? }`: un membru cere o acțiune ireversibilă (validată imediat; expiră în 30 de minute). |
| POST | `/elections/:id/actions/:actionId/approve` | comisie | Alt membru (altă identitate decât cel care a cerut) aprobă: acțiunea se execută; în jurnal apar amândoi. |
| POST | `/elections/:id/actions/:actionId/reject` | comisie | Alt membru respinge, sau cel care a cerut își retrage cererea. |
| POST | `/elections/:id/purge` | comisie (doar rolul `comisie`) | GDPR: șterge definitiv lista de eligibili și legătura persoană–credential, după rezultat (sau anulare) și după perioada de contestații (`PURGE_AFTER_HOURS`). Cere `{ confirm: ID-ul scrutinului }`. Registrul rămâne verificabil. Cu confirmarea dublă: 409, prin `/actions`. |
| GET | `/elections/:id/audit-log` | orice rol | Jurnalul de audit al scrutinului. |

**Trustees** (`Authorization: Bearer <token-trustee>`, limită strictă):

| Metodă | Ruta | Ce face |
| --- | --- | --- |
| POST | `/elections/:id/trustees/commit` | Protocolul 2: angajamentul cheii (`{ trusteeId, commitment }`, SHA-256 hex), înaintea cheii (doar în `draft`). |
| POST | `/elections/:id/trustees` | Trimite Yᵢ cu dovada Schnorr (doar în `draft`; la protocolul 2, după toate angajamentele, iar cheia trebuie să corespundă angajamentului ei). |
| POST | `/elections/:id/trustees/dealing` | t-din-n, runda a doua: angajamentele și părțile criptate (doar în `draft`, după toate cheile). |
| POST | `/elections/:id/trustees/confirm` | t-din-n, runda a treia: `{ ok: true }` sau `{ complaint }` (contestația, verificată public). |
| POST | `/elections/:id/tally/partial` | Trimite decriptarea parțială cu dovezile (doar în `closed`; la t-din-n ajung primele t). |

**Alegătorul**:

| Metodă | Ruta | Protecție | Ce face |
| --- | --- | --- | --- |
| POST | `/elections/:id/register/ocr` | limită strictă | Înregistrare cu CNP-ul citit din MRZ; autoritatea semnează credentialul. |
| POST | `/elections/:id/register/nfc/challenge` | limită strictă | Provocarea pentru Active Authentication: `{ id, challenge (8 octeți, base64), expiresAt }`, de unică folosință, legată de scrutin, valabilă 5 minute (doar în configurare sau cu votul deschis). |
| POST | `/elections/:id/register/nfc` | limită strictă | Înregistrare cu DG1 + SOD de pe cip (verificate cu Passive Authentication, și față de CRL-uri) și, dacă există, dovezile anti-clonare (cu `chip.aaChallengeId`: semnătura cipului peste provocarea serverului); autoritatea semnează credentialul. Erorile au un cod stabil (`PA_…`, `AA_…`). |
| POST | `/auth/challenge` | limită strictă | Cere o provocare pentru un credential înregistrat. |
| POST | `/auth/verify` | limită strictă | Trimite provocarea semnată; primește sesiunea de 10 minute. |
| POST | `/elections/:id/ballots` | sesiunea | Trimite buletinul; primește chitanța cu codul de urmărire. Cu revot, un vot nou îl înlocuiește la numărare pe cel anterior. |
| POST | `/elections/:id/audited-ballots` | limită strictă | Publică un buletin auditat (Benaloh), cu r-urile, doar cu votul deschis; întoarce codul lui scurt. Buletinul nu se mai trimite la vot. |

**Limitarea de rată:** fiecare adresă IP are voie la 600 de cereri pe minut în general și la 30 pe minut pe rutele cu „limită strictă” (`SENSITIVE_RATE_LIMIT`). Peste limită, serverul răspunde `429`. În spatele lui Caddy, adresa IP reală vine din antetul `X-Forwarded-For` (`TRUST_PROXY=1`). Pentru simulări de încărcare, în care toți alegătorii vin de pe același calculator, se pornește serverul cu `RATE_LIMIT=off`.

**Regulile de stare**, adică ce e permis în fiecare etapă:

| Acțiune | Permisă când |
| --- | --- |
| Modificarea și ștergerea scrutinului, trimiterea cheilor trustees, părțile și confirmările t-din-n | `draft` |
| Importul eligibililor, înregistrarea și re-înregistrarea | `draft` sau `open` (re-înregistrarea doar înainte de vot) |
| Deschiderea | `draft`, cu toate cheile (la t-din-n și toate părțile confirmate), lista nevidă și data închiderii în viitor |
| Votul | `open` **și** ora curentă în intervalul `[opensAt, closesAt]`; un al doilea vot doar la scrutinele cu revot (cel mult 10 per credential) |
| Închiderea | `open`; manual de comisie oricând, automat de server la `closesAt` |
| Decriptarea parțială | `closed` |
| Anularea | `open` sau `closed`; după ea, nimic altceva |
| Rezultatul | publicat automat după ultima decriptare necesară (toți, sau t din n); starea devine `tallied` |

---

# Partea 8. Securitatea: cine ar putea trișa și ce îl oprește

Un sistem de vot se analizează întrebând, pentru fiecare participant: „dacă ar vrea să trișeze, ce l-ar opri?”. Acesta e **modelul de amenințare**.

## 8.1 Serverul (sau cine administrează baza de date)

| Ce ar încerca | Ce îl oprește | Unde se vede |
| --- | --- | --- |
| Să citească voturile | Nu are cheia: e împărțită între trustees (n-din-n sau t-din-n). | `trustee.ts`, `dkg.ts` |
| Să modifice sau să șteargă un buletin | Lanțul de hash-uri, trigger-ul append-only, codul de urmărire al alegătorului, hash-ul publicat independent. Verificatorul arată exact buletinul modificat. | testul e2e „administrator rău-intenționat”, demonstrația 5 |
| Să adauge un buletin după închidere sau să antedateze o intrare | Orele primirii intră în hash; verificatorul cere ore crescătoare și în intervalul scrutinului; o intrare inserată în mijloc ar rupe lanțul față de hash-ul publicat. | `verifier.test.ts` („timpii primirii”) |
| Să publice un agregat sau un rezultat fals | Oricine recalculează agregatul de pe board; decriptarea vine cu dovezi. | `verifier.test.ts` |
| Să-i ceară unui trustee să decripteze un singur buletin | CLI-ul trustee-ului verifică întâi tot board-ul și agregatul. | `tools/trustee/src/commands/decrypt.ts` |
| Să voteze cu credentiale inventate (*ballot stuffing*) | Fiecare buletin trebuie semnat de un credential din lista publică de înregistrări, iar fiecare credential trebuie **semnat de autoritatea de înregistrare**, separată de urnă (2.20): urna refuză credentialele nesemnate, iar verificatorul public le prinde. Cine controlează urna sau baza ei nu are cheia autorității. | `advanced.e2e.test.ts` („inserat direct în bază”), `contests.test.ts` |

## 8.2 Un trustee

| Ce ar încerca | Ce îl oprește |
| --- | --- |
| Să descuie singur un vot | Ar avea nevoie de cheile tuturor celorlalți trustees (la t-din-n, ale altor t − 1). |
| Să trimită o parte greșită la generarea cheii t-din-n | Destinatarul o verifică față de angajamente și depune o contestație verificabilă public; partea se anulează și se retrimite. |
| Să lipsească la numărare (sau să-și piardă cheia) | La t-din-n, ajung oricare t trustees; la n-din-n rezultatul ar rămâne blocat. |
| Să trimită o decriptare falsă (ca să schimbe rezultatul) | Dovada Chaum-Pedersen pentru fiecare Dᵢⱼ; serverul și verificatorul o resping și spun ce trustee a trișat. |
| Să aleagă o cheie publică „otrăvită” care anulează cheile celorlalți | Dovada Schnorr: cine nu știe xᵢ nu poate publica un Yᵢ cu dovadă validă. |

## 8.3 Un alegător

| Ce ar încerca | Ce îl oprește |
| --- | --- |
| Să dea 2 voturi unui candidat, −1 altuia sau niciun vot | Dovezile 0/1 și dovada sumei; serverul și verificatorul le verifică. |
| Să voteze de două ori | Un singur vot per credential (blocare + `UNIQUE`), o singură înregistrare activă per persoană; verificatorul verifică și el. |
| Să voteze în locul altcuiva | Trebuie să fie pe listă cu CNP-ul celuilalt. Prin NFC, ar avea nevoie de cartea lui fizică (și de CAN). Prin OCR, i-ar ajunge datele din MRZ: de aceea nivelul „optic” e marcat separat, iar comisia poate cere „doar NFC” la scrutinele unde contează (9.21). |
| Să copieze buletinul altcuiva de pe board | Dovezile sunt legate de credentialul original prin context; semnătura e a celuilalt. |
| Să-și „fure” înregistrarea altcuiva cu re-înregistrarea | Doar înainte ca acela să voteze și **doar la același nivel de încredere sau mai mare**: o înregistrare NFC nu poate fi înlocuită prin OCR. La nivelul optic rămâne un risc asumat: cine are datele MRZ ale cuiva poate înlocui credentialul, iar persoana o poate lua înapoi la fel. Fiecare înlocuire apare în jurnalul de audit (`voter.reregister`). |

## 8.4 Un membru al comisiei

| Ce ar încerca | Ce îl oprește |
| --- | --- |
| Să acționeze anonim | Fiecare membru are token propriu; jurnalul de audit reține numele (`comisie:Maria Pop`). |
| Un observator să schimbe ceva | Rutele care schimbă ceva cer rolul `comisie` (`CommissionGuard`); site-ul nici nu afișează butoanele. |
| Un membru plecat să mai intre | Revocarea: token-ul nu mai e acceptat de server, iar sesiunile lui deschise se închid. |
| Să închidă, să anuleze sau să șteargă datele singur (sau cu un token furat) | Confirmarea dublă: un membru cere, alt membru, cu altă identitate, aprobă; baza de date refuză aprobarea celui care a cerut, iar ambii apar în jurnal (9.62). |
| Să folosească un token găsit pe un calculator lăsat deschis | Token-ul membrului se folosește doar la intrare; în browser rămâne o sesiune care expiră după 30 de minute fără activitate și oricum după 12 ore. |
| Să afle, în timpul votului, cine a votat deja (și să-i preseze pe ceilalți) | Lista celor care au votat electronic se poate cere doar după închidere, doar de rolul `comisie`, și fiecare cerere apare în jurnal (2.22). Serverul nu spune niciodată cu cine a votat cineva. |

## 8.5 Un atacator din afară

| Ce ar încerca | Ce îl oprește |
| --- | --- |
| Să ghicească token-ul comisiei, al unui trustee sau un CNP eligibil | Limitarea de rată (30 de încercări pe minut), token-uri aleatoare lungi (48 de caractere hex), comparații în timp constant. |
| Să intercepteze traficul (Wi-Fi public) | HTTPS prin Caddy; antetul HSTS obligă browserul să folosească doar HTTPS. |
| Să fure baza de date | Nu găsește CNP-uri (doar HMAC), nici token-uri (doar SHA-256), nici chei secrete de trustee (nu sunt pe server). |
| Să pună site-ul într-un cadru ascuns (*clickjacking*) sau să-l facă să interpreteze greșit un fișier | Antetele `X-Frame-Options` și `X-Content-Type-Options` puse de `helmet`. |
| CSRF (să te facă să trimiți o cerere fără să știi) | Token-urile stau în antetul `Authorization`, nu în cookie-uri, deci browserul nu le trimite singur. |

## 8.6 Aplicația de pe telefon

| Ce ar încerca | Ce o oprește |
| --- | --- |
| Să cripteze alt candidat decât cel ales | Provocarea Benaloh: orice buletin poate fi auditat, iar aplicația nu știe dinainte care. |
| Să pretindă că a citit un cip valid | Passive Authentication se face pe server, nu în aplicație. |
| Cineva cu telefonul deblocat sau cu datele aplicației copiate să ia cheia de vot | Cu blocarea pornită, cheia e sigilată în Android Keystore și se deschide doar la 120 s după deblocarea cu amprentă sau PIN (9.63). |
| Capturi de ecran cu CNP-ul, votul sau chitanța (o aplicație de înregistrare a ecranului) | FLAG_SECURE pe ecranele sensibile. |

## 8.7 Demonstrațiile de atac

Cele cinci demonstrații din `demos/attacks` rulează atacurile pe sistemul propriu, cu date fictive, și arată de ce măsurile de mai sus sunt necesare:

| Demonstrația | Ce arată | Rezultatul măsurat |
| --- | --- | --- |
| 1. CNP | De ce HMAC și nu SHA-256. | SHA-256: CNP găsit după 18.909 încercări, în 68 ms. HMAC fără cheie: nicio potrivire. |
| 2. Vot ghicit | De ce criptarea trebuie să fie randomizată. | RSA fără padding: votul aflat prin comparație. ElGamal: nicio potrivire. |
| 3. BSGS vs. cheie | De ce totalul se află, dar cheia nu. | Totaluri până la 1.000.000 în ≤ 260 ms; căutarea cheii: ~10⁶³ ani. |
| 4. Forță brută pe API | Limitarea de rată. | Primele 30 de încercări primesc 401, următoarele 429. |
| 5. Board modificat în bază | Verificatorul prinde un administrator care umblă direct în PostgreSQL. | Buletinul modificat e arătat la lanț, semnătură, dovezi și agregat; după restaurare, totul trece. |

## 8.8 Ce rămâne neacoperit

Constrângerea și cumpărarea voturilor (revotul, 2.19, le îngreunează, dar nu le elimină); un telefon infectat care fură credentialul din SecureStore; atacurile de tip „blocarea serviciului” (prea multe cereri de la multe adrese); clonarea cipului (Chip Authentication nu e implementată; certificatele CSCA ale României sunt incluse). Toate sunt trecute la limitări (Partea 13).

---

# Partea 9. Ce s-a schimbat în ultima etapă (16 nov. – 18 dec. 2026)

Pe 16 noiembrie codul a fost **reorganizat** fără să i se schimbe comportamentul (fișiere mari împărțite pe module, documentația mutată în `docs/`, analiza scrisă în `ANALIZA.md`). Analiza a găsit 30 de puncte slabe. Etapa următoare a rezolvat o mare parte din ele. Pentru fiecare: problema, soluția, unde e în cod și testul care o dovedește.

## 9.1 Intervalul scrutinului e aplicat, iar serverul închide singur

- **Problema:** `opensAt` și `closesAt` erau doar afișate. Se putea vota după ora închiderii dacă nimeni din comisie nu apăsa „Închide”.
- **Soluția:**
  - serverul refuză votul înainte de deschidere (`409 Votul nu a început încă`) și după închidere (`409 Votul s-a încheiat`);
  - comisia poate deschide mai devreme (scrutinul e „deschis”, dar votul tot așteaptă ora), dar nu poate deschide un scrutin cu ora închiderii deja trecută;
  - la ora închiderii, **serverul închide singur** scrutinul și publică agregatul (verifică la fiecare minut); în jurnal apare actorul `server`;
  - site-ul și aplicația afișează „se închide peste 2 zile”, „începe peste 3 ore” (`Countdown.tsx`, în aplicație `lib/election-view.ts`, `intervalPhase` în `packages/api/src/format.ts`).
- **Cod:** `ballots/ballots.service.ts` (`checkInterval`), `elections/elections.service.ts` (`open`, `closeExpired`), `elections/auto-close.service.ts`, `config.ts` (`AUTO_CLOSE_INTERVAL_MS`); la fel în serverul integrat (`mock/rules.ts`, `autoClose`).
- **Teste:** `interval.e2e.test.ts` (votul înainte de deschidere, scrutin cu închiderea în trecut, închiderea automată), `mock.test.ts`.

## 9.2 Modificarea și ștergerea scrutinului în configurare

- **Problema:** o greșeală la creare (un nume scris greșit) însemna un scrutin nou și token-uri noi pentru trustees.
- **Soluția:** cât timp scrutinul e în `draft`, comisia îi poate schimba titlul, intervalul, candidații și opțiunea de vot alb (`PATCH /elections/:id`) sau îl poate șterge (`DELETE`). Trustees nu se schimbă, pentru că au primit deja token-urile. La ștergere, jurnalul păstrează acțiunea, fără legătură cu scrutinul dispărut.
- **Cod:** `ElectionsService.update` și `remove`, `pages/commission/CommissionEdit.tsx`, `ElectionForm.tsx` (formularul comun de creare și modificare), butoanele „Modifică” și „Șterge” (cu confirmare) din `CommissionElection.tsx`.
- **Teste:** `commission.e2e.test.ts` („scrutinul se poate modifica și șterge doar în configurare”), `mock.test.ts`.

## 9.3 Lista de eligibili se poate completa și cu votul deschis

- **Problema:** după deschidere nu se mai putea adăuga nimeni (un student înmatriculat târziu, un CSV incomplet).
- **Soluția:** importul e permis în `draft` și în `open`; cei adăugați se pot înregistra imediat.
- **Cod:** `ElectionsService.importEligible`, `parts/EligibleImport.tsx`.
- **Test:** `election-flow.e2e.test.ts` („importul de eligibili … merge și după deschidere”).

## 9.4 Votul alb

- **Problema:** schema cerea exact un candidat ales, deci nu exista abținere explicită.
- **Soluția:** opțiunea „Vot alb” e **un candidat special**, adăugat la sfârșitul listei (`kind = 'blank'`). Criptografia nu se schimbă deloc: rămâne „exact una din n + 1 opțiuni”, cu aceleași dovezi. Rezultatul îl afișează separat, la final.
- **Cod:** migrarea `003` (coloana `kind`), `election.rows.ts` (`candidateRows`), `mock/state.ts` (`buildCandidates`), `candidateLabel` în `format.ts`, `CandidateOption.tsx` (chenar punctat), `ResultTab.tsx` și `ResultCard.tsx`.
- **Teste:** `commission.e2e.test.ts` („votul alb e un candidat special”), `mock.test.ts`.

## 9.5 Re-înregistrarea înainte de vot

- **Problema:** un alegător care își schimba telefonul (sau ștergea aplicația) după înregistrare pierdea credentialul, iar CNP-ul lui rămânea „înregistrat”: nu mai putea vota.
- **Soluția:** o persoană deja înregistrată care **n-a votat** se poate înregistra din nou; credentialul vechi e șters, iar provocările lui sunt anulate. Două reguli: după vot nu se mai poate; o înregistrare NFC nu poate fi înlocuită de una OCR (nivel de încredere mai mic). Răspunsul conține `replacedPrevious: true`, iar jurnalul scrie `voter.reregister`. Aplicația explică regula pe ecranul de înregistrare.
- **Cod:** `RegistrationService.register` (`TRUST_RANK`), `mock/rules.ts` (`register`); în aplicație, înscrierea din nou se face singură, din profil (9.43).
- **Teste:** `election-flow.e2e.test.ts` (înregistrarea optică și NFC, re-înregistrarea refuzată după vot), `mock.test.ts`.

## 9.6 Membrii comisiei, cu roluri

- **Problema:** comisia era un singur token comun; jurnalul nu știa **cine** a apăsat „Închide votul”.
- **Soluția:** `ADMIN_TOKEN` rămâne „rădăcina”. Cu el (sau cu orice membru cu rol `comisie`) se creează **membri** cu nume, rol și token propriu (afișat o singură dată, păstrat doar ca SHA-256). Rolul `observator` vede tot (inclusiv jurnalul), dar nu poate schimba nimic. Un membru se poate **revoca**. Jurnalul scrie `comisie:<nume>`.
- **Cod:** migrarea `003` (`commission_members`), folderul `admin/` (guard-urile, controllerul, serviciul), `contract/admin.ts`, `pages/commission/CommissionMembers.tsx`, `api/admin.ts` (`useAdmin`, `canEdit`).
- **Test:** `commission.e2e.test.ts` („membrii comisiei: token propriu, rol observator doar cu citire, revocare”).

## 9.7 Provocările de autentificare stau în baza de date

- **Problema:** provocările erau ținute în memoria serverului: o repornire le pierdea, iar două instanțe ale serverului nu le vedeau una pe a celeilalte.
- **Soluția:** tabela `auth_challenges`; provocarea se șterge la prima folosire (`DELETE … RETURNING`), iar cele expirate se curăță la fiecare cerere nouă. În producție (`NODE_ENV=production`), serverul avertizează dacă lipsește `SESSION_SECRET` (fără el, sesiunile nu supraviețuiesc unei reporniri).
- **Cod:** migrarea `003`, `auth/auth.service.ts`, `config.ts`.
- **Test:** `election-flow.e2e.test.ts` (provocarea apare în tabelă și dispare după folosire).

## 9.8 Board-ul se citește pe pagini

- **Problema:** board-ul se încărca întreg în pagină; la 10.000 de buletine, zeci de megaocteți.
- **Soluția:** ruta `GET /elections/:id/board/page`, cele mai noi intrări primele; site-ul afișează câte 50. Verificatorul folosește în continuare pachetul de audit complet (are nevoie de tot).
- **Cod:** `ElectionsRepository.boardPage`, `getBoardPage` în client, `tabs/BoardTab.tsx`.
- **Test:** `election-flow.e2e.test.ts` („board-ul se poate citi pe pagini”).

## 9.9 Antete de securitate și avertismente de configurare

- **Soluția:** `helmet` adaugă antetele de securitate la fiecare răspuns; `TRUST_PROXY` face limitarea de rată să vadă adresa reală a clientului în spatele lui Caddy; la pornire, serverul avertizează dacă, în producție, CORS e deschis oricui sau dacă conexiunea la baza de date e criptată, dar fără verificarea certificatului (`DATABASE_CA` lipsă).
- **Cod:** `app.ts`, `config.ts`, `db/pg-options.ts` (`sslWarning`).

## 9.10 Cheia trustee-ului criptată cu parolă

- **Problema:** fișierul cu xᵢ era JSON în clar, protejat doar de permisiunile fișierului.
- **Soluția:** `keygen --encrypt` (sau `--password`, sau variabila `TRUSTEE_KEY_PASSWORD`) criptează cheia secretă: din parolă se obține o cheie cu **scrypt** (lent intenționat, ca ghicirea parolei să fie scumpă), iar cheia secretă se criptează cu **AES-256-GCM** (care detectează și orice modificare a fișierului). `decrypt` cere parola. Fără parolă, comportamentul vechi rămâne valabil.
- **Cod:** `tools/trustee/src/key-file.ts`, `password.ts`.
- **Test:** `cli.e2e.test.ts` (un trustee cu cheie criptată, unul fără; fără parolă sau cu parola greșită, decriptarea refuză să pornească).

## 9.11 Verificatorul verifică și orele

- **Problema:** `receivedAt` intra în hash, dar nimeni nu verifica dacă orele au sens. Un server ar fi putut strecura un buletin cu o oră de după închidere.
- **Soluția:** la pasul „lanț”, verificatorul cere ore valide, crescătoare de la o intrare la alta și în intervalul `[opensAt, closesAt]` al scrutinului.
- **Cod:** `packages/crypto/src/verify.ts`.
- **Test:** `verifier.test.ts` („timpii primirii trebuie să fie ordonați și în intervalul scrutinului”).

## 9.12 HTTPS în Docker Compose

- **Problema:** în Compose, site-ul și API-ul mergeau pe HTTP simplu; token-ul comisiei ar fi circulat în clar.
- **Soluția:** un al patrulea container, **Caddy**, primește totul pe `https://localhost`: site-ul la `/`, API-ul la `/api`. Pentru `localhost` folosește un certificat local; pentru un domeniu real obține singur unul de la Let's Encrypt. CORS-ul e închis implicit la originile site-ului.
- **Cod:** `infra/Caddyfile`, `docker-compose.yml`, `.env.example`.

## 9.13 Calitatea codului

- `prettier` și `oxlint` la rădăcină, pentru tot proiectul; CI-ul rulează `lint`, `format:check`, testele, build-ul și `npm audit`.
- Etichetele și formatările comune site-ului și aplicației (stările, datele, duratele, procentele) au fost mutate în `packages/api/src/format.ts`, deci nu mai sunt duplicate.
- CLI-urile reale (trustee și verificator) sunt testate ca procese separate, contra serverului de test (`cli.e2e.test.ts`).
- Numărul de teste a crescut de la 78 la **93**.

## 9.14 Reparate la verificarea finală (18 nov.)

La verificarea finală a codului de mai sus au apărut două probleme, reparate:

1. **Ora primirii putea ieși în ordine inversă.** Serverul lua ora *înainte* să blocheze board-ul, iar verificarea dovezilor durează ~25 ms. Două voturi simultane (sau două instanțe ale serverului cu ceasuri ușor diferite) puteau intra pe board în ordinea inversă orelor lor, iar verificatorul, care cere acum ore crescătoare (9.11), ar fi raportat fals o manipulare. Acum ora se ia **după** blocare și nu poate fi mai devreme decât a intrării anterioare (`boardTime` în `ballots.service.ts`). Două teste noi în `interval.e2e.test.ts`: 16 voturi trimise deodată primesc ore crescătoare și trec de verificator; ceasul unei instanțe rămase în urmă nu dă o oră mai veche decât a intrării anterioare.
2. **Docker marca serverul „unhealthy”** deși funcționa: verificarea de sănătate chema `localhost`, care în container înseamnă adresa IPv6 `::1`, iar serverul ascultă pe IPv4. Acum cheamă `127.0.0.1`. Tot sistemul a fost apoi pornit cu Docker Compose și un scrutin complet a trecut prin HTTPS (Caddy), cu limitarea de rată activă: creare, chei, import, înregistrare, vot, închidere, decriptare, rezultat corect și verificare publică.

## 9.15 Verificarea în paralel (18 nov., a doua verificare)

**Problema.** Verificatorul public lua ~25–30 ms per buletin pe un singur fir: ~30 de secunde la 1.000 de buletine, ~4 minute la 10.000 (punctul 22 din analiză). Aproape tot timpul se duce pe semnătura și pe cele patru dovezi ZK ale fiecărui buletin.

**Ideea.** Buletinele sunt **independente** unul de altul: semnătura și dovezile buletinului #7 nu depind de buletinul #6. Deci se pot verifica în același timp, pe nuclee diferite ale procesorului. Doar lanțul de hash-uri (care chiar depinde de intrarea anterioară, dar e rapid) rămâne pe firul principal.

**Cum e făcut.**

- `packages/crypto/src/parallel.ts` conține partea comună: verificatorul nu mai cheamă direct funcțiile de verificare, ci un `BallotWork` cu trei operații (semnăturile, dovezile, agregatul). Implicit, `sequentialWork` face totul pe firul curent, exact ca înainte (așa rulează și pe telefon). `createParallelWork` e un **bazin de lucrători**: împarte board-ul în bucăți (cam patru per fir, între 4 și 64 de buletine), dă fiecare bucată primului fir liber și pune rezultatele la loc în ordinea board-ului. Agregatul se calculează pe bucăți, iar sumele parțiale se adună la final (adunarea punctelor e asociativă, deci rezultatul e identic).
- Lucrătorii sunt **`worker_threads`** în Node (`@evoting/crypto/node`, folosit de `evoting-verify --workers N`, de CLI-ul trustee-ului înainte de decriptare și de simulator) și **Web Workers** în browser (`apps/web/src/lib/verify-workers.ts`, bifa „În paralel, pe N fire” din tab-ul de verificare).
- **Raportul e identic** cu cel de pe un singur fir, inclusiv la buletine trișate: aceleași eșecuri, în aceeași ordine, cu aceleași mesaje (verificat în teste pe `worker_threads` reale). Dacă un fir cade, verificarea se oprește cu eroare; nu „ghicește” un rezultat.

**Rezultatul** (1.000 de buletine, 3 candidați, Intel i7-10700F cu 8 nuclee fizice și 16 logice; detaliile în Partea 12): **~30 s pe un fir → ~6 s pe 16 fire (de ~5 ori mai rapid)** în Node; în Chrome, ~16 s → ~6 s. Accelerarea nu e 16×: pornirea firelor costă ~0,25 s, iar 16 nuclee „logice” sunt de fapt 8 fizice, fiecare cu două fire (hyperthreading).

## 9.16 Reparații găsite la a doua verificare (18 nov., seara)

Tot proiectul a fost reverificat: citirea codului, testele pe PostgreSQL, apoi folosirea reală a site-ului în Chrome (comisie, membri, trustees cu CLI-ul, vot, închidere, decriptare, verificare). Au ieșit la iveală:

1. **Alarmă falsă pe board.** După o căutare reușită a codului de urmărire, orice tastă apăsată în câmp transforma mesajul verde în „conținutul a fost modificat, raportează comisiei”, pentru că verificarea se refăcea față de textul nou din câmp. Acum se face față de codul căutat.
2. **Acuzație falsă la auditul Benaloh.** Un text incomplet (copiat pe jumătate) afișa o eroare JavaScript în engleză urmată de „Aplicația NU a criptat opțiunea aleasă”. Acum `auditBallot` deosebește datele **incomplete** (`malformed`: avertisment galben, „nu se poate verifica”) de o **nepotrivire reală** (roșu). În CLI, codul de ieșire e 2, nu 1.
3. **„Închide votul” dintr-un singur clic.** Acțiunea e ireversibilă, deci cere acum confirmare, ca ștergerea.
4. **CLI-urile se prăbușeau pe Windows** la ieșire: `process.exit()` chemat imediat după un `fetch` oprea Node cu „Assertion failed: !(handle->flags & UV_HANDLE_CLOSING)” și un cod de ieșire greșit (o verificare reușită putea părea picată). Acum comenzile aruncă `CliExit`, iar `cli.ts` pune `process.exitCode`; procesul se termină singur.
5. **`npm run format:check` pica local pe Windows** pe ~180 de fișiere: Git le scotea cu CRLF (`core.autocrlf=true`), iar Prettier cere LF. `.gitattributes` cere acum LF pentru toate fișierele text.
6. **`sslmode=disable` în `DATABASE_URL` era ignorat** pentru o bază la distanță (SSL rămânea pornit). Acum îl oprește; trei teste noi (`pg-options.test.ts`).
7. **Închiderea automată ascundea erorile**: orice eroare era tratată ca „altă instanță l-a închis deja”. Acum doar 409 e ignorat; restul apare în log, iar celelalte scrutine se închid în continuare.
8. **Chei Ed25519 de ordin mic** (de exemplu punctul identitate) erau acceptate ca credential; pentru ele oricine poate „semna”. Acum sunt respinse.
9. **Verificatorul putea arunca o excepție** la o intrare care nu are forma unei intrări (de exemplu `null`); acum o raportează („Intrare malformată”) și continuă cu restul.
10. **Româna:** „Mai lipsesc 1 chei”, „liniile 4”, „21 ore”, „Lipsesc cheile de la 2 trustee(s)” au devenit „Mai lipsește o cheie”, „linia 4”, „21 de ore”, „Lipsesc cheile de la 2 trustees” (funcția `plural` din `format.ts`). Pentru observatori, panoul nu mai spune „Creează scrutine…”.

## 9.17 Ce nu a fost o problemă

Pentru completitudine: un CSV de eligibili salvat din Excel (cu BOM UTF-8 la început) e citit corect, pentru că serverul (body-parser) și browserul (`File.text()`) elimină BOM-ul. Titlul „Magazin Gestiune” văzut în browser pe `localhost:5174` venea de la un *service worker* al altui proiect rămas în Chrome pe aceeași adresă, nu de la acest proiect (al cărui titlu e „Vot verificabil”). Un service worker e un mic program pe care un site îl lasă în browser ca să meargă și offline; el răspunde în locul serverului la orice cerere către aceeași adresă (`localhost:5174`), deci și pentru alt proiect pornit ulterior pe acel port. A fost șters pe 18 nov. (service worker-ul dezînregistrat și cache-ul lui, `magazin-app-cache-v1`, golit); după reîncărcare, titlul e „Vot verificabil”. Cum se face de mână: tabelul din 10.10.

## 9.18 Scoaterea din lista de eligibili (punctul 2 din analiză)

Până acum, un CNP importat greșit nu mai putea fi scos. Acum, în cardul „Lista alegătorilor eligibili”, comisia alege **„Scoate”**, lipește CNP-urile (sau încarcă un CSV) și confirmă a doua oară. Ruta e `POST /elections/:id/eligible/remove`, doar pentru rolul `comisie`, în configurare sau cu votul deschis.

- Persoana scoasă **nu se mai poate înregistra**.
- Dacă s-a înregistrat, dar **n-a votat**, înregistrarea și provocările ei se șterg: credentialul de pe telefonul ei nu mai poate vota. Lista publică de credentiale se micșorează corespunzător, deci verificatorul trece în continuare.
- Dacă **a votat deja**, rămâne în listă: votul de pe board nu se poate scoate (board-ul e append-only, iar baza de date ar refuza oricum ștergerea înregistrării unui credential care a votat).
- În jurnal intră doar numerele (scoși, înregistrări șterse, absenți, păstrați, invalide), niciun CNP sau HMAC; la fel ca la import, CNP-urile invalide apar în răspuns doar mascat.
- Totul se face într-o singură tranzacție, cu rândul scrutinului blocat, deci nu se poate amesteca cu un vot trimis în aceeași clipă.

Codul: `ElectionsService.removeEligible` (backend), `removeCsv` (serverul integrat), `parseCnpList` (CSV-ul, comun), `EligibleImport.tsx` (site). Teste: unul e2e pe PostgreSQL (inclusiv verificatorul public la final), unul pe serverul integrat, unul pentru parserul CSV.

## 9.19 Token-urile trustees nu se mai pierd

Serverul păstrează doar hash-ul token-urilor trustees, deci le arată o singură dată, la crearea scrutinului. Până acum erau doar în starea navigării: un clic pe „Modifică” sau o reîncărcare a paginii înainte de copiere le pierdea definitiv, iar scrutinul nu mai putea primi chei (trebuia șters și refăcut). Acum:

- rămân în `sessionStorage` (doar în tab-ul curent, ca token-ul comisiei) până când comisia apasă **„Am transmis token-urile, ascunde-le”**;
- se pot descărca toate într-un fișier `.txt`, cu comanda fiecărui trustee;
- comanda afișată include `--encrypt`, deci trustee-ul își protejează fișierul de cheie cu o parolă (9.10).

Testat în Chrome: panoul rămâne după „Modifică → Renunță” și după reîncărcare, iar după „Am transmis” nu mai apare nici la reîncărcare.

## 9.20 Teste automate pentru site (punctul 25)

Site-ul a primit atunci **11 teste automate** (`apps/web/test/`; din 2 decembrie, 14), rulate de `npm test` (deci și de GitHub Actions). Uneltele, instalate pe 19 nov. cu acordul autorului: **Vitest** (rulează testele, cu aceeași configurare ca Vite), **jsdom** (un browser simulat în Node) și **Testing Library** (folosește pagina ca un om: caută butoane după text, câmpuri după etichetă, tastează, dă clic).

Testele pornesc **tot site-ul**, cu rutele reale, pe **serverul integrat** din `@evoting/api` (criptografie reală, fără server și fără bază de date), deci verifică exact ce ar vedea cineva în browser:

- **paginile publice** (7): lista scrutinelor; căutarea pe board și **regresia alarmei false** (9.16); un cod inexistent; auditul Benaloh în cele trei culori (corect, aplicație necinstită, date incomplete); verificatorul public cu toți cei șase pași; hash-ul publicat greșit, prins la lanț; procesul-verbal, cu verificarea rulată din pagină;
- **panoul comisiei** (4): „Închide votul” cu confirmare; token-urile trustees păstrate după „Modifică” și după reîncărcare (9.19); „Scoate” din lista de eligibili (9.18); scrutinul „doar NFC” (9.21).

Cum le rulezi: `npm test -w @evoting/web` (după `npm run build:packages`). Durează ~30 de secunde, pentru că serverul integrat generează scrutinele de demonstrație cu criptografie reală. Aplicația mobilă nu are încă teste de interfață (ar cere unelte pentru React Native).

## 9.21 Scrutinul „doar NFC” (punctul 17)

Scanarea optică (OCR) acceptă orice MRZ cu cifre de control corecte, deci și unul **printat** pe hârtie: cine are datele MRZ ale altei persoane de pe listă s-ar putea înregistra în locul ei (limitarea 8 din Partea 13). Citirea cipului (NFC) nu are problema asta, pentru că datele de pe cip sunt semnate de stat și verificate de server (Passive Authentication).

Acum comisia poate bifa, la creare sau cât scrutinul e în configurare, **„Doar cu cartea electronică (NFC)”**:

- **serverul** refuză orice înregistrare prin OCR la acel scrutin (`403`), înainte să se uite la lista de eligibili; coloana nouă e `elections.require_nfc` (migrarea 004, implicit `false`, deci scrutinele vechi rămân cum erau);
- **setarea e publică**: în API (`requireNfc`), pe pagina de start („doar NFC”), în parametrii publici, în panoul comisiei și în procesul-verbal; apare și în jurnalul de audit, la crearea scrutinului;
- **aplicația mobilă** nu mai oferă scanarea la astfel de scrutine și explică de ce;
- **serverul integrat** aplică aceeași regulă, iar alegătorii lui simulați se înregistrează atunci cu un cip de test.

Teste: unul e2e pe PostgreSQL (OCR refuzat, cipul de test semnat acceptat, setarea schimbată doar în configurare, jurnalul), unul pe serverul integrat, unul pe site.

## 9.22 Procesul-verbal al scrutinului

O pagină nouă, **`/scrutin/:id/proces-verbal`** (butonul „Proces-verbal” de pe pagina publică și din panoul comisiei), gândită pentru tipărit sau salvat ca PDF din browser (butonul „Tipărește / salvează PDF”; la tipărire dispar bara de sus și butoanele, `styles/print.css`). Conține doar date publice:

1. **date generale**: starea, intervalul, felul înregistrării, opțiunile, trustees, cheia publică a scrutinului;
2. **participarea**: eligibili, înregistrați (câți prin NFC, câți prin OCR), buletine, participarea, cvorumul orientativ;
3. **rezultatul** (după numărare), cu procente;
4. **integritatea**: ultima intrare de pe board (`poziție:hash`, de publicat independent) și, la cerere, **verificarea publică rulată chiar din pagină** (pe Web Workers), cu ora, durata și numărul de fire;
5. **locul semnăturilor** comisiei.

Testat în Chrome pe scrutinul cu 1.000 de alegători: verificarea din procesul-verbal a durat 4,4 s, pe 16 fire.

Tot acum, **zecimalele** se scriu cu virgulă, ca în română: procentele („58,2%”), duratele verificării pe site și în CLI-uri (funcțiile `decimal` și `percent` din `format.ts`).

## 9.23 Ce a rămas din analiză

Din cele 30 de puncte ale analizei, 14 erau rezolvate, 6 parțial, iar 10 rămâneau (pe 3 decembrie: 25, 3 și 2, 9.29) (lista completă, cu starea fiecăruia, în `docs/ANALIZA.md`, secțiunea 5). Cele mai importante rămase: schema t-din-n pentru trustees, autoritatea de înregistrare separată (împotriva ballot stuffing), certificatul CSCA al României și testele de interfață pentru aplicația mobilă.

## 9.24 Jurnalul celei de-a doua verificări (18–19 nov.), pe scurt

În ordinea în care s-au făcut:

1. **Verificarea:** PR-ul #5 era deja în `master`. Codul a fost recitit integral (backend, criptografie, API, CLI-uri, site); lint, formatare, tipuri, build și cele 93 de teste pe PostgreSQL. Aici a ieșit problema CRLF de pe Windows (9.16, punctul 5).
2. **Folosirea reală, în Chrome:** serverul pornit pe o bază separată (`evoting_dev`, în containerul de test), populată cu simulatorul (60 de alegători), apoi site-ul folosit pas cu pas. Au ieșit alarma falsă de pe board, acuzația falsă de la Benaloh, închiderea fără confirmare și textele în română (9.16).
3. **Reparațiile și verificarea în paralel** (9.15, 9.16), cu teste noi; în timpul testelor CLI a ieșit și prăbușirea de pe Windows (9.16, punctul 4).
4. **Măsurătorile:** o simulare cu 1.000 de alegători și verificarea aceluiași pachet pe 1, 2, 4, 8 și 16 fire, de trei ori (Partea 12); verificarea și în Chrome.
5. **Livrarea:** două commit-uri (codul, documentația) pe ramura `claude/verificare-paralela-si-reparatii`, **PR #6**. GitHub Actions a trecut: testele pe Linux (inclusiv `worker_threads`) și bundle-ul Android.
6. **A doua rundă, pe aceeași ramură:** scoaterea din lista de eligibili (9.18) și token-urile trustees care nu se mai pierd (9.19), testate automat și în Chrome. Instalarea uneltelor de test pentru site a fost oprită atunci de sistemul de permisiuni al asistentului.
7. **Curățenia în Chrome:** service worker-ul altui proiect de pe `localhost:5174` („Magazin Gestiune”) a fost dezînregistrat și cache-ul lui golit (9.17); serverele de dezvoltare pornite pentru teste au fost oprite.
8. **A treia rundă (19 nov.), cu acordul autorului pentru pachetele noi:** Vitest, jsdom și Testing Library, cu 11 teste pentru site (9.20); scrutinul „doar NFC” (9.21); procesul-verbal și zecimalele cu virgulă (9.22). Testele au ajuns la 125. Totul pe același PR #6.

## 9.25 Baza de date pe Supabase (2 dec.)

**Cererea.** Baza de date să stea online, pe Supabase sau pe Firebase, cu codul SQL la îndemână.

**De ce Supabase și nu Firebase.** Baza principală din Firebase (Firestore) nu e SQL: e o bază de documente, fără `UNIQUE`, fără chei străine, fără blocarea unui rând și fără trigger-e. Tocmai pe acestea se sprijină sistemul: „un singur vot per credential” e o constrângere `UNIQUE`, „vot doar de la cine e înregistrat” e o cheie străină, ordinea de pe board vine din blocarea rândului scrutinului, iar board-ul append-only e un trigger. Varianta SQL din Firebase (SQL Connect, fostul Data Connect, adică PostgreSQL în Cloud SQL) e gratuită doar ca probă de 90 de zile; după aceea cere planul Blaze, cu card, de la ~9 $ pe lună. Supabase e PostgreSQL obișnuit, gratuit, iar serverul era deja pregătit pentru el (SSL, RLS), deci nu s-a schimbat nimic în logica serverului.

**Scriptul SQL.** `apps/backend/sql/schema.sql` conține toată schema într-un singur fișier, de lipit în **SQL Editor** din Supabase: tabela `schema_migrations`, apoi fiecare migrare din `migrations/`, în ordine, fiecare notată ca aplicată, totul într-o tranzacție. Rulat pe o bază goală, creează exact ce ar crea serverul la pornire; rulat a doua oară, se oprește fără să schimbe nimic. Nu se scrie de mână: îl generează `npm run sql -w @evoting/backend` (`src/db/schema-sql.ts`), iar un test (`schema-sql.test.ts`) pică dacă fișierul rămâne în urma migrărilor. Alt test (`database.e2e.test.ts`) creează schema o dată cu migrările și o dată cu scriptul și compară tot: coloanele, constrângerile, indecșii, trigger-ele, funcțiile, RLS-ul.

**Ce s-a făcut efectiv** (proiectul „E-VOTING-Platform”, regiunea eu-west-1, Irlanda, planul gratuit, PostgreSQL 17):

1. Scriptul lipit în SQL Editor și rulat: „Success”. Cele 12 tabele (11 + `schema_migrations`) au toate RLS.
2. Serverul de pe calculator, legat prin **Session pooler** (`aws-1-eu-west-1.pooler.supabase.com:5432`, cu SSL), cu `apps/backend/.env` (care nu se urcă pe GitHub). `npm run migrate` spune „Schema e la zi”: serverul recunoaște schema pusă din script.
3. **Security Advisor** din Supabase: 0 erori, 0 avertismente. Cele 12 mesaje informative sunt „RLS Enabled No Policy”, adică exact intenția: RLS pornit, fără nicio regulă care să lase pe cineva să citească.
4. **API-ul public al Supabase, încercat ca un străin**, cu cheia publică a proiectului: toate tabelele întorc `[]` (deși au date), un `INSERT` e refuzat („new row violates row-level security policy”), iar un `DELETE` nu șterge nimic. Doar serverul, conectat ca proprietar, vede datele.
5. Două scrutine simulate complete (`evoting-simulate`, câte 40 de alegători, 30% prin NFC cu cipuri de test): rezultatul publicat e identic cu voturile simulate, iar verificarea publică trece toți cei șase pași, și din CLI, și din site.

## 9.26 Reparații găsite în runda din 2 decembrie

1. **Serverul se oprea de tot dacă pica legătura cu baza** (cel mai grav, și tocmai pe Supabase). Biblioteca `pg` anunță o conexiune căzută printr-un eveniment `error`. Nimeni nu-l asculta: nici pe bazinul de conexiuni (o conexiune liberă închisă de pooler-ul Supabase, de o repornire sau de rețea), nici pe conexiunea scoasă din bazin pentru o tranzacție (de exemplu în mijlocul unui vot). În Node, un eveniment `error` fără ascultător oprește procesul. Acum `database.service.ts` ascultă în ambele locuri: tranzacția întreruptă eșuează curat (ROLLBACK, votul nu intră pe jumătate), conexiunea moartă nu se mai întoarce în bazin, iar cererile următoare merg pe una nouă. Testul taie conexiunile serverului direct din PostgreSQL (`pg_terminate_backend`), și pe cele libere, și pe una în plină tranzacție.
2. **Migrările se puteau bloca printr-un pooler în mod „transaction”** (Supabase pe portul 6543). Lock-ul de sesiune (`pg_advisory_lock`) poate rămâne agățat pe o conexiune a pooler-ului, iar următoarea pornire ar aștepta la nesfârșit. Acum fiecare migrare ia un lock de tranzacție (`pg_advisory_xact_lock`), care se eliberează singur la COMMIT sau ROLLBACK. Testul pornește trei migrări deodată, pe o bază goală: fiecare fișier se aplică exact o dată.
3. **„Modifică scrutinul” pierdea bifa „doar NFC”.** Formularul o afișa, dar pagina nu o trimitea serverului, deci schimbarea se pierdea fără niciun mesaj. Test nou pe site, în ambele sensuri (bifat, apoi debifat).
4. **Panoul comisiei reverifica token-ul la fiecare pagină** și **deloga la orice eroare**. Fiecare pagină a comisiei avea propriul `AdminGate`, deci fiecare navigare chema `/admin/check`, o rută cu limita strictă de 30 de cereri pe minut per IP. O comisie care lucrează din același birou o putea atinge, iar atunci (ca și la o cădere scurtă de rețea) token-ul era șters și toți erau scoși din panou. Acum un singur `AdminGate` învelește tot panoul (ruta-părinte `comisie` din `App.tsx`), token-ul se verifică o dată, iar el se uită doar dacă serverul răspunde 401. La alte erori apar „Încearcă din nou” și „Intră cu alt token”. Două teste noi.
5. **Verificatorul public** arunca o excepție (în loc de un pas picat) dacă scrutinul publicat nu avea niciun trustee și nu observa un rezultat cu o opțiune în plus (cu voturi inventate) sau cu o opțiune dublată. Acum le raportează pe toate (două teste noi).
6. **Procesul-verbal** scria datele fără an („2 dec., 20:15”), deși e un document care rămâne. Acum ele au anul („2 decembrie 2026 la 20:15”, funcția `formatFullDateTime`). Numărul de înregistrați și împărțirea lor pe NFC și OCR vin acum din aceeași listă, deci se adună mereu corect.
7. **Aplicația mobilă**, la verificarea propriului vot, arăta cardul verde „Buletinul e pe board” chiar și când hash-urile nu corespundeau (doar textul mic era roșu). Acum cardul e roșu, cu titlul „Buletin găsit, dar modificat” și cu un mesaj de raportat comisiei.
8. **Docker Compose nu transmitea `DATABASE_CA`** serverului, deci verificarea certificatului bazei nu se putea porni din `.env`. Acum îl transmite, împreună cu `DATABASE_PASSWORD` și `DATABASE_POOL_MAX`.
9. **Lista de eligibili, modul „Scoate”:** după încărcarea altui fișier CSV, butonul rămânea în starea „Da, scoate-i din listă” de la lista dinainte. Acum confirmarea se cere din nou, iar același fișier se poate alege a doua oară, după o corectură.

## 9.27 Îmbunătățiri din runda din 2 decembrie

- **Ce s-a publicat nu se mai schimbă nici din SQL** (migrarea `005_append_only.sql`). Board-ul refuza deja `UPDATE` și `DELETE`, dar `TRUNCATE` (golirea tabelei) ocolea trigger-ul. Acum e oprit și el, iar **decriptările parțiale și rezultatul** sunt și ele append-only. Funcțiile trigger-elor au `search_path` fix, cum cere Security Advisor-ul din Supabase. Teste noi pe PostgreSQL.
- **`/health` verifică și baza de date:** `{ ok, database, latencyMs }`, sau **503** dacă baza nu răspunde în 5 secunde (de exemplu, un proiect Supabase gratuit e pus în pauză după o săptămână fără activitate). Cauza exactă apare doar în logul serverului, nu în răspunsul public, care altfel ar putea conține adresa bazei.
- **Chitanța pierdută se recuperează.** Dacă rețeaua cade după ce serverul a primit votul, telefonul nu primește codul de urmărire, iar o nouă încercare primește „a votat deja”, fără niciun cod. Ruta nouă `GET /elections/:id/board/credential/:cheie` întoarce intrarea votată de un credential (board-ul e public cu tot cu credentialele, deci nu dezvăluie nimic nou). Funcția `recoverReceipt` din `@evoting/api` verifică local lanțul și semnătura intrării (doar telefonul are cheia secretă), iar aplicația o folosește automat când trimiterea votului eșuează.
- **Conectarea la Supabase, fără capcane.** `DATABASE_PASSWORD` dă parola separat, fără codificarea caracterelor speciale (`@ # / ? %`) în URL. Testul creează un utilizator PostgreSQL cu o astfel de parolă și se conectează cu el. O adresă copiată cu `[YOUR-DATABASE-PASSWORD]` (sau, în forma veche, `[YOUR-PASSWORD]`) încă înăuntru dă un mesaj clar. Un URL invalid nu mai apare în eroare (ar conține parola). `DATABASE_POOL_MAX` limitează conexiunile (10 pe Supabase gratuit). Serverul apare în lista conexiunilor bazei ca `evoting-backend`.
- **Mai rapid cu o bază la distanță.** Cât timp un vot ține scrutinul blocat, celelalte voturi așteaptă, iar fiecare drum până la Supabase (în Irlanda) durează ~55 ms. Înainte, votul făcea **6 drumuri** sub blocare (blocarea, „e înregistrat?”, „a votat?”, „ultima intrare”, inserarea, COMMIT). Acum face **4**: cele trei citiri sunt o singură interogare, separată de blocare, ca să vadă votul confirmat chiar înainte. Înregistrarea blochează acum scrutinul doar **partajat** (`FOR SHARE`). Înregistrările unor persoane diferite merg în paralel, dar tot nu se suprapun cu închiderea, scoaterea din listă sau un vot, iar aceeași persoană de pe două telefoane deodată rămâne cu un singur credential (test nou). Măsurat pe Supabase, în aceleași condiții (`docs/evaluare/supabase-02-dec.json`): **1,53 → 2,71 buletine/s**, votul **873 → 555 ms**, înregistrarea **1.123 → 416 ms**.

## 9.28 Jurnalul rundei din 2 decembrie, pe scurt

1. **Verificarea:** codul recitit integral (backend, criptografie, API, site, aplicația mobilă, CLI-uri); cele 125 de teste trec pe PostgreSQL-ul de test (Docker).
2. **Baza:** Firebase (Firestore) nu poate găzdui schema; s-a ales Supabase (9.25). Autorul a creat proiectul și a dat parola bazei. Schema a fost pusă din `schema.sql`, prin SQL Editor, din Chrome.
3. **Reparațiile și îmbunătățirile** (9.26, 9.27), fiecare cu testul ei. Testele au ajuns la **146**: criptografie 56, API 29, server 47 (37 pe PostgreSQL), site 14.
4. **Folosirea reală:** serverul pe Supabase, un scrutin simulat înainte și unul după optimizare (măsurătorile), apoi site-ul în Chrome: lista scrutinelor din Supabase, verificarea publică în browser (16 fire, 1,3 s) și procesul-verbal cu anul.
5. **CI-ul după PR #6:** pe GitHub, CI-ul rulează testele de două ori (o dată la push, o dată pentru PR). Una dintre rulări a picat la testul „o tranzacție întreruptă de server”, cealaltă a trecut. Cauza era în test, nu în server. Testul începea să aștepte eroarea tranzacției abia după ce primea răspunsul la `pg_terminate_backend`, iar pe Linux eroarea sosea uneori înainte. Node raportează o promisiune respinsă pe care încă n-o așteaptă nimeni ca eroare netratată („unhandled rejection”) și pică testul. Eroarea s-a reprodus local, cu aceeași stivă, întârziind răspunsul cu 500 ms. Testul a fost reparat în PR #7: le așteaptă pe amândouă deodată, cu `Promise.all`, și verifică și mesajul erorii.

## 9.29 Runda din 3 decembrie: lista celor 16 îmbunătățiri

După acceptarea PR-ului #7, autorul a cerut o listă de îmbunătățiri și apoi „vreau să le faci pe toate”. Lucrul a fost întrerupt seara de limita de utilizare și reluat a doua zi, pe aceeași ramură (`claude/runda-5-imbunatatiri`, PR #8). Fiecare punct are testele lui; numărul testelor a crescut de la 146 la **193**.

## 9.30 Cvorumul ca setare și anularea unui scrutin

Cvorumul nu mai e fix (1/3 + 1, doar afișat): comisia alege fără cvorum, 1/3, 1/2 sau 2/3 din eligibili, plus unu, iar comparația se face cu alegătorii care au votat (2.21). Scrutinul se poate **anula**, cu motiv public, cu votul deschis sau închis; starea `cancelled` e finală, iar verificatorul arată agregatul și decriptarea ca „sărite”, cu motivul. Migrarea `006_quorum_cancel.sql`; testele în `commission.e2e.test.ts`, `mock.test.ts`, `commission.test.tsx`.

## 9.31 Mai multe scrutine pe același buletin

Tabela `contests`, formularul cu „+ Încă un scrutin pe același buletin”, votul pe telefon cu câte o alegere în fiecare, rezultatul și procesul-verbal pe scrutine, dovada sumei per scrutin (2.18). Migrarea `007_contests.sql`; testele în `contests.test.ts`, `advanced.e2e.test.ts`, `mock.test.ts`.

## 9.32 Revotul: „ultimul vot contează”

Setarea `allowRevote` (2.19). Serverul păstrează pe board toate buletinele, cu numărul rundei, și numără doar ultimul vot al fiecărui credential; baza de date refuză runda 2 la scrutinele fără revot. Aplicația oferă „Votează din nou”, iar verificarea arată votul înlocuit. Migrarea `008_revote.sql`.

## 9.33 Trustees t-din-n

Generarea distribuită a cheii în trei runde, contestațiile, decriptarea cu oricare t trustees (2.17). Comenzile noi `evoting-trustee share` și `confirm`; pagina comisiei arată rundele fiecărui trustee; parametrii publici arată cheile Y′ⱼ. Migrarea `009_threshold.sql`; testele: `dkg.test.ts`, `advanced.e2e.test.ts` (cu o contestație întemeiată) și testul CLI cap-coadă (2 din 3).

## 9.34 Autoritatea de înregistrare separată

Cheia `REGISTRAR_SECRET_KEY` semnează fiecare credential; urna, cu `REGISTRAR_PUBLIC_KEY`, refuză credentialele nesemnate; verificatorul cere semnătura (2.20). În Docker Compose rulează în container separat, iar Caddy îi trimite rutele de înregistrare. Scrutinele create înainte rămân fără autoritate (verificatorul o spune). Migrarea `010_registrar.sql`; testul e2e arată că un credential inserat direct în bază nu poate vota și e prins de verificator.

## 9.35 Certificatul Supabase și copia de siguranță

CA-ul public al Supabase e în proiect (`apps/backend/certs/`), deci conexiunea verifică singură identitatea bazei (verify-full), fără configurare. `npm run backup -w @evoting/backend` face o copie a bazei cu `pg_dump`, dintr-un container Docker (9.25).

## 9.36 Certificatele CSCA ale României

Din lista publică a Germaniei (BSI), după verificarea semnăturii ei până la CSCA-ul german, cu amprenta rădăcinii confruntată cu cea de pe site-ul BSI: 7 certificate „CSCA Romania” (DGP) încă valabile, în `apps/backend/csca/`, încărcate singure. Cărțile electronice reale trec astfel Passive Authentication. Codul care citește lista: `src/nfc/master-list.ts`.

## 9.37 Scalarea

Serverul validează buletinele pe mai multe nuclee (`BALLOT_WORKERS`): pe 16 nuclee, de la 17,8 la 35 de buletine pe secundă, iar votul dus-întors la mediană de la 487 la 98 ms (Partea 12). Pachetul de audit se poate descărca și în flux (NDJSON), fără ca serverul să construiască tot board-ul în memorie.

## 9.38 Aplicația: măsurători, notificări, teste

Ecranul „Măsurători” (criptare, verificare, audit, pe telefonul real; rezultatul se copiază pentru `docs/evaluare`), amintirile locale (la deschidere și cu o oră înainte de închidere, fără server) și primele **teste automate** ale aplicației (7, jest-expo și React Native Testing Library, rulate și de CI). `useAsync` există acum o singură dată, în `@evoting/api`.

## 9.39 Altele

React Router 8.5.3 (`npm audit` curat la site), diagramele Mermaid (`docs/DIAGRAME.md`, verificate că se desenează), un text „claude” scris din greșeală la începutul lui `DOCUMENTATIE.md`, scos. `npm audit` la aplicația mobilă arată 13 avertismente vechi, toate din uneltele Expo (CLI, build), nu din pachetele adăugate.

## 9.40 Ce a mai rămas

Din analiză (`ANALIZA.md` §5): Chip Authentication, auditul extern al criptografiei, limitarea de rată comună mai multor instanțe, dependențele uneltelor Expo și instalarea separată a aplicației mobile. Migrările 006–010 au fost aplicate pe baza de pe Supabase, iar cele două scrutine simulate de acolo au fost șterse, pe 3 decembrie, cu acordul autorului (după o copie de siguranță).

## 9.41 Runda din 3 decembrie, seara: aplicația ca produs

Autorul a cerut ca aplicația de telefon să nu mai arate „Backend simulat”, să fie „o aplicație pe bune, de tip stand-alone”, pe care s-o poată arăta comisiei de evaluare ca gata de pus pe un server, și „mult mai user friendly și mai intuitivă”. Serverul nu se găzduiește online (decizia autorului). Întrebat dacă aplicația ar trebui să aibă cont personal, răspunsul a fost: **da, dar contul e buletinul**, nu un email cu parolă (14, întrebarea 41).

## 9.42 Serverul integrat, cu datele păstrate

„Backend-ul simulat” se numește acum **serverul integrat**: e același cod (`packages/api/src/mock/`), cu aceleași reguli și aceeași criptografie ca serverul real, care rulează în aplicație sau în browser. Ce s-a schimbat:

- **Datele rămân între porniri.** Înainte, totul se pierdea la închiderea aplicației: votul dispărea de pe board, dar telefonul păstra chitanța, deci verificarea ar fi spus „votul nu e pe board”. Acum starea se salvează ca JSON după fiecare cerere care schimbă ceva (pe telefon într-un fișier din folderul privat al aplicației, cu `expo-file-system`; în browser în `localStorage`) și se reia la pornire (`dump`, `restore`, cu versiune: o stare stricată se ignoră).
- **Înscrierea deschisă** (`openEnrollment`, doar în aplicație): orice CNP valid devine eligibil la înregistrare, ca oricine să poată vota cu buletinul lui. Pe serverul real nu există așa ceva: lista o importă comisia.
- **„Încheie votul acum și publică rezultatul”** (`closeAndTally`): în demonstrație, rezultatul (cu votul tău în el) se vede fără să aștepți data de închidere.
- **„Reîncepe demonstrația”**: scrutinele de demonstrație se generează din nou, cu datele de azi.

Pe ecran nu mai scrie nicăieri „simulat”. În aplicație, serverul apare în Profil → Server („Integrat în aplicație”, cu explicația); pe site, o etichetă discretă „Mod demonstrativ” duce la explicația din „Cum funcționează”.

## 9.43 Profilul din buletin și blocarea cu amprentă

- **Profilul**: la prima pornire, buletinul se citește o singură dată (cip prin NFC, recomandat; cameră; sau de mână) și se păstrează criptat pe telefon (SecureStore, cheie din Android Keystore). La fiecare scrutin, „Votează” face singur înscrierea: o pereche de chei nouă, doar pentru acel scrutin, legată de buletin. Datele de pe cip (DG1 și SOD) se păstrează, ca serverul să verifice semnătura statului la fiecare înscriere; la un scrutin „doar NFC”, un profil citit optic e rugat să citească cipul, o dată.
- **Blocarea** (pachetul nou `expo-local-authentication`, cu acordul autorului): aplicația cere amprenta, fața sau PIN-ul telefonului la deschidere, după un minut în fundal și la trimiterea votului. Aplicația nu vede amprenta sau fața: Android doar confirmă. Fața apare în dialog doar dacă telefonul o oferă aplicațiilor (14, întrebarea 43).

## 9.44 Aplicația, refăcută ca să fie ușor de folosit

- **Bun venit** (trei idei), apoi profilul, apoi blocarea; apoi **trei file**: Scrutine (salutul, scrutinele la care poți vota acum, evidențiate, apoi cele votate, viitoare și încheiate), Voturile mele (chitanțele) și Profil (buletinul, securitatea, serverul, explicațiile).
- **Un singur buton** pentru pasul următor, fixat jos pe fiecare ecran („Votează”, „Continuă”, „Trimite votul”), plus progresul înscriere → vot → verificare.
- **Votul**: alegi, verifici alegerea (criptarea se face singură, pe telefon), trimiți. Auditul Benaloh și detaliile criptografice stau sub „Detalii tehnice”.
- **După vot**: „Ai votat!” și verificarea automată în registrul public; „Voturile mele” păstrează chitanța fiecărui vot, verificabilă la o atingere.
- **Limbaj simplu**: „registrul public” în loc de „board”, iar erorile serverului spuse pe înțeles (de exemplu „Nu figurezi pe lista alegătorilor la acest scrutin”).
- **Serverul se alege din aplicație** (Profil → Server), fără alt APK: cel integrat sau al instituției, cu „Testează conexiunea”. Pe internet se acceptă doar HTTPS; HTTP numai pe adrese din rețeaua locală (un server pe calculatorul din aceeași rețea Wi-Fi). Pentru asta, un plugin permite HTTP în build-ul release (Android îl blochează implicit); înainte, adresa `http://192.168.…:3000` din instrucțiuni n-ar fi mers în APK.

## 9.45 Site-ul

Fără „Backend simulat” în antet (pe serverul integrat, eticheta „Mod demonstrativ”); datele rămân în browser; panoul comisiei are, în modul demonstrativ, o pagină de intrare cu butonul „Intră în demonstrație” (pe un server real, token-ul) și butonul „Ieșire”; caseta de demonstrație are butoane pe înțeles („Trustees își generează cheile”, „Votează 10 alegători de test”, „Trustees decriptează rezultatul”); „Cum funcționează” a fost adus la zi (pragul t-din-n, autoritatea de înregistrare) și explică modul demonstrativ.

## 9.46 Verificarea rundei

Testele: de la 193 la **203** (api 41, site 17, aplicația mobilă 12). Aplicația a fost împachetată pentru Android cu Metro (`expo export`) și parcursă cap-coadă în varianta web, în Chrome: bun venit → profil → „Votează” (înscrierea automată) → alegerea → criptarea → trimiterea → verificarea automată; după reîncărcarea paginii, votul era tot în registru și verificarea trecea. Măsurătorile de pe telefonul real (Samsung SM-S948B) sunt în Partea 12.

## 9.47 Runda din 4 decembrie: aplicația, mai frumoasă

Autorul a cerut ca aplicația să fie „mai mișto”. Ce s-a schimbat, fără biblioteci noi (animațiile folosesc `Animated` din React Native):

- **Iconița proprie.** Până acum aplicația avea iconița implicită din Expo (un „A” cu linii de ghidaj), deci pe ecranul telefonului și la pornire nu arăta a produs. Acum: o urnă de vot cu buletinul bifat, pe albastrul aplicației. Iconița completă, iconița adaptivă Android (fundal, desen și varianta monocromă pentru temele Android 13+), logo-ul din aplicație și favicon-ul sunt desenate de un script (`apps/mobile/scripts/iconite.py`, Python cu Pillow), ca să poată fi refăcute oricând. Pe Android 12+, ecranul de pornire arată iconița aplicației, deci e și el nou. Același desen e acum și pe site (favicon-ul și semnul din antet), ca laptopul și telefonul să arate la fel.
- **„Ce primește serverul”.** Pe ecranul de verificare a alegerii, sub numele ales, apare începutul criptotextelor **reale** ale buletinului (câte unul pe opțiune; din fiecare, primele cifre ale celor două puncte, r·G și m·G + r·Y). Cât timp telefonul criptează, cifrele se amestecă; când buletinul e gata, se așază pe rând pe valorile adevărate. Se vede, fără explicații, că din telefon nu pleacă numele ales, ci numere care par aleatoare (`CipherPreview`; un test verifică că cifrele afișate sunt chiar cele din buletin și că numele nu apare).
- **„Ai votat!”** Bifa apare cu un mic salt, un cerc pornește din ea, confetti în culorile aplicației se împrăștie și cad, iar telefonul vibrează scurt (permisiunea `VIBRATE`, adăugată în `app.json`). Sub ea, verificarea automată apare **pas cu pas**, cu bifele pe rând: găsit în registrul public la poziția #N, conținutul e exact buletinul trimis, codul de urmărire se potrivește cu hash-ul recalculat pe telefon (exact verificările din `verifyOwnBallot`). Aceeași listă apare și pe ecranul „Verifică votul”.
- **Participarea, ca bară.** Pe pagina scrutinului, participarea e o bară care se umple, cu o linie la cvorum și textul „pentru cvorum mai trebuie N” (sau „cvorum atins”; la un scrutin încheiat, „cvorum neatins”). Barele rezultatului se umplu pe rând.
- **Ecranul principal.** Cardul „Poți vota acum” are un punct care pulsează, iar timpul rămas („Se închide peste 3 zile și 23 de ore”) scade singur, fără reîncărcare.
- **Atingerea.** Butoanele și cardurile se „apasă” puțin sub deget (un arc scurt, pe firul nativ); ecranul de bun venit apare în cascadă, cu logo-ul nou, iar ecranul de blocare are același logo.
- **Accesibilitate.** Dacă alegătorul a cerut „mai puține animații” în setările telefonului, animațiile se opresc: totul apare direct, fără confetti.
- **Datele demonstrative.** Scrutinul încheiat „Consultare: proiectul finanțat de Liga Studenților” e acum fără cvorum (o consultare contează oricâți participă). Înainte avea cvorumul implicit, de 21 din 60, cu doar 10 voturi, deci rezultatul arătat comisiei ar fi apărut cu cvorumul neatins. Scrutinele demonstrative noi apar după „Reîncepe demonstrația” (Profil → Server).

## 9.48 Verificarea rundei

Testele: de la 203 la **205** (aplicația mobilă 14). Animațiile nu au scos niciun avertisment în teste: toate rulează pe firul nativ, iar bara de progres alunecă, în loc să-și schimbe lățimea. Aplicația a fost împachetată pentru Android (`expo export`) și parcursă cap-coadă în varianta web, în Chrome: profil → „Votează” → alegerea → „Ce primește serverul” (cifrele amestecate, apoi așezate) → trimiterea → „Ai votat!” (confetti, verificarea pas cu pas) → pagina scrutinului (participarea) → rezultatul (barele). Iconița adaptivă a fost verificată decupată în cerc, ca pe Android, și în varianta monocromă.

## 9.49 Runda din 4 decembrie, seara: tema întunecată și aspectul nou

Autorul a cerut un mod întunecat și „să fie frumoasă aplicația”, cu ghidul de design de interfețe. Ideea vizuală: **cerneală pe hârtie**, cu un singur element îndrăzneț, ștampila „VOTAT”; restul rămâne liniștit.

- **Tema întunecată.** Două palete (`light` și `dark`, în `src/lib/theme.tsx`). Ziua: hârtie gri-deschis și foi albe. Noaptea: un albastru foarte închis (nu negru), iar tușul se luminează, ca să se citească (din 6 decembrie seara, gri neutru după Material Design, 9.55). Profil → **Aspect**: Automat (după telefon), Luminos sau Întunecat; alegerea se păstrează pe telefon. Toate componentele își iau stilurile din paleta curentă (`makeStyles`, `useTheme`), iar navigarea (antetele, bara de jos, fundalul dintre ecrane) și bara de stare urmează și ele tema. În `app.json`, `userInterfaceStyle: automatic`.
- **Fontul.** Atkinson Hyperlegible Next, desenat de Braille Institute pentru cititorii cu vedere slabă: literele care se confundă ușor (I, l și 1; O și 0) sunt clar diferite. Potrivit pentru un vot pe care trebuie să-l poată folosi oricine. Varianta Mono e folosită pentru codul de urmărire, CNP și criptotexte, unde fiecare caracter trebuie citit sigur. Fișierele sunt în `assets/fonts/` (licența OFL, cu toate diacriticele românești) și se încarcă la pornire cu `expo-font`, care vine cu Expo și e acum declarat în `package.json`. Componenta `Text` a aplicației alege singură fișierul potrivit greutății cerute.
- **Buletinul de vot ca pe hârtie.** Alegerea se face pe o foaie cu căsuțe dreptunghiulare (colțuri aproape drepte, linii ca la tipar). Atingerea pune în căsuță **ștampila „VOTAT”**: tuș albastru, chenar dublu, ușor rotită, cu mici goluri de cerneală. Telefonul vibrează scurt când ștampila „atinge” hârtia. Pe ecranul de verificare apare aceeași căsuță ștampilată. La „Ai votat!”, ștampila mare, cu data, înlocuiește confetti din runda de la prânz: e un semn pe care orice alegător din România îl recunoaște.
- **Chitanța ca un bon.** Codul de urmărire stă pe o foaie cu crestături și linie punctată, la „Ai votat!” și în „Voturile mele”.
- **Mai puțin decor.** Am renunțat la etichetele cu majuscule, la „·” între informații și la „→” din butoane. Starea scrutinului e un punct colorat cu un cuvânt. Scrutinele din ecranul principal stau pe câte o foaie, cu linii între ele. Titlurile sunt mari și strânse, iar textul e mai mare (16) și aerisit. Bifele și săgețile sunt desenate, pentru că fontul nu are semnele ✓ și →. Apariția în cascadă a dispărut de pe ecranul de bun venit și din listă. Mișcarea rămâne doar unde răspunde unei acțiuni (ștampila, pașii verificării) și la punctul care pulsează pe scrutinul de votat acum.

## 9.50 Încercarea pe telefon fără APK (Expo Go, renunțat pe 15 decembrie)

Autorul a cerut să nu se mai construiască APK-ul la fiecare modificare, ci încercarea mai rapidă, cu Expo:

- `android-apk.yml` rulează **doar la cerere** (Actions → Android APK → Run workflow), de exemplu înainte de susținere. Înainte pornea la fiecare PR acceptat care atingea aplicația și adăuga un commit cu APK-ul pe `master`.
- În timpul lucrului: pe calculator, `cd apps/mobile && npm run dev` (`expo start --lan`); pe telefon, aplicația **Expo Go** (din Magazin Play) scanează codul QR. Aplicația se încarcă prin Wi-Fi, iar fiecare modificare a codului apare în câteva secunde, fără reinstalare. Telefonul și calculatorul trebuie să fie în aceeași rețea. La prima pornire, Windows întreabă dacă Node poate primi conexiuni: „Allow” (portul 8081).
- În Expo Go merg ecranele, tema, fontul, votul, verificarea și blocarea. Nu merg citirea cipului (NFC) și OCR-ul, care sunt module native proprii, deci profilul se face de mână. Iconița nouă se vede doar în APK.
- Verificat: serverul de dezvoltare pornește și servește aplicația pentru Android (SDK 57), iar pachetul se compilează în modul de dezvoltare.

## 9.51 Verificarea rundei

Testele: de la 205 la **206** (aplicația mobilă 15). Testul nou verifică aspectul: paletele, fontul și culoarea textului. Testul alegerii verifică acum și ștampila din căsuța aleasă. Au trecut și tipurile, lint-ul, formatarea și `expo export` pentru Android. Fluxul a fost parcurs în varianta web, în Chrome, **ziua și noaptea**: bun venit, scrutinele, buletinul cu ștampila, verificarea alegerii, „Ai votat!”, „Voturile mele”, profilul cu alegerea aspectului, rezultatul, „Cum funcționează”, serverul, măsurătorile.

## 9.52 Runda din 6 decembrie: site-ul, gândit pentru oricine îl deschide

Autorul a cerut verificarea variantei de telefon și a celei web, cu accent pe interfețe ușor de folosit și plăcute (în comisie va fi și profesorul de la Programarea interfețelor web). Aplicația de telefon era deja lucrată în rundele din 4 decembrie, așa că runda s-a concentrat pe site.

- **Aceeași identitate ca aplicația.** Fontul Atkinson Hyperlegible (fișierele din aplicație, copiate în `apps/web/src/assets/fonts`, licența OFL), aceeași paletă „cerneală pe hârtie” (`tokens.css` are acum exact valorile din `theme.tsx`) și aceeași siglă.
- **Tema întunecată.** Butonul din dreapta sus trece prin trei variante: automată (după sistem), luminoasă, întunecată. Alegerea rămâne în browser (`src/lib/theme.ts`). `index.html` pune tema înainte de prima afișare, ca pagina să nu clipească. La tipărire, procesul-verbal iese mereu alb-negru.
- **Varianta de telefon.** Înainte, pe un ecran de 390 px, meniul ieșea din pagină, tab-urile se rupeau pe două rânduri, iar hash-urile din tabel se spărgeau în bucăți. Acum bara de sus are două rânduri (marca și tema sus, meniul dedesubt), tab-urile se derulează pe orizontală (marginea din dreapta se estompează, ca să se vadă că mai sunt), tabelele ascund coloanele de prisos (`hide-sm`), iar hash-urile nu se mai rup.
- **Pagina de start.** Ideea într-o frază mare („Votul tău e secret. Numărătoarea e publică.”) și, lângă ea, ultimele buletine primite, desenate ca un lanț: fiecare cu codul lui și cu codul celui de dinainte, de care e legat. Scrutinele sunt grupate pe etape: cel deschis, mare, cu participarea și cvorumul, apoi „Urmează” și „Încheiate” (cu cel mai votat).
- **Pagina scrutinului.** Participarea e o bară cu semnul cvorumului (ca în aplicație), în locul celor patru casete cu cifre. Tab-ul ales e în adresă (`?tab=rezultat`): un link duce direct la rezultat, iar „Înapoi” din browser revine la tab-ul de dinainte. La un scrutin numărat se deschide direct rezultatul. Tab-urile merg și cu săgețile (modelul WAI-ARIA). „Bulletin board” se numește acum „Registrul public”. În registru, la trecerea mouse-ului peste un rând, „hash-ul anterior” se aprinde împreună cu codul rândului spre care arată, deci lanțul se vede. Până la numărare, tab-ul rezultatului arată „Urna e sigilată”, cu explicația.
- **Ștampila „VERIFICAT”.** Când verificarea publică trece, lângă text apare o ștampilă, ca „VOTAT” din aplicație. E singurul element îndrăzneț al site-ului și apare doar ca răspuns la butonul „Verifică tot”.
- **Accesibilitate.** „Sari la conținut” la prima apăsare pe Tab, focus vizibil pe orice element, contrastul textului de cel puțin 4,5:1 în ambele teme (WCAG AA; de aceea tușul butoanelor din tema întunecată e puțin mai închis decât în aplicație), etichete pentru câmpuri și pentru bara participării, „mai puține animații” respectat, titlul fiecărei pagini în bara browserului.
- **Mai puțin decor.** Bifele și săgețile sunt desenate (`Icon.tsx`), fără „·” între informații. Un subsol cu legăturile principale (scos seara, 9.55). Pagina 404 și listele goale spun ce e de făcut.

## 9.53 Bug-uri reparate în aceeași rundă

- **„Modifică scrutinul” pierdea schimbări.** Formularul trimitea doar titlul, intervalul, candidații, votul alb și „doar NFC”. La un buletin cu mai multe scrutine, modificările candidaților nu se salvau deloc, iar revotul și cvorumul schimbate se pierdeau fără niciun mesaj. Serverul le accepta; doar site-ul nu le trimitea. Acum se trimit toate (test nou).
- **Jurnalul de audit afișa coduri brute** pentru anulare (`election.cancel`), cheia distribuită, părțile, confirmările și contestațiile trustees și înscrierea deschisă. Acum au nume în română, iar la anulare apare și motivul (verificat în test).
- **Copierea unui hash nu mergea pe o adresă fără HTTPS** (de exemplu site-ul deschis din rețeaua locală), pentru că browserul nu oferă atunci clipboard-ul. Acum se folosește varianta veche de copiere, iar dacă nici ea nu merge, nu mai apare „copiat” fals.
- **Datele scrutinelor de demonstrație** începeau la ora la care pornise aplicația (de exemplu 01:39 – 11:39), iar rezultatul consultării apărea „publicat azi”, deși votul se încheiase acum trei săptămâni. Acum orele sunt rotunde (8:00, 18:00, 20:00), iar rezultatul e publicat în seara închiderii. Schimbarea se vede și în aplicație, după „Reîncepe demonstrația”.
- **Verificatorul public** descărca tot registrul înainte să spună că hash-ul publicat e scris greșit; acum verifică formatul întâi.
- **Aplicația de telefon.** Pe buletin scria „atinge căsuța”, dar căsuța goală nu se vedea. Acum fiecare opțiune are un chenar punctat, locul ștampilei, ca pe buletinul de hârtie. „Încheie votul acum” (modul demonstrativ) nu arăta nicio eroare dacă nu reușea; acum o arată.

## 9.54 Verificarea rundei

Testele: de la 206 la **209** (site 20). Testele noi: modificarea unui scrutin cu două scrutine pe buletin, revot și cvorum; pagina scrutinului (rezultatul deschis singur la scrutinul numărat, tab-urile cu săgețile și în adresă); urna sigilată și bara participării. Testele existente verifică acum și ștampila „VERIFICAT” (doar la succes), jurnalul cu anularea și pagina de start pe etape. Au trecut tipurile, lint-ul, formatarea și build-ul. Site-ul a fost văzut în Chrome la 1366 px și la 390 px (telefon), ziua și noaptea: pagina de start, scrutinul deschis, verificarea cu ștampila, rezultatul, procesul-verbal, panoul comisiei, formularul. Aplicația de telefon a fost parcursă cap-coadă în varianta web: profilul, buletinul cu căsuțele punctate, ștampila, verificarea alegerii, „Ai votat!”.

## 9.55 Runda din 6 decembrie, seara: tema întunecată după standard, amprenta de culoare, intrarea în panou

Autorul a cerut: scoaterea rândului de subsol („Lucrare de licență…”), o notă de creativitate și o temă întunecată după standardul industriei, nu bleumarinul pe care îl folosesc toate site-urile generate. A întrebat și cum se intră acum în panoul comisiei.

- **Tema întunecată, după Material Design.** Standardul publicat de Google (m2.material.io, „Dark theme”), citit în Chrome, apropiat de ce cere și Apple (Human Interface Guidelines, „Dark Mode”): fundal **gri închis neutru #121212** (nu negru, nu albastru), suprafețe mai deschise cu cât sunt mai „ridicate” (alb la 5% peste fundal pentru carduri, 9% pentru bara de sus, 11% pentru foile ridicate: registrul, rezultatul, verdictul), culoarea principală **desaturată** (tonul „200” al albastrului mărcii, #a0b4f5) cu **text închis pe butoane**, text alb la 87% și 60%, linii albe la 12%, eroarea #CF6679. Albastrul saturat al mărcii rămâne doar pe siglă (pe telefon, și pe cardul „Poți vota acum”), cum permite standardul pentru elementele de marcă. Contrastul textului e de cel puțin 4,5:1 pe toate suprafețele. Aceeași paletă e în `apps/web/src/styles/tokens.css` și în `apps/mobile/src/lib/theme.tsx` (cu culorile noi `brand` și `onBrand`).
- **Amprenta de culoare a hash-urilor.** Patru dungi colorate, calculate din primii 8 octeți ai codului (`hashColors` din `@evoting/api`, culori OKLCH cu aceeași luminozitate percepută, mai deschise noaptea). Apar pe site, în registru (la codul de urmărire și la „hash-ul anterior”), pe banda de pe pagina de start și la căutarea după cod, iar în aplicație, pe chitanță și în „Voturile mele”. Fiind aceeași funcție, alegătorul își recunoaște buletinul pe site dintr-o privire, iar lanțul se vede singur: „hash-ul anterior” al unui buletin are culorile buletinului de dinainte. E un ajutor vizual, ca imaginile „randomart” ale cheilor SSH; dovada rămâne compararea codului întreg.
- **Registrul de pe pagina de start, ca rola unei case de marcat.** Sus rotunjit, jos rupt în zimți (un gradient conic repetat), cu o linie punctată ca o perforație, ca bonul din aplicație.
- **Subsolul** a fost scos.
- **Intrarea în panoul comisiei** arată și funcționează acum la fel pe serverul real și pe cel integrat: un formular cu token-ul de acces. Pe serverul integrat, token-ul administratorului (`demonstratie`, constanta `DEMO_ADMIN_TOKEN`) e deja completat; un token greșit primește același „Token de comisie lipsă sau greșit” (401) ca pe serverul real, iar membrii adăugați din panou intră cu token-ul lor (un observator vede tot, fără butoanele care schimbă ceva). Înainte, modul demonstrativ avea doar butonul „Intră în demonstrație”, iar serverul integrat accepta orice.

Testele: de la 209 la **210** (api 42: amprenta de culoare). Testul intrării în panou verifică acum token-ul greșit, pe cel al administratorului și pe al unui observator; căutarea pe registru verifică amprenta. Site-ul a fost văzut în Chrome (prin extensia Claude in Chrome), ziua și noaptea: pagina de start cu rola, registrul cu amprentele, intrarea în panou, verificarea cu ștampila. Aplicația a fost parcursă noaptea, în varianta web: buletinul, ștampila, „Ai votat!” cu amprenta pe chitanță.

## 9.56 Runda din 7 decembrie: panoul comisiei, mai sigur și mai ușor de folosit

Autorul a cerut să continue lucrul la interfață. Runda a trecut prin paginile comisiei (lista, formularul, pagina unui scrutin, membrii) și prin „Cum funcționează”, cu ochii unui profesor de interfețe web: o acțiune definitivă trebuie confirmată, ce se transmite mai departe trebuie să se poată copia, iar ce scrie pe ecran trebuie să fie adevărat.

- **Revocarea unui membru cere confirmare.** „Revocă” scotea membrul dintr-un singur clic, deși token-ul revocat nu se mai poate reactiva. Acum apar „Da, revocă definitiv” și „Nu”, ca la ștergerea unui scrutin, iar după revocare un mesaj spune că membrul nu mai poate intra.
- **„Copiază” lângă tot ce se transmite mai departe.** Token-ul unui membru nou și comenzile trustees se afișează o singură dată, iar hash-ul board-ului se publică în altă parte; până acum trebuiau selectate de mână. Butonul nou (`CopyButton`) arată „Copiat” cu o bifă și anunță același lucru cititoarelor de ecran. Copierea e una singură pentru tot site-ul (`src/lib/clipboard.ts`, folosită și de `Hash`): clipboard-ul browserului sau, fără HTTPS, varianta veche.
- **Formularul de scrutin.** Săgețile și „×” de lângă candidați erau caractere pe care fontul nu le are (se vedeau cu alt font); acum sunt iconițe desenate, cu etichete pentru cititoarele de ecran („Mută candidatul 2 în sus”, „Șterge trustee-ul 3”) și cu explicația la trecerea mouse-ului. **Bug reparat:** după ce comisia alegea „Oricare 3 din 4” și apoi scotea un trustee, pragul rămânea ales în ascuns, iar textul spunea „Cu 3 din 3”; acum pragul revine la „toți” când nu mai e posibil. Închiderea nu se mai poate alege înaintea deschiderii.
- **Fără „·” între informații**, ca în aplicație: rezultatul importului și al scoaterii de eligibili e acum o listă scurtă, câte un rând pentru fiecare număr (rândurile cu zero lipsesc); statistica „Au votat” din panou și cvorumul din procesul-verbal sunt scrise cu cuvinte.
- **Culoarea barei browserului pe telefon** (`theme-color`) rămăsese bleumarinul vechi al temei întunecate. Acum e culoarea barei de sus a site-ului (alb ziua, #272727 noaptea) și se schimbă odată cu tema aleasă din buton (`src/lib/theme.ts`).
- **„Cum funcționează”**: legătura „pagina scrutinului” ducea, de fapt, la lista scrutinelor; textul spune acum „pagina de start” și pomenește amprenta de culoare de lângă codul de urmărire.

Testele: de la 210 la **212** (site 22): pragul care revine la „toți”; membrii (token-ul nou se copiază, „Revocă” cere confirmare, „Nu” îl lasă activ, „Da” îl revocă). Testul copierii a găsit și o verificare în plus: `navigator.clipboard` există doar pe paginile sigure, deci condiția `isSecureContext` nu mai era necesară. Au trecut tipurile, lint-ul, formatarea și build-ul.

**Verificarea pe ecran (a doua zi dimineață).** Paginile comisiei au fost deschise într-un Chrome fără fereastră, comandat din Node prin protocolul de depanare (CDP), cu tema luminoasă, cu cea întunecată și la lățimea unui telefon (390 px): s-au creat membri, s-au revocat, s-a copiat token-ul cu un clic real de mouse (clipboard-ul a primit exact token-ul), iar pragul „2 din 3” a revenit la „toți” după scoaterea unui trustee. Capturile au arătat două lucruri, reparate pe loc:

- pe pagina membrilor, tabelul (și mesajul de după revocare) se lipea de cardul „Membru nou”, fără spațiu între ele; acum între un card și tabelul sau mesajul de după el sunt 16 px, ca între două carduri (`styles/cards.css`);
- „Copiat” e mai scurt decât „Copiază” (și mult mai scurt decât „Copiază comanda”), deci butonul se îngusta la copiere, iar caseta token-ului de lângă el sărea câțiva pixeli. Acum ambele texte stau unul peste altul în buton (`.copy-label`, o grilă cu o singură celulă) și se vede doar cel activ; butonul are lățimea celui mai lung și nu se mai mișcă. Textul ascuns e marcat `aria-hidden`, deci cititorul de ecran îl aude doar pe cel vizibil.

## 9.57 Tot pe 7 decembrie: paginile publice, verificate pe ecran

Autorul a cerut să se caute în continuare probleme și să fie reparate. Paginile publice (pagina de start, cele cinci tab-uri ale fiecărui scrutin, procesul-verbal, „Cum funcționează”, pagina inexistentă) au fost deschise în același Chrome fără fereastră, în ambele teme și la lățimea unui telefon, iar verificarea publică a fost rulată pe fiecare scrutin. Ce s-a găsit și s-a reparat:

- **Bug: verificarea spunea „Rezultatul e corect, matematic” pe un scrutin încă deschis**, deși acolo nu există încă niciun rezultat (agregatul și decriptarea sunt „sărite”). Acum, cât timp lipsește rezultatul, titlul e „Registrul e corect, până acum”, iar textul spune că agregatul și rezultatul se verifică după numărare (la un scrutin anulat: că nu are rezultat). La fel în procesul-verbal („Tot ce se poate verifica acum trece (4 pași trecuți din 6; 2 nu se pot face fără rezultat…)”, în loc de „Toate verificările trec (4 pași trecuți din 6)”) și în verificatorul din linia de comandă („REGISTRUL ESTE VERIFICAT.” în loc de „REZULTATUL ESTE VERIFICAT.”). Ce e verificat e același lucru; s-a schimbat doar ce se afirmă despre el.
- **Procesul-verbal pe telefon**: în tabelul „Participarea”, eticheta „Buletine pe registrul public (bulletin board)” nu se rupea pe rânduri și lăsa valorii cât un cuvânt („6 (2 / prin / NFC…”). Acum tabelele „etichetă: valoare” au aceeași împărțire a coloanelor în toate secțiunile (`table-layout: fixed`, `.pv-kv`), iar etichetele se rup pe rânduri. Tot acolo, un scrutin fără cvorum scria „Cvorum (fără cvorum)” cu valoarea „—”; acum eticheta e „Cvorum”, iar valoarea, „fără cvorum”.
- **Meniul de sus**: pe pagina unui scrutin și în procesul-verbal nu era evidențiat nimic; acum e evidențiat „Scrutine”, ca vizitatorul să știe în ce parte a site-ului se află.
- **„Registru”, nu „board”, în tot ce citește publicul**: pasul de verificare „Lanțul de hash-uri al registrului”, mesajele de eroare ale verificatorului (`packages/crypto`), procesul-verbal („Ultima intrare din registru”), căutarea („Buletinul #6 e în registru”), „Cum funcționează”, panoul comisiei. Documentația folosește în continuare „board” ca termen tehnic (bulletin board).
- **„Cum funcționează”**: „n-a trișat” și `HMAC-SHA256(k, CNP)` se rupeau la cratimă, pe două rânduri; acum rămân întregi.

Verificate și găsite în regulă: căutarea după codul de urmărire acceptă și litere mari (codul se normalizează înainte de comparare), egalitatea de voturi apare ca „Egalitate: …” pe pagina de start, pagina inexistentă trimite înapoi la scrutine.

Testele: de la 212 la **214** (site 24): verdictul pe un scrutin deschis, în tab și în procesul-verbal; plus cvorumul scris în cuvinte în testul procesului-verbal. Verificatorul din linia de comandă a fost rulat pe datele serverului integrat (un scrutin deschis și unul numărat).

## 9.58 Runda din 12 decembrie: votul electronic ca un canal în plus și accesibilitatea

Autorul s-a pregătit pentru două întrebări probabile la susținere: „De ce nu se poate vota de pe calculator?” și „Cum se adaptează aplicația pentru cei neexperimentați cu tehnologia?”. Decizia, luată împreună: votul rămâne doar în aplicația de pe telefon, site-ul e al comisiei și al verificării publice, iar votul electronic e prezentat ca un canal în plus pe lângă votul la secție (2.22).

- **Cine a votat electronic** (nou): cardul din panoul comisiei, după închidere, cu lista de la secție lipită sau încărcată din fișier; arată rândurile celor care au votat electronic și le descarcă în CSV. Ruta `POST /elections/:id/electronic-voters`, doar pentru rolul `comisie`; în jurnal apare „Verificat cine a votat electronic (lista de la secție)”, doar cu numerele.
- **Textul mărit:** `Text` și `TextInput` primesc implicit `maxFontSizeMultiplier` 2, cifrele din cercurile pașilor 1,3, iar ștampila și desenul cardului de pe ecranul cipului nu cresc deloc.
- **TalkBack:** câmpurile (`Field`) își anunță eticheta odată cu câmpul, explicația ca indiciu și eroarea ca alertă; comutatoarele au și subtitlul ca indiciu; pașii (`Step`, `ProgressSteps`) se citesc dintr-o bucată, ca progres; bara participării (`Meter`) are valoarea în procente; „Se încarcă” și avertismentele sunt anunțate; desenul de pe ecranul cipului e ascuns.
- **Ajutorul pentru cip:** ecranul nou „Cum citești cipul” (`profil-nou/ajutor-nfc.tsx`), deschis din ecranul cipului („Prima dată? Vezi pașii, pe rând”) și după o eroare („Nu merge? Vezi ce poți încerca”). Când profilul există deja și i se adaugă cipul (de obicei pentru un scrutin care îl cere), în locul variantelor fără cip apare votul la secție.
- **Ecranul cipului** spune acum „cu spatele pe buletin” și „când simți o vibrație”, nu „cu partea de sus pe cip”: antena NFC e de obicei la mijlocul spatelui telefonului.
- **Reparațiile din 9.57 au ajuns abia acum în master:** cele două commit-uri fuseseră urcate după ce PR-ul #11 fusese deja acceptat, deci au intrat în PR-ul acestei runde.
- **APK-ul se închidea la pornire** („Vot verificabil keeps stopping”), înainte de primul ecran. Cauza a fost găsită pe un emulator Android pornit pe GitHub (`android-emulator.yml`): `ReferenceError: Property 'crypto' doesn't exist`, în `randomToken`, la crearea serverului integrat. Hermes nu are `crypto.getRandomValues`, iar `src/lib/polyfills.ts`, care îl adaugă, era primul import din `app/_layout.tsx`. Expo Router încarcă însă layout-urile în ordinea fișierelor, deci `(tabs)/_layout.tsx` (care aduce profilul, apoi serverul integrat, cu cheile lui aleatoare) se încărca înaintea lui. În browser și în testele din Node, `crypto` există, de aceea nu s-a văzut. Reparația: intrarea aplicației e acum `index.ts`, care încarcă întâi `polyfills.ts`, apoi Expo Router.
- **Ecranul de eroare** (`src/lib/crash.tsx`): o eroare neprinsă din codul aplicației apare pe ecran, cu mesajul, începutul stivei și „Încearcă din nou”, în loc să închidă aplicația. Ecranul nu folosește tema sau fontul (chiar ele ar putea fi stricate). În dezvoltare rămâne ecranul roșu al React Native.
- **Verificarea pe emulator** (`android-emulator.yml`) rulează acum la fiecare schimbare a aplicației și pică dacă aplicația se închide la pornire.
- **Expo Go:** Magazin Play are acum Expo Go pentru SDK 58, iar proiectul e pe SDK 57, deci aplicația din magazin spune „Something went wrong”. Soluția, fără nicio schimbare de cod, e în 10.10.

Testele: de la 214 la **225**. API 43: lista celor care au votat electronic pe serverul integrat (refuzată cu votul deschis și la un scrutin anulat; liniile din fișier; jurnalul fără CNP-uri) și `parseCnpRows`. Server 61: aceeași listă pe PostgreSQL (409 cu votul deschis, 403 pentru observator, 401 fără token, liniile, jurnalul, și după rezultat). Site 25: cardul apare doar după închidere, arată rândurile și descarcă CSV-ul. Aplicație 23: `accessibility.test.tsx` (5) și `crash.test.tsx` (3).

## 9.59 Runda din 15 decembrie: ce rămăsese din analiză, auditul și curățenia

Punctele rămase din `ANALIZA.md` §5, pe rând.

- **Limitarea de rată comună mai multor instanțe (13).** Rutele sensibile (`@Sensitive()`: token-ul comisiei, autentificarea, înregistrarea, token-urile trustees) au acum o treaptă strictă cu contoarele în PostgreSQL (tabela `rate_limits`, migrarea 011). Fereastra e fixă, iar contorul se actualizează printr-o singură instrucțiune atomică pe cerere. Limita generală (600 pe minut) a rămas în memorie, ca să nu adauge un drum până la bază la fiecare cerere. Dacă baza nu răspunde, contorul strict se ține temporar în memorie. Două teste noi: blocarea rămâne după repornire și o vede și altă instanță, iar două instanțe împart aceeași limită.
- **Configurarea de producție.** Cu `NODE_ENV=production`, serverul nu mai pornește fără `SESSION_SECRET` (în afară de autoritatea de înregistrare, care nu are sesiuni) și fără `CORS_ORIGINS`. Înainte doar avertiza. Docker Compose cere `SESSION_SECRET` în `.env`.
- **Cipul original: Chip Authentication și Active Authentication (18).** După DG1 și SOD, modulul NFC află din SOD ce grupuri de date are cipul:
  - cu **DG15**, face **Active Authentication**: cipul semnează 8 octeți aleatori cu cheia lui privată, iar serverul verifică semnătura (ECDSA „plain” sau RSA cu ISO/IEC 9796-2, `nfc/chip-auth.ts`), cu cheia din DG15 verificată în SOD. O semnătură greșită oprește înscrierea: datele sunt copiate pe alt cip;
  - cu **DG14**, face **Chip Authentication**: schimbă cheile canalului cu cheia statică a cipului (JMRTD `doEACCA`), apoi citește direct începutul DG1 pe canalul nou și îl compară. Doar cipul original are cheia privată care dă cheile noi. Protocolul e nerepudiabil prin construcție, deci serverul primește doar rezultatul și verifică faptul că DG14 e semnat de stat.

  Un eșec aici nu oprește citirea. Aplicația arată „Cip original”, „Cipul nu oferă verificarea” sau „nu s-a putut verifica”, cu detaliile tehnice (`ChipStatus`). Serverul notează în jurnal cum s-a dovedit (`chip`) și întoarce `chipCheck` la înscriere. Profilurile citite înainte nu au aceste date și merg ca înainte.
- **Testul cu buletinul real (din `EXPLICATIE.md`, Partea IV, ștearsă).** La prima citire a CEI-ului autorului, modulul a deschis PACE cu CAN-ul și a citit DG1 și SOD. Serverul integrat a scos din DG1 un CNP valid, cu data nașterii la fel ca în MRZ. Deci CNP-ul e în MRZ-ul din DG1. Refuzul de atunci („CNP-ul nu figurează în lista alegătorilor eligibili”) era corect: lista de test conținea doar CNP-uri fictive. Ce grupuri de date are CEI-ul (DG14, DG15) se vede acum direct în aplicație, la „Detalii tehnice despre cip”.
- **Dependențele (28).**
  - `npm audit fix` țintit în aplicația mobilă: `cross-spawn` (critică), `node-forge`, `ws`, `terser` și `zod` în limitele versiunilor existente. Varianta completă muta `expo-modules-core` și strica testele.
  - Au rămas două probleme grave, reparate doar în Expo SDK 58: `decode-uri-component` din `expo-router` (o adresă profundă malformată poate bloca aplicația) și `zod` din `@expo/cli` (unealta de build, nu ajunge în APK).
  - `scripts/audit-check.mjs` rulează în CI și pică la orice problemă gravă nouă. Cele două de mai sus sunt excepții scrise, cu motivul și data-limită 31 martie 2027.
  - Planul de actualizare (SDK 58, după susținere) e în `ANALIZA.md`.
- **Fără Expo Go (29).** Aplicația se încearcă doar ca APK. GitHub îl construiește singur la fiecare schimbare a aplicației și îl publică în Release-ul `apk`, cu un link fix (10.8). APK-ul nu mai stă în repo. `npm test` și `npm run typecheck` din `apps/mobile` construiesc întâi pachetele comune, deci capcana „pachete neconstruite” a dispărut.
- **Auditul codului criptografic (20).** E în `docs/AUDIT-CRIPTOGRAFIC.md`. S-au reparat trei lucruri:
  - la revot, un buletin vechi pus din nou în registru de un server necinstit trecea de verificatorul public. Acum verificatorul cere criptotexte diferite în fiecare intrare, iar serverul refuză același buletin trimis de două ori;
  - semnăturile Ed25519 se verifică strict, după RFC 8032;
  - cheile de credential trebuie să fie în subgrupul de ordin prim.

  Auditul e intern: unul extern rămâne recomandat.
- **Curățenia.**
  - S-au șters `docs/EXPLICATIE.md`, cele șapte capitole din `docs/explicatii/` și `docs/README.md` (repetau ghidul de față, în forme mai vechi), plus `apps/mobile/AGENTS.md` (rămas din șablonul Expo).
  - Pe GitHub rămân de șters trei branch-uri vechi, deja incluse în master: `claude/dezvoltare-si-ghid-complet`, `claude/site-interfata`, `claude/verificare-paralela-si-reparatii`.
  - APK-ul a ieșit din repo.

Testele: de la 225 la **242**.
- **Criptografie 76:** buletinul vechi pus din nou, semnătura care nu se poate rescrie, cheile cu componentă de ordin mic.
- **API 47:** rezultatul Chip Authentication și Active Authentication pe înțeles, serverul integrat.
- **Server 71:** limitarea comună (2), configurarea de producție (3), Active Authentication (4), cipul original pe PostgreSQL (1).


## 9.60 Versiunea 1.0, partea întâi: semnarea aplicației, lansările, antetele de securitate, licențele

Pregătirea primei versiuni stabile (1.0.0) s-a făcut pe faze, fiecare cu testele ei și un PR separat. Prima fază a reparat ce bloca o lansare reală.

- **APK-ul semnat cu cheia proiectului.** Până acum, workflow-ul nu avea cheie de semnare, iar șablonul Expo semnează build-ul release cu `debug.keystore`: aceeași cheie pentru toate proiectele React Native, publică. Oricine putea construi un APK cu aceeași semnătură, pe care Android l-ar fi instalat ca „actualizare” peste aplicație, cu acces la datele ei (profilul cu CNP-ul și cheile de vot). Acum:
  - pluginul `plugins/with-release-signing.js` schimbă `app/build.gradle` la fiecare prebuild: release-ul se semnează doar cu cheia din variabilele `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` și `ANDROID_KEY_PASSWORD`, iar fără ele build-ul se oprește cu o eroare explicită;
  - cheia se generează o singură dată, cu `node scripts/generate-release-keystore.mjs`: PKCS12, RSA 4096, valabilă ~27 de ani, în afara proiectului, cu o parolă aleatoare. Scriptul folosește `keytool` sau, pe un calculator fără JDK, Docker, și afișează cele patru secrete de pus în GitHub (`ANDROID_KEYSTORE_BASE64` și celelalte trei);
  - în CI, `.github/scripts/android-keystore.sh` decodează cheia din secrete și verifică parola înainte de build, sau generează una temporară pentru build-urile de verificare.
- **Lansările.** Push-ul pe un branch nu mai schimbă aplicația pe care o descarcă alții: face doar un build de verificare, semnat cu o cheie temporară, păstrat ca artifact. Release-ul de test `apk` (link-ul fix) se publică doar la cerere. Versiunile stabile le publică workflow-ul nou „Lansare” (`release.yml`), la un tag `vX.Y.Z`: verifică versiunea și CHANGELOG-ul, construiește APK-ul semnat și publică Release-ul, cu suma SHA-256. Ultima versiune stabilă are mereu același link: `…/releases/latest/download/vot-verificabil.apk`.
- **Versiunea.** E una singură pentru tot proiectul, verificată în CI (`scripts/version.mjs`); `set X.Y.Z` o schimbă peste tot. `versionCode` (numărul după care Android decide dacă un APK e o actualizare) se calculează din ea: MAJOR·1.000.000 + MINOR·1.000 + PATCH (`app.config.js`). Înainte era mereu 1.
- **Antetele de securitate ale site-ului.** Le trimit nginx (`apps/web/nginx.conf`) și Caddy (`infra/Caddyfile`), cu aceleași valori (verificat de un test):
  - **Content-Security-Policy**: browserul încarcă doar scripturi, stiluri, fonturi și imagini de pe același server și refuză orice script scris direct în pagină. Așa, chiar dacă cineva ar reuși să strecoare text în pagină, nu l-ar putea rula. Singurul script din `index.html` (tema) a devenit fișierul `public/tema.js`;
  - **`frame-ancestors 'none'`** și **X-Frame-Options: DENY**: nicio altă pagină nu poate încadra site-ul. Altfel, un site rău-intenționat l-ar putea pune într-un cadru invizibil și păcăli un membru al comisiei să apese „Închide votul” (clickjacking);
  - **HSTS** (browserul ține minte să folosească doar HTTPS), X-Content-Type-Options, Referrer-Policy, Permissions-Policy (fără cameră, microfon, locație) și Cross-Origin-Opener-Policy. Verificat în Chrome: pagina principală, verificarea publică pe 16 Web Workers și panoul comisiei merg fără nicio încălcare a politicii.
- **Docker Compose ca în producție.** Doar Caddy are porturi publice (80 și 443); urna, autoritatea de înregistrare și site-ul se văd doar în rețeaua internă, deci HTTPS-ul nu se mai poate ocoli prin portul 3000 sau 8080. PKI-ul de test e oprit. În producție, serverul refuză să pornească dacă i se cere PKI-ul de test sau dacă găsește CSCA-ul de test în `CSCA_DIR` (de exemplu într-un volum rămas de la un demo), fără `ALLOW_TEST_PKI=true` pus explicit. Pentru dezvoltare și demo: `docker-compose.dev.yml`, cu porturile directe și cipurile de test (10.5). Verificat cu tot sistemul pornit în Docker: antetele apar pe site și pe API, portul 3000 e închis, se încarcă doar cele 7 certificate CSCA ale României, iar ambele refuzuri opresc serverul cu mesajul lor.
- **Licențele.** Proiectul e sub licența MIT (`LICENSE`). `THIRD_PARTY_LICENSES.md` listează componentele altor autori, cu notele de copyright și textele integrale: JMRTD și SCUBA (GNU LGPL 2.1 sau ulterioară, verificat în sursele lor), Bouncy Castle (licența lui, de tip MIT), ML Kit (termenii Google), fonturile Atkinson Hyperlegible (SIL OFL 1.1) și pachetele npm. Fișierul e generat de `scripts/third-party-licenses.mjs`, iar CI-ul verifică să fie la zi. La aplicația mobilă, lista conține exact pachetele din bundle (68), citite din harta sursă a unui `expo export`, nu și uneltele de build care nu ajung pe telefon. Licențele se văd și în aplicație (Profil → Licențe) și pe site (Despre → Licențe).
- **`CHANGELOG.md`**, în formatul Keep a Changelog: Release-ul unei versiuni își ia notele din el.

Testele: de la 242 la **247** (server 73: PKI-ul de test refuzat în producție, 2; site 28: antetele de securitate, 3).

## 9.61 Versiunea 1.0, partea a doua: protocolul 2, cheile trustees fără comenzi, jurnalul cu lanț, marca de timp, datele personale

Faza a doua a întărit criptografia și verificabilitatea. Fiecare scrutin își știe acum **versiunea protocolului** (`elections.protocol_version`): 1 pentru scrutinele create înainte, verificate în continuare după regulile lor, și 2 pentru cele noi, care primesc tot ce urmează.

- **Angajamentele cheilor trustees (A4 din auditul criptografic).** Până acum, ultimul trustee vedea cheile celorlalți înainte s-o aleagă pe a lui și putea încerca multe chei, păstrând-o pe cea care dă o cheie comună Y „convenabilă”. Acum fiecare trustee publică întâi un **angajament**: amprenta SHA-256 a cheii lui și a dovezii (un fel de plic sigilat). Cheia o trimite abia după ce și-au publicat toți angajamentele, iar serverul o acceptă doar dacă se potrivește cu plicul. Verificatorul public reface fiecare angajament și se uită în jurnal că toate plicurile au sosit înaintea primei chei. Ruta nouă: `POST /elections/:id/trustees/commit`.
- **Fișierul de cheie al trustee-ului, versiunea 3 (A5).** Cheia secretă era criptată, dar restul fișierului (scrutinul, trustee-ul, cheia publică) se putea schimba fără să se observe. Acum toate aceste date intră în criptare ca **date asociate autentificate** (AAD): AES-GCM le include în eticheta lui de autentificare, deci o schimbare oricât de mică face decriptarea să pice. Formatul e comun CLI-ului și panoului (`packages/api/src/trustee/keyfile.ts`); fișierele vechi se citesc în continuare.
- **Cheile trustees fără comenzi.** În CLI, `keygen` publică angajamentul, așteaptă angajamentele celorlalți și trimite singur cheia; cu `--no-wait`, cheia se trimite mai târziu, cu `reveal`. În panoul comisiei, **„Mod rapid”** (în cardul cu token-urile) face totul dintr-un clic, în browser: generează cheile tuturor trustees, publică angajamentele, apoi cheile (și, la t-din-n, părțile și confirmările) și descarcă un singur fișier cu cheile și token-urile, criptat cu o parolă. La închidere, **„Decriptare automată”** primește fișierul și parola și, pentru fiecare trustee, verifică întâi tot registrul, apoi trimite decriptarea parțială. De ce în browser și nu pe server: un server care ar genera toate cheile ar putea decripta orice vot. Pagina spune deschis și limita modului rapid: cine are fișierul și parola are toate cheile, deci separarea dintre trustees dispare. Ceremonia distribuită, cu CLI-ul, rămâne pentru alegerile unde contează.
- **Jurnalul de audit cu lanț de hash-uri** (migrarea 013). Jurnalul era singura tabelă importantă care se putea modifica. Acum e append-only, ca registrul, și fiecare intrare conține hash-ul celei dinainte. Hash-ul îl calculează chiar baza de date, într-un trigger, deci nici o comandă SQL directă nu-l poate ocoli. Codificarea e aceeași ca în restul protocolului: fiecare parte cu lungimea ei în față, ca „ab|c” și „a|bc” să nu dea același rezultat. Jurnalul e public în pachetul de audit, iar verificatorul are un pas nou pentru el.
- **Marca de timp RFC 3161 pe registru** (migrarea 014). La închiderea votului, serverul trimite amprenta registrului de atunci unei **autorități de marcare a timpului** (implicit FreeTSA, `TSA_URL`; `off` o oprește). Autoritatea răspunde cu o semnătură: „am văzut această amprentă la ora X”. Dacă nu răspunde, închiderea merge oricum, iar marca se cere din nou la fiecare minut. Verificatorul (site, `evoting-verify`, `evoting-trustee`) reface amprenta din registrul publicat și verifică semnătura până la certificatul rădăcină al FreeTSA, inclus în proiect (`--tsa-ca` adaugă altele). Așa, nici administratorul serverului nu mai poate rescrie registrul de la închidere fără să se vadă. Testele folosesc o autoritate de test pornită local, plus un răspuns real al FreeTSA, păstrat ca fișier.
- **Auditul Benaloh pe alt dispozitiv** (migrarea 015). Verificarea făcută chiar de telefonul auditat nu ajunge: un telefon compromis ar putea minți și acolo. Acum aplicația are „Verifică pe alt dispozitiv”: publică buletinul auditat (care oricum nu se mai trimite la vot) sub un cod scurt, de forma ABCD-EFGH. Pe un calculator, pagina „Audit buletin” a site-ului ia buletinul după cod și reface criptarea. Serverul verifică doar forma, ca un buletin criptat greșit să rămână vizibil. Rutele: `POST /elections/:id/audited-ballots` și `GET /elections/:id/audited-ballots/:cod`.
- **Pseudonimul CNP diferit la fiecare scrutin.** Amprenta HMAC(k, CNP) era aceeași la toate scrutinele, deci cine vedea baza putea urmări o persoană de la un scrutin la altul. La protocolul 2, amprenta e HMAC(k, scrutin și CNP), diferită la fiecare scrutin.
- **Ștergerea datelor de identitate (GDPR)** (migrarea 016). După rezultat (sau anulare) și după perioada de contestații (`PURGE_AFTER_HOURS`, implicit 72 de ore), comisia șterge definitiv lista de eligibili și legătura persoană–credential: din panou (cardul „Datele personale (GDPR)”, cu ID-ul scrutinului scris de mână și o bifă) sau cu `npm run purge -w @evoting/backend -- --election ID --confirm ID`. Registrul, dovezile, rezultatul, jurnalul și marca de timp rămân, deci verificarea publică dă același rezultat. Trigger-ele opresc orice amprentă pusă înapoi și orice anulare a ștergerii. După ștergere, „Cine a votat electronic” nu mai poate fi aflat.
- **Verificatorul public are opt pași** (doi noi: marca de timp și jurnalul). Verdictul „rezultatul nu e publicat încă” se ia acum doar din pasul decriptării: o marcă de timp lipsă nu mai schimbă verdictul.

Testele: de la 247 la **279** (criptografie 84, API 61, server 81, dintre care 57 pe PostgreSQL, site 30, aplicația mobilă 23). Noi: protocolul 2 în verificator (8), fișierul de cheie și ceremonia cap-coadă (5), marca de timp (5), buletinele auditate (2), datele personale (2 în API, 3 pe server), marca, jurnalul și buletinele auditate pe PostgreSQL (5), codul de audit și modul rapid din panou (2).

## 9.62 Versiunea 1.0, partea a treia: comisia cu sesiuni și confirmare dublă, revocarea certificatelor, cipul care semnează provocarea serverului, exportul rezultatelor

Faza a treia a întărit panoul comisiei și verificarea cărții de identitate.

- **Sesiunile comisiei** (migrarea 017). Până acum, token-ul unui membru (sau `ADMIN_TOKEN`) însoțea fiecare cerere și stătea în browser cât era deschis tab-ul. Dacă scăpa (un calculator lăsat deschis, o extensie de browser), funcționa la nesfârșit. Acum token-ul membrului se dă **o singură dată**, la intrare (`POST /admin/login`), în schimbul unui **token de sesiune** (`cs_…`). Serverul păstrează doar amprenta SHA-256 a sesiunii. Sesiunea expiră după 30 de minute fără activitate (`ADMIN_SESSION_MINUTES`) și oricum după 12 ore, se închide la „Ieșire” (`POST /admin/logout`) și la revocarea membrului. Rutele comisiei nu mai primesc token-ul membrului, ci doar sesiunea. CLI-urile, simulatorul și testele intră singure, cu `adminCredential`, și reintră când sesiunea expiră.
- **Confirmarea dublă**, principiul „celor patru ochi” (migrarea 017). Închiderea votului, anularea scrutinului și ștergerea datelor de identitate sunt ireversibile, deci un singur membru (sau un token furat) nu le mai poate face. Un membru le **cere** din panou („Da, cere închiderea”, „Da, cere anularea”, „Cere ștergerea definitivă a datelor personale”), iar **alt membru**, cu altă identitate, le aprobă în cardul „Confirmarea dublă”. Cererea se verifică imediat (de exemplu un motiv de anulare prea scurt e refuzat de la început), expiră după 30 de minute, poate fi respinsă de alt membru sau retrasă de cel care a cerut. În jurnal apar cererea, aprobarea (sau respingerea) și acțiunea, cu numele amândurora („cerută de Administrator, aprobată de Maria Pop”). Baza de date însăși refuză o aprobare a celui care a cerut (`CHECK`), iar două aprobări simultane execută acțiunea o singură dată. Confirmarea dublă e pornită implicit (`DUAL_CONTROL`); în producție serverul refuză s-o oprească, iar rutele directe (`/close`, `/cancel`, `/purge`) răspund 409. Pe serverul integrat (modul demonstrativ, o singură persoană) e oprită. Închiderea automată, la ora stabilită dinainte, nu cere aprobare. Verificat în Chrome, cu serverul real, pe o bază de unică folosință: administratorul a cerut închiderea, Maria Pop a aprobat-o din alt tab, iar după „Ieșire” sesiunea veche a primit 401.
- **Listele de revocare (CRL) în Passive Authentication.** Un stat își poate retrage încrederea într-un certificat Document Signer înainte să expire (cheie compromisă, scoasă din uz) și publică asta într-o listă de revocare, semnată de CSCA-ul lui. Serverul încarcă acum CRL-urile din `apps/backend/crl/` și din `CRL_DIR` și le păstrează doar pe cele semnate de un CSCA de încredere (cu același nume de emitent). Un cip semnat de un DSC revocat e respins **explicit**, cu codul `PA_DSC_REVOKED` și un mesaj cu seria certificatului și data revocării (`PA_CSCA_REVOKED` pentru un CSCA revocat); aplicația îl spune pe înțeles: „statul a revocat certificatul cu care i-a semnat cipul”. Fără CRL, cipul e acceptat ca înainte, iar jurnalul notează `crl: lipsă` (`vechi` pentru un CRL expirat); cu `CRL_REQUIRED=true` e refuzat (`PA_CRL_MISSING`). Comanda `npm run crl -w @evoting/backend` ia adresele din certificatele CSCA (extensia CRL Distribution Points) și descarcă listele, cu **cache**: nu reia o listă încă valabilă (decât cu `--force`), nu acceptă una mai veche decât cea din cache (altfel cineva ar putea „șterge” o revocare servind o listă veche) și, dacă serverul statului nu răspunde, o păstrează pe cea veche. Serverul pornit le recitește la fiecare oră. Toate cele 7 certificate CSCA ale României au aceeași adresă, `http://www.pasapoarte.mai.gov.ro/csca/certificate/cacrl.crl`; pe 17 decembrie 2026 ea răspundea cu 502, deci comanda trebuie rulată din nou când merge (`apps/backend/crl/README.md`).
- **Active Authentication cu provocarea serverului** (limita A8 din auditul criptografic, migrarea 018). Până acum, cipul semna 8 octeți aleși de telefon, o singură dată, la crearea profilului; serverul verifica semnătura la fiecare înscriere, dar o semnătură veche, înregistrată de pe cipul original, putea fi refolosită de o copie a datelor. Acum, la scrutinele **„doar NFC”**, telefonul cere serverului o provocare (`POST /elections/:id/register/nfc/challenge`): 8 octeți aleatori, legați de scrutin, **de unică folosință**, valabili 5 minute. Aplicația citește din nou cipul (ecranul „Confirmă cu cipul”; CAN-ul e păstrat criptat în profil de la prima citire, iar la profilurile vechi se cere o dată), cipul semnează provocarea (`INTERNAL AUTHENTICATE`, JMRTD `doAA`, în modulul Kotlin: `readDocument(can, challenge)`), iar serverul verifică semnătura cu cheia din DG15, al cărui hash e semnat de stat în SOD. Rezultatul e `active-authentication-server`. O provocare refolosită, expirată, a altui scrutin sau alta decât cea semnată e refuzată (`AA_CHALLENGE_INVALID`), la fel o semnătură greșită (`AA_INVALID`). Comisia alege, în formular, politica scrutinului: **„Dacă e disponibilă”** (implicit: cipurile cu DG15 trebuie să semneze provocarea, celelalte rămân acceptate) sau **„Obligatorie”** (documentele fără DG15 sunt refuzate, `AA_UNSUPPORTED`). Politica apare pe pagina publică și în procesul-verbal. DG15 lipsă se vede explicit în „Detalii tehnice despre cip”, iar la un scrutin cu politica „Obligatorie” aplicația spune de la început că înscrierea se poate face doar la secție. La scrutinele cu OCR rămân dovezile de la citirea profilului.
- **`/health` cu versiunile.** Răspunsul are acum `protocolVersion` (2), `minAppVersion` (`MIN_APP_VERSION`, implicit 1.0.0) și `serverVersion` (din `package.json`), și în răspunsul 503. Aplicația le va folosi ca să ceară actualizarea (faza a patra). Versiunea proiectului e și o constantă în `@evoting/api` (`VERSION`), ținută la zi de `scripts/version.mjs`.
- **„Export rezultate”** în panoul comisiei, după numărare: **CSV** (pentru un program de calcul tabelar: întâi metadatele, apoi câte un rând pe opțiune, cu voturile și procentul; BOM și CRLF, ca Excel să recunoască diacriticele) și **JSON** (`evoting-result/v1`). Ambele conțin metadatele scrutinului (intervalul, protocolul, „doar NFC” și politica Active Authentication, cvorumul și dacă a fost atins, pragul, participarea), opțiunile cu voturile și procentele, hash-ul registrului și marca de timp, dacă există. Totul vine din pachetul de audit, deci dintr-un singur instantaneu, și nu conține nimic despre alegători.

Testele: de la 279 la **302** (criptografie 84, API 66, server 97, dintre care 66 pe PostgreSQL, site 31, aplicația mobilă 24). Noi: sesiunile și confirmarea dublă (3 pe PostgreSQL), CRL-urile (6 fără bază, plus DSC-ul revocat refuzat prin HTTP), Active Authentication cu provocarea serverului (5 pe PostgreSQL, 1 pe serverul integrat, 1 în aplicație), exportul și `/health` (3 în API, 1 pe PostgreSQL, 1 fără bază, 1 pe site).

## 9.63 Versiunea 1.0, partea a patra: aplicația și site-ul

Faza a patra a lucrat pe telefon și pe site: datele alegătorului, cheile, verificarea de la final, rețeaua care cade, actualizările și erorile neprevăzute.

- **„Șterge profilul” chiar șterge tot.** Înainte, ștergerea lua profilul și voturile de pe serverul curent; datele de pe alt server folosit mai devreme, datele serverului integrat și amintirile programate rămâneau. Acum aplicația ține un **registru al serverelor folosite** (o cheie nouă în SecureStore, completată la pornire), iar ștergerea (`src/lib/wipe.ts`) ia, pentru toate serverele: profilul (CNP-ul, datele de pe cip, CAN-ul), cheile de vot, înscrierile și chitanțele, apoi blocarea, tema, serverul ales, registrul, datele serverului integrat, seiful cheilor și toate amintirile; aplicația repornește de la „Bun venit”. Toate cheile din SecureStore sunt acum într-un singur loc (`src/lib/keys.ts`), ca nimic să nu scape.
- **Cheile de vot legate de deblocarea telefonului.** Cu blocarea pornită, cheia secretă de vot a fiecărui scrutin se păstrează în plus **sigilată** cu o cheie din Android Keystore (modulul Kotlin nou `EvotingSecurity`, în modulul local al NFC-ului, fără biblioteci native terțe): o pereche RSA-2048 a cărei parte privată nu iese din hardware și se poate folosi doar la **120 de secunde după deblocare** cu amprentă puternică sau PIN (`setUserAuthenticationRequired`), fără să se invalideze când adaugi o amprentă (`setInvalidatedByBiometricEnrollment(false)`). Sigilarea folosește cheia publică, deci nu cere deblocare (înscrierea merge ca înainte); deschiderea o cere, la vot, o singură dată. Dacă blocarea ecranului telefonului e scoasă, Android invalidează cheia: aplicația spune asta clar și propune o înscriere nouă (înlocuiește cheia veche dacă n-ai votat). La oprirea blocării, cheile se deschid cu o singură deblocare și seiful dispare.
- **FLAG_SECURE pe ecranele sensibile**: profilul, crearea profilului (CNP-ul, CAN-ul), înscrierea cu cipul, votul, confirmarea, chitanțele și verificarea nu apar în capturi de ecran, în înregistrări și nici în miniatura din lista aplicațiilor recente. Se pornește când ecranul ajunge în față și se oprește după ultimul ecran care l-a cerut.
- **Verificarea finală automată.** Când un scrutin la care ai votat de pe telefon devine numărat (la pornire, la tragerea listei în jos, la revenirea în prim-plan), aplicația verifică singură chitanța în registrul închis și rulează **verificatorul public pe tot scrutinul** (fără marca de timp, verificată pe site și în CLI). Pe pagina scrutinului apare **„Votul tău a fost numărat”**, cu „Vezi detaliile”; rezultatul rămâne în sesiune (`finalCheck` în `@evoting/api`). Dacă votul a fost înlocuit la revot sau verificarea găsește o problemă, aplicația o spune.
- **Timeout și „Reîncearcă”.** Clientul HTTP abandonează o cerere fără răspuns după 30 de secunde (`timeoutMs`, codul `TIMEOUT`), deci aplicația nu mai rămâne la nesfârșit în „Se trimite…”. Dacă trimiterea votului eșuează, aplicația spune că nu se știe dacă votul a ajuns și arată **„Reîncearcă”**, care verifică întâi, idempotent, dacă votul e deja în registru (după credential) și îl trimite din nou doar dacă nu e.
- **„Actualizează aplicația”.** La pornire și la revenirea în prim-plan, aplicația întreabă serverul instituției (`/health`, 9.62). Dacă versiunea ei e sub `minAppVersion` sau serverul folosește un protocol pe care ea nu-l cunoaște, arată doar ecranul de actualizare, cu legătura spre ultimul APK stabil (`…/releases/latest/download/vot-verificabil.apk`).
- **Site: ErrorBoundary.** O eroare neprevăzută la randare nu mai lasă pagina albă: apare „A apărut o eroare neașteptată”, cu mesajul și „Reîncarcă”, la rădăcină și pe fiecare pagină (bara de sus rămâne, iar la navigare eroarea dispare, fără ca panoul comisiei să se reîncarce).
- **„Confidențialitate”**, același text în aplicație (Profil → Despre) și pe site (subsolul nou): ce se citește din buletin, ce rămâne pe telefon, ce primește serverul, pseudonimul HMAC(k, scrutin ‖ CNP), criptarea votului, cât timp se păstrează datele și cum se șterg (`PRIVACY_SECTIONS` în `@evoting/api`).
- **„Măsurători”** a trecut într-o secțiune separată din Profil, „Pentru specialiști”.
- **R8 în build-ul release** (pluginul `plugins/with-r8.js`): codul e micșorat (minify), iar resursele nefolosite sunt scoase (shrinkResources); regulile care păstrează codul folosit prin reflecție sunt adăugate în `proguard-rules.pro` și explicate pe rând (modulele aplicației, Expo, React Native, JMRTD, SCUBA, Bouncy Castle, ML Kit, JSON). Dimensiunea APK-ului apare în rezumatul fiecărui build: de la 67.634.632 de octeți (64,5 MiB) la **56.785.086 (54,2 MiB)**, cu 16% mai puțin. Verificat pe GitHub: APK-ul release cu R8 se construiește, pornește pe emulator și arată ecranul „Bun venit”, fără nicio închidere; NFC-ul, camera și seiful se încearcă pe telefon (10.8).

Testele: de la 302 la **318** (criptografie 84, API 71, server 97, dintre care 66 pe PostgreSQL, site 33, aplicația mobilă 33). Noi: timeout-ul clientului HTTP (2), verificarea finală (1), versiunile și compatibilitatea (2) în API; ștergerea pe toate serverele (1), seiful și FLAG_SECURE (4), verificarea finală automată (1), răspunsul pierdut și „Reîncearcă” (1), actualizarea (1) și „Confidențialitate” (1) în aplicație; „Confidențialitate” și ErrorBoundary (2) pe site.

## 9.64 Versiunea 1.0, partea a cincea: specificația și verificatorul independent

Până acum, verificabilitatea depindea de un singur verificator, scris de aceeași mână ca restul codului. O greșeală comună (de exemplu o dovadă verificată greșit atât la server, cât și la verificator, pentru că folosesc aceeași funcție) ar fi trecut neobservată. Faza a cincea a scris protocolul pe hârtie și l-a reimplementat separat, în alt limbaj.

- **Specificația**, `docs/SPECIFICATIE.md`: un document de sine stătător, din care cineva poate scrie un verificator fără să citească codul. Conține: codificarea scalarilor (32 de octeți little-endian, sub q) și a punctelor (ristretto255, cu formulele din RFC 9496 în anexă); JSON-ul canonic (cheile sortate după unitățile UTF-16, ca în JavaScript, nu după punctele de cod Unicode, o capcană reală pentru alt limbaj); codificarea cu lungimi (LP) și `hashToScalar` (lungimile în unități UTF-16); Ed25519 strict, exact ca în `@noble/curves` (codificări canonice, S < L, cheia nu de ordin mic, ecuația cu cofactor); fiecare dovadă cu domeniul, contextul și ordinea elementelor din hash (disjunctiva 0/1 nu are G în hash, celelalte da); buletinul, semnătura și hash-ul lui; registrul, revotul și buletinul vechi repus; cheile trustees și angajamentele (A4); DKG-ul t-din-n cu măștile, contestațiile, cheile de verificare și Lagrange; numărarea; mesajele semnate și pseudonimul CNP; jurnalul cu lanț; marca de timp RFC 3161 (ce se verifică, pas cu pas); pachetul de audit (JSON și fluxul NDJSON); regulile exacte ale celor opt pași ai verificatorului; auditul Benaloh; fișierul de cheie v3.
- **Vectorii de test**, `docs/test-vectors.json`, generați de `scripts/test-vectors.mjs` din implementarea reală. Determinist: scalarii și cheile sunt fixe, iar aleatorul de care au nevoie dovezile e înlocuit, doar în script, cu un generator determinist (SHA-512 pe un contor), deci fișierul iese identic la fiecare rulare. Au: vectorii oficiali din RFC 9496 (anexa A) și RFC 8032 (secțiunea 7.1), verificați întâi față de `@noble/curves`; cazuri refuzate de Ed25519 strict; JSON canonic, LP, `hashToScalar`; ElGamal și fiecare dovadă, cu câte o variantă stricată; un buletin cu un scrutin și unul cu două; registrul și jurnalul; DKG; un fișier de cheie criptat; două mărci de timp (una reală, de la FreeTSA, și una a autorității de test); **două scrutine complete** (două scrutine pe buletin cu revot; prag 2 din 3) și **28 de variante modificate** (un criptotext schimbat, ordinea schimbată, un buletin vechi repus, un rezultat fals, o decriptare falsă, un angajament greșit, o cheie dezvăluită prea devreme în jurnal, o marcă pentru alt registru etc.), fiecare cu starea așteptată a celor opt pași, luată chiar din verificatorul public. CI-ul îi reface și îi compară (`node scripts/test-vectors.mjs --check`).
- **Verificatorul independent, în Python** (`tools/verifier-python/`), scris doar după specificație: ristretto255 și Ed25519 de la zero, toată logica protocolului cu biblioteca standard, iar `cryptography` și `asn1crypto` doar pentru CMS și certificatele mărcii de timp. Aceiași opt pași, un raport lizibil (și `--json`), coduri de ieșire 0 (trece), 1 (pică), 2 (date nevalide sau incomplete), `--head`, `--tsa-ca`, `--require-timestamp`, descărcarea directă de pe server și `audit-ballot` (Benaloh). Trece pe toți vectorii (39 de teste unittest), iar la cele 30 de scrutine din vectori dă exact aceeași stare, pas cu pas, ca verificatorul în TypeScript.
- **Testul cap-coadă în CI** (`apps/backend/test/python-verifier.e2e.test.ts`): un scrutin complet pe serverul real și pe PostgreSQL (ceremonia automată din panou, prag 2 din 3, patru alegători, unul revotează, un buletin auditat Benaloh, închiderea cu marca autorității de timp de test, decriptarea a doi trustees cu fișierele din pachetul ceremoniei, ștergerea datelor de identitate), apoi verificatorul în Python pe pachetul exportat: trece, cu marca verificată până la rădăcina de test (exit 0); descărcat direct de pe server, la fel; cu un criptotext înlocuit sau cu un rezultat falsificat, pică (exit 1); fără rădăcina autorității de test, pică (marca nu e de încredere); pe un fișier care nu e pachet de audit, exit 2; buletinul auditat, luat după cod, trece. Job-ul de CI instalează Python 3.12 și cele două pachete.
- **Ce a găsit verificatorul la scriere** (secțiunea 4 din `docs/AUDIT-CRIPTOGRAFIC.md`): nicio greșeală în protocol, dar trei lucruri mai mici, reparate: certificatele autorității de timp de test aveau numele codificat ne-DER (toate atributele într-un singur SET neordonat), pe care `cryptography` le refuză; pkijs scrie `eContent` ca OCTET STRING construit, valid în CMS, dar neacceptat de clasele standard din `asn1crypto` (specificația cere acum ambele forme); funcția care pregătea octeții pentru WebCrypto nu copia corect un `Buffer` din Node.
- **Auditul criptografic** (A8) are acum toate detaliile provocării serverului la scrutinele „doar NFC”: condiția DG15, cele două politici, codurile `AA_*`, fișierele și testele.

Testele: de la 318 la **319** în JavaScript (serverul are 98, dintre care 67 pe PostgreSQL: testul cap-coadă cu verificatorul în Python), plus **39 de teste Python** ale verificatorului independent.

## 9.65 Versiunea 1.0.0: verificarea finală

Faza a șasea a rulat tot, a încercat sistemul cap-coadă ca un utilizator și a trecut CHANGELOG-ul la **`## [1.0.0] - 2026-12-18`**.

**Ce s-a rulat:**

- toate testele: criptografie, API, server pe PostgreSQL (cu Docker), site, aplicația mobilă (și tipurile ei), verificatorul în Python;
- lint, formatarea, build-ul (și al site-ului), tipurile, licențele, versiunea (`version.mjs check --tag v1.0.0`, ca workflow-ul „Lansare”), CHANGELOG-ul, vectorii de test;
- `docker compose config` pe ambele fișiere: în producție doar Caddy publică porturi (80, 443), în varianta de dezvoltare se adaugă 3000 și 8080;
- `caddy validate` (cu `localhost` și cu un domeniu real) și `nginx -t` pe șablonul site-ului (API pe același server și pe altul), în containerele `caddy:2-alpine` și `nginx:1.27-alpine`;
- `actionlint` pe workflow-uri: nicio eroare, doar două observații informative (`ls` pe directorul `build-tools`, corect acolo).

**Cap-coadă, pe serverul real, cu o bază de unică folosință și marca de timp de la FreeTSA (prin internet):**

- **Simulatorul**, cu 40 de alegători (11 cu cipuri NFC de test). Rezultatul publicat e exact cel simulat.
- **Panoul comisiei, în Chrome:** intrarea cu sesiune, un scrutin nou cu vot alb, revot și prag 2 din 3, ceremonia automată („Mod rapid”: angajamente, chei, părți confirmate de toți trei, fișierul de chei criptat), deschiderea (refuzată corect cu lista de eligibili goală), cinci voturi, un buletin auditat verificat pe site după cod (scris cu litere mici și cratimă), închiderea și „Decriptare automată” din fișierul de chei (doi trustees, combinați prin Lagrange).
- **Același verdict de trei ori:** pe ambele scrutine, verificarea publică din browser (pe 16 Web Workers), verificatorul în Node și cel independent în Python trec toți pașii, inclusiv marca FreeTSA verificată până la rădăcina ei. Auditul Benaloh trece și în Python.

**Ce a găsit și s-a reparat:**

1. **`RATE_LIMIT=off` nu oprea limita strictă.** În @nestjs/throttler, `skipIf`-ul unei trepte îl înlocuiește pe cel global, deci treapta strictă (30 de cereri pe minut pe rută) rămânea pornită, iar simulatorul se oprea cu 429 la a 31-a înregistrare. Acum fiecare treaptă ține cont de setare (`common/throttle.ts`), cu un test nou.
2. **Marca de timp și ceasurile.** Ceasul calculatorului era cu ~1 s înainte, iar votul s-a închis imediat după ultimul buletin. Ora semnată de FreeTSA (exactă) a ieșit cu 0,4 s înaintea orei de primire a ultimului buletin, iar verificatorul pica pe un server cinstit. Ar fi apărut și în verificarea finală din aplicație, iar multe autorități rotunjesc la secundă. Acum ora mărcii poate fi cu cel mult 5 minute înaintea ultimului buletin (`TIMESTAMP_CLOCK_SKEW_MS`), la fel în TypeScript, în Python și în specificație (§16.3), cu câte un test. Ce garantează marca (registrul cu acest hash exista la ora ei) nu depinde de toleranță.
3. **Pachetul cu cheile ceremoniei** (`<ID>-chei-trustees.json`) e ignorat de git, ca fișierele de cheie ale CLI-ului.
4. **Pagina „Verificare publică”** arată și comanda verificatorului independent (`python -m evoting_verify --api … --election …`).
5. **Build-urile Android pe GitHub** păstrează dependențele Gradle în cache (`actions/cache`, pe `~/.gradle/caches/modules-2` și `~/.gradle/wrapper`) și reîncearcă descărcările de 6 ori. Un build al emulatorului picase după acceptarea PR #20 doar pentru că Gradle Plugin Portal nu a răspuns (pluginul `foojay-resolver-convention`). Nu s-a folosit `gradle/actions` v6, pentru că cache-ul lui e acum o componentă proprietară, cu termeni separați.

**Observat, dar nu e o eroare:** „Deschide votul” înainte de ora de deschidere pune scrutinul în starea „deschis” (înscrierea merge), dar votul începe tot la ora setată, cum arată și pagina („Votul începe pe …”) și cum cere testul `interval.e2e`.

**Cheile trustees, pe scurt:**

- **Modul rapid** (din panou): „Mod rapid: generează automat cheile tuturor trustees”, cu o parolă. Se descarcă fișierul cu toate cheile, criptat. După închidere: „Decriptare automată”, cu fișierul și parola.
- **Separat** (fiecare trustee pe calculatorul lui): `npx evoting-trustee keygen … --encrypt` (publică angajamentul și așteaptă, sau `--no-wait` urmat de `reveal`); la t-din-n, `share` și `confirm`; după închidere, `decrypt`.
- Fișierul modului rapid se poate decripta și din linia de comandă: `npx evoting-trustee decrypt --bundle <ID>-chei-trustees.json`.

**Pașii rămași pentru autor** (nu se pot face din cod):

1. Cheia de semnare a aplicației: `node scripts/generate-release-keystore.mjs`, apoi cele patru `gh secret set` afișate de script (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`). Directorul `~/.evoting-release` se păstrează cu o copie de siguranță (fără el, nicio actualizare nu se mai poate semna). Primul APK semnat cu cheia nouă cere o singură dezinstalare a aplicației vechi.
2. APK-ul release cu R8, pe telefon (Actions → Android APK → Run workflow → „publicare: test”). De încercat:
   - citirea cipului (PACE, DG15, Active Authentication cu provocarea serverului la un scrutin „doar NFC”);
   - camera;
   - blocarea cu amprentă și seiful cheilor (votul cu blocarea pornită, apoi oprirea ei);
   - FLAG_SECURE (captura de ecran pe ecranul de vot trebuie refuzată);
   - „Șterge profilul”.
3. `npm run crl -w @evoting/backend`, când serverul `pasapoarte.mai.gov.ro` răspunde (pe 17 decembrie dădea 502).
4. Tag-ul: `git tag v1.0.0 && git push origin v1.0.0`; workflow-ul „Lansare” publică Release-ul cu APK-ul semnat.

Testele: **321** în JavaScript (criptografie 85, API 71, server 99, dintre care 68 pe PostgreSQL, site 33, aplicația mobilă 33), plus **40** în Python.

## 9.66 A doua verificare în Chrome, după lansarea pregătită

Încă o trecere completă prin site, pe serverul real (bază de unică folosință, confirmarea dublă și limitarea de rată pornite, ca în producție, marca de timp de la FreeTSA), apoi prin modul demonstrativ.

**Ce s-a încercat în Chrome:**

- **Paginile publice:** prima pagină cu baza goală, „Cum funcționează” cu licențele, „Confidențialitate”, pagina 404.
- **Membrii comisiei:** Maria Pop (comisie) și Ion Observator (doar citire), cu token-urile afișate o singură dată. Observatorul vede tot, fără niciun buton de acțiune.
- **Un scrutin n-din-n** cu revot, creat din formular, cu ora de deschidere chiar acum:
  - modul rapid pentru chei, cu butonul dezactivat cât parolele diferă;
  - importul eligibililor lipiți în panou (6 adăugați, un duplicat, o linie invalidă, cu numărul ei);
  - cinci voturi, dintre care unul înlocuit la revot;
  - căutarea după cod, scris cu litere mari și spații.
- **Confirmarea dublă:**
  - închiderea votului, cerută de administrator și aprobată de Maria (cine cere nu poate aproba);
  - ștergerea datelor personale, cerută de Maria (cu ID-ul scris de mână și bifa) și aprobată de administrator.
- **Decriptarea automată:** o parolă greșită e refuzată cu un mesaj clar; cu cea corectă, rezultatul e exact cel așteptat (Florin 2, Gabriela 2, Elena 1, revotul socotit).
- **Exportul** CSV și JSON, lista „cine a votat electronic” (5 din 6) și procesul-verbal.
- **Verificarea publică** trece și după ștergerea datelor personale, inclusiv față de hash-ul publicat independent, în browser și în verificatorul în Python.
- **Aspectul:** tema (automată, luminoasă, întunecată, păstrată la reîncărcare) și lățimea unui telefon (390 px). Toate paginile încap, fără nimic ieșit în lateral.
- **Modul demonstrativ:** cele trei scrutine de exemplu, fără erori în consolă.

Fișierele descărcate (exportul și cele două fișiere de chei) au fost verificate și separat:

- CSV-ul (cu BOM și CRLF, pentru Excel) și JSON-ul sunt coerente între ele și nu conțin nimic despre alegători;
- fiecare fișier de chei se deschide cu parola, atât în codul aplicației, cât și independent, în Python. Cheia secretă dă exact cheia publică, iar dovada și angajamentul trec. O parolă greșită și metadatele schimbate sunt refuzate.

**Ce s-a reparat:**

1. **Un scrutin în configurare apărea ca „Verificarea a picat”**, doar pentru că trustees nu-și trimiseseră încă cheile. Un observator ar fi fost alarmat degeaba. Acum cheile (și, la t-din-n, împărțirile și confirmările) care lipsesc încă la un scrutin în configurare fac pasul „sărit”, nu „picat”. O cheie trimisă cu dovada greșită pică în continuare, iar după deschidere o cheie lipsă e o problemă. Regula e aceeași în TypeScript, în Python și în `SPECIFICATIE.md` §16.1, cu două variante noi în vectorii de test (acum 30).
2. **Acordul numeralelor în raportul verificatorului:** „40 de semnături valide”, „1 buletin înlocuit”, „24 de intrări”, în loc de „40 semnături”, „1 buletine înlocuite” și „24 intrări”. Corectat în ambele verificatoare, în verdictul site-ului, în procesul-verbal și în antetul CLI-ului. Frazele fără sens la zero („Toate cele 0 înregistrări sunt semnate”) nu mai apar.
3. **Căutarea după cod, la revot:** pentru un buletin înlocuit, site-ul spunea doar că „e în registru”. Acum spune și că același alegător a votat din nou (cu numărul buletinului nou) și că la numărare intră doar ultimul.
4. **Procesul-verbal** are două rânduri noi: marca de timp de la închidere (completată după verificarea din pagină) și data ștergerii datelor personale.

Observat, fără schimbare: CSV-ul folosește virgula ca separator și punctul zecimal. Se deschide direct în LibreOffice, Google Sheets și Excel în engleză; în Excel cu setări românești, prin „Date → Din text/CSV”.

Testele: **323** în JavaScript (criptografie 86, API 71, server 99, dintre care 68 pe PostgreSQL, site 34, aplicația mobilă 33), plus **40** în Python.

---

# Partea 10. Cum pornești și folosești totul, pas cu pas

Comenzile sunt scrise pentru un terminal Bash (Git Bash pe Windows, sau Linux/macOS). Unde PowerShell are altă formă, e dată și aceea.

## 10.1 Ce instalezi o singură dată

1. **Node.js 22** (sau mai nou): de pe nodejs.org. Verifici cu `node -v`.
2. **Git**: de pe git-scm.com (pe Windows vine și cu Git Bash).
3. **Docker Desktop**: pentru baza de date de test și pentru sistemul complet. Pe Windows trebuie **pornit** (iconița cu balena) înainte de orice comandă `docker`.
4. Pentru telefon: un Android cu NFC, pe care instalezi APK-ul construit de GitHub (Partea 10.8). Nu e nevoie de Android Studio.
5. Opțional, pentru verificatorul independent: **Python 3.10+** (python.org), apoi `pip install -r tools/verifier-python/requirements.txt` (10.7.2).

**Secretele** (cheia HMAC, token-urile) se generează cu `openssl rand -hex 32` sau, dacă nu ai `openssl`, cu Node:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## 10.2 Prima rulare: instalare, build, teste

```bash
git clone <adresa-depozitului> && cd E-VOTING-Platform
npm install          # toate pachetele, fără aplicația mobilă
npm run build        # compilează pachetele, serverul, CLI-urile și site-ul
npm run lint         # linterul (0 erori)
npm run format:check # formatarea
npm test             # testele (cele de server sunt sărite fără baza de test)
```

Testele serverului au nevoie de un PostgreSQL de test. Cu Docker, o singură dată:

```bash
docker run -d --name evoting-test -p 5433:5432 -e POSTGRES_USER=evoting -e POSTGRES_PASSWORD=evoting -e POSTGRES_DB=evoting_test postgres:16-alpine
```

Apoi, la fiecare rulare (după ce pornești Docker Desktop și containerul, cu `docker start evoting-test`):

```bash
TEST_DATABASE_URL=postgres://evoting:evoting@localhost:5433/evoting_test npm test
```

```powershell
# PowerShell
$env:TEST_DATABASE_URL = "postgres://evoting:evoting@localhost:5433/evoting_test"; npm test
```

Rezultatul așteptat: **86 + 71 + 99 = 256 de teste** (criptografie, API, server) **plus 34 de teste ale site-ului** (Vitest), deci **290**, toate trecute; cele 33 ale aplicației mobile se rulează separat (`cd apps/mobile && npm test`). Testul cap-coadă al verificatorului în Python e sărit dacă nu găsește Python cu `cryptography` și `asn1crypto` (variabila `PYTHON` alege interpretorul). Vectorii de test și verificatorul în Python:

```bash
node scripts/test-vectors.mjs --check                          # vectorii corespund implementării
python -m unittest discover -s tools/verifier-python/tests     # 40 de teste
```
 Doar testele site-ului: `npm test -w @evoting/web` (după `npm run build:packages`). Atenție: testele **golesc** baza de test la fiecare rulare, deci nu folosi o bază cu date de păstrat (niciodată baza de pe Supabase).

## 10.3 Demonstrație fără server (serverul integrat)

Fără nicio configurare, site-ul și aplicația folosesc serverul integrat din `packages/api/src/mock/`: aceleași reguli și aceeași criptografie, cu datele păstrate în browser (`localStorage`) sau pe telefon (un fișier al aplicației). Are trei scrutine de demonstrație și butoane demonstrative care țin locul trustees și al alegătorilor. „Reîncepe demonstrația” (pe site în „Cum funcționează”, în aplicație în Profil → Server) generează scrutinele din nou, cu datele de azi.

```bash
npm run dev -w @evoting/web                        # site-ul: http://localhost:5173
# aplicația: APK-ul din Release-ul „apk” de pe GitHub (10.8)
```

Un scrutin complet în modul demonstrativ: pe site, **Comisie** → **Intră** (token-ul `demonstratie` e deja completat) → **Scrutin nou** → „Trustees își generează cheile” → importi câteva CNP-uri (sau folosești scrutinul deschis existent) → **Deschide votul** → „Votează 10 alegători de test” → **Închide votul** → „Trustees decriptează rezultatul” → pe pagina publică, **Verificare publică** → **Verifică tot**.

## 10.4 Cu serverul real, pe calculatorul tău

1. O bază PostgreSQL. Cel mai simplu, tot cu Docker:

   ```bash
   docker run -d --name evoting-db -p 5432:5432 -e POSTGRES_USER=evoting -e POSTGRES_PASSWORD=evoting -e POSTGRES_DB=evoting postgres:16-alpine
   ```

2. Configurarea serverului: copiezi `apps/backend/.env.example` în `apps/backend/.env` și completezi cel puțin `CNP_HMAC_KEY` și `ADMIN_TOKEN`.
3. Pornirea:

   ```bash
   npm run build -w @evoting/backend
   npm run test-pki -w @evoting/backend -- pki   # opțional: PKI de test pentru cipuri NFC simulate (CSCA_DIR=./pki/csca)
   npm run dev -w @evoting/backend               # aplică migrările și ascultă pe http://localhost:3000
   ```

4. Site-ul spre server: creezi `apps/web/.env.local` cu `VITE_API_URL=http://localhost:3000`, apoi `npm run dev -w @evoting/web`.

**Variabilele de mediu ale serverului:**

| Variabila | Obligatorie | Implicit | Ce face |
| --- | --- | --- | --- |
| `DATABASE_URL` | da | – | Adresa bazei PostgreSQL (locală sau Supabase). |
| `CNP_HMAC_KEY` | da | – | Cheia HMAC pentru CNP-uri, cel puțin 32 de octeți în hex. **Dacă o pierzi, lista de eligibili devine inutilizabilă.** |
| `ADMIN_TOKEN` | da | – | Token-ul „rădăcină” al comisiei, cel puțin 16 caractere. |
| `SESSION_SECRET` | **în producție** | generat la fiecare pornire (doar în dezvoltare) | Semnează sesiunile alegătorilor. Cu `NODE_ENV=production`, serverul nu pornește fără el (în afară de autoritatea de înregistrare). |
| `CSCA_DIR` | pentru NFC | – | Folderul cu certificatele CSCA de încredere. |
| `PORT` | nu | 3000 | Portul serverului. |
| `CORS_ORIGINS` | **în producție** | toate (doar în dezvoltare) | Site-urile care au voie să cheme API-ul din browser, separate prin virgulă. Cu `NODE_ENV=production`, serverul nu pornește fără ea. |
| `RATE_LIMIT` | nu | `on` | `off` doar pentru simulări de încărcare. |
| `SENSITIVE_RATE_LIMIT` | nu | 30 | Câte cereri pe minut au voie rutele sensibile, per IP. |
| `AUTO_CLOSE_INTERVAL_MS` | nu | 60000 | La câte milisecunde verifică serverul închiderea automată (0 = deloc). |
| `TRUST_PROXY` | în spatele unui proxy | 0 | Câte proxy-uri de încredere sunt în față (Caddy = 1). |
| `DATABASE_SSL` | nu | automat | `on`/`off` forțează SSL-ul spre bază; implicit e pornit pentru orice server care nu e local. |
| `DATABASE_CA` | recomandat cu Supabase | – | Certificatul CA al furnizorului (PEM); cu el, serverul verifică identitatea bazei de date. |
| `DATABASE_PASSWORD` | nu | – | Parola bazei, separat de adresă: înlocuiește parola din `DATABASE_URL`, fără codificarea caracterelor speciale. |
| `DATABASE_POOL_MAX` | nu | 20 | Câte conexiuni ține deschise serverul (1–100); 10 pe Supabase gratuit. |
| `NODE_ENV` | nu | – | `production` pornește avertismentele de configurare. |
| `ADMIN_SESSION_MINUTES` | nu | 30 | După câte minute fără activitate expiră sesiunea unui membru al comisiei (5–720; oricum cel mult 12 ore). |
| `DUAL_CONTROL` | nu | `on` | Confirmarea dublă: închiderea, anularea și ștergerea datelor cer doi membri. `off` doar în dezvoltare; în producție serverul refuză să pornească cu `off`. |
| `CRL_DIR` | nu | – | Directoare cu listele de revocare (CRL), despărțite prin virgulă, pe lângă `apps/backend/crl/`; `npm run crl` scrie în primul. |
| `CRL_REQUIRED` | nu | `false` | `true`: un cip al cărui emitent nu are un CRL valabil e refuzat (`PA_CRL_MISSING`). |
| `MIN_APP_VERSION` | nu | 1.0.0 | Cea mai veche versiune a aplicației mobile acceptată (o întoarce `/health`). |

## 10.5 Tot sistemul cu Docker Compose și HTTPS

```bash
cp .env.example .env
# completează în .env: CNP_HMAC_KEY, ADMIN_TOKEN, SESSION_SECRET, REGISTRAR_SECRET_KEY și REGISTRAR_PUBLIC_KEY
npm run build -w @evoting/backend && npm run registrar-key -w @evoting/backend   # afișează cele două chei ale autorității
docker compose up --build
```

Pornesc cinci containere: `db` (PostgreSQL), `backend` (urna, cu `BALLOT_WORKERS=auto`), `registrar` (autoritatea de înregistrare, cu cheia ei), `web` (nginx cu site-ul) și `proxy` (Caddy, care trimite rutele de înregistrare la `registrar` și restul la `backend`). Prima construire durează câteva minute.

`docker-compose.yml` e configurat **ca în producție**: doar Caddy are porturi publice (80 și 443), deci HTTPS-ul nu se poate ocoli, iar PKI-ul de test e oprit (cipurile simulate sunt refuzate). Pentru dezvoltare și demo se adaugă `docker-compose.dev.yml`:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```

Acesta deschide porturile directe și pornește PKI-ul de test. În producție (`NODE_ENV=production`), serverul refuză să pornească dacă i se cere PKI-ul de test sau dacă găsește CSCA-ul de test în `CSCA_DIR` (de exemplu într-un volum rămas de la un demo), fără `ALLOW_TEST_PKI=true` pus explicit, cum face fișierul de dezvoltare.

- Deschide **https://localhost**. Browserul va spune că certificatul nu e de încredere: e normal, Caddy a emis un certificat local doar pentru acest calculator. Alegi „Avansat” → „Continuă”. Site-ul e la `/`, API-ul la `/api`.
- Doar cu `docker-compose.dev.yml`, direct, fără Caddy: site-ul pe `http://localhost:8080`, API-ul pe `http://localhost:3000`. Site-ul cheamă totuși API-ul prin `https://localhost/api`, deci acceptă întâi certificatul pe `https://localhost`.
- Antetele de securitate (Content-Security-Policy, HSTS, X-Frame-Options și celelalte) le trimit Caddy și nginx; le vezi cu `curl -kI https://localhost`.
- Ca browserul să aibă încredere permanent în certificat (opțional): `docker compose cp proxy:/data/caddy/pki/authorities/local/root.crt caddy-root.crt`, apoi, pe Windows, dublu-click pe fișier → „Install Certificate” → „Local Machine” → „Trusted Root Certification Authorities”.
- Pentru un domeniu real: în `.env`, `SITE_ADDRESS=vot.exemplu.ro`, `PUBLIC_API_URL=https://vot.exemplu.ro/api`, `CORS_ORIGINS=https://vot.exemplu.ro`; în `infra/Caddyfile` scoți rândul `tls internal`. Caddy obține singur certificatul Let's Encrypt.
- Oprirea: `docker compose down` (datele rămân) sau `docker compose down -v` (șterge și datele).
- Comisia intră cu `ADMIN_TOKEN` din `.env`. Cu `docker-compose.dev.yml`, serverul generează singur un PKI de test pentru cipuri simulate.

## 10.6 Baza de date în Supabase

Așa a fost pusă baza proiectului pe 2 decembrie (9.25):

1. **Proiectul:** pe supabase.com → **New project**, cu o regiune apropiată (de exemplu eu-west-1, Irlanda, sau eu-central-1, Frankfurt). Parola bazei o păstrezi doar tu.
2. **Tabelele**, în una din două feluri:
   - **cu scriptul SQL:** în panoul Supabase, **SQL Editor** → **New query**, lipești tot fișierul `apps/backend/sql/schema.sql` → **Run** („Success. No rows returned”). În **Table Editor** apar cele 16 tabele (15 + `schema_migrations`);
   - **sau lași serverul să le creeze** la prima pornire (ori cu `npm run migrate -w @evoting/backend`).

   Rezultatul e identic (un test o dovedește), iar după script serverul nu mai aplică nimic („Schema e la zi”).
3. **Adresa:** butonul **Connect** → **Direct** → **Session pooler** (conexiunea directă merge doar prin IPv6). Adresa arată ca `postgresql://postgres.<ref>:[YOUR-DATABASE-PASSWORD]@aws-1-eu-west-1.pooler.supabase.com:5432/postgres`.
4. **`apps/backend/.env`** (nu se urcă pe GitHub):

   ```
   DATABASE_URL=postgresql://postgres.<ref>@aws-1-eu-west-1.pooler.supabase.com:5432/postgres
   DATABASE_PASSWORD=<parola bazei>
   DATABASE_SSL=on
   DATABASE_POOL_MAX=10
   CNP_HMAC_KEY=<openssl rand -hex 32>
   ADMIN_TOKEN=<openssl rand -hex 24>
   SESSION_SECRET=<openssl rand -hex 32>
   ```

   Parola stă separat, în `DATABASE_PASSWORD`, deci caracterele speciale din ea nu mai trebuie codificate în adresă. Dacă rămâne `[YOUR-DATABASE-PASSWORD]` în adresă, serverul spune exact asta. `DATABASE_POOL_MAX=10` ține serverul sub limita de conexiuni a planului gratuit. Pentru Docker Compose, aceleași rânduri merg în `.env` de la rădăcină.
5. **Pornirea:** `npm run build -w @evoting/backend && npm run dev -w @evoting/backend`. `http://localhost:3000/health` trebuie să răspundă `{"ok":true,"database":true,…}`.
6. **Opțional, certificatul:** `DATABASE_CA` cu certificatul CA descărcat din Supabase (Settings → Database → SSL Configuration), ca serverul să verifice identitatea bazei; altfel conexiunea e criptată, dar apare un avertisment la pornire.

**De reținut:** **cheia `CNP_HMAC_KEY` trebuie păstrată** cât timp baza există, altfel lista de eligibili nu mai poate fi folosită. **Nu rula niciodată testele pe Supabase**: ele golesc baza. Un proiect gratuit se pune în pauză după o săptămână fără activitate: `/health` răspunde atunci 503, iar proiectul se repornește din panou (**Restore**).

## 10.7 Un scrutin real, cu CLI-urile

Cu serverul pornit (10.4 sau 10.5):

1. **Comisia**, pe site: **Comisie** → token → **Scrutin nou**. Copiază comenzile trustees afișate o singură dată. Opțional, **Membri** → creează membri cu rol.
2. **Cheile trustees**, în una din două feluri:
   - **Mod rapid, fără nicio comandă** (o singură persoană ține toate cheile; potrivit pentru demonstrații): în cardul cu token-urile, **Mod rapid: generează automat cheile tuturor trustees** → o parolă de cel puțin 10 caractere, de două ori → **Generează cheile și descarcă fișierul**. Browserul generează cheile, publică angajamentele, apoi cheile, și descarcă `<ID>-chei-trustees.json`, criptat cu parola. Păstrează fișierul și parola până la numărare.
   - **Ceremonia distribuită** (fiecare trustee pe calculatorul lui, după `npm install && npm run build` în proiect):

   ```bash
   npx evoting-trustee keygen --api http://localhost:3000 --election <ID> --trustee <ID>-t1 --token <TOKEN> --encrypt
   npx evoting-trustee status --api http://localhost:3000 --election <ID>
   ```

   `keygen` publică întâi angajamentul cheii și așteaptă angajamentele celorlalți trustees (cel mult o oră, `--wait-minutes`), apoi trimite singur cheia. Cu `--no-wait` se oprește după angajament; cheia se trimite mai târziu cu `npx evoting-trustee reveal --key <ID>-t1.trustee-key.json --token <TOKEN>`.

   La un scrutin cu prag t-din-n, după ce toți au rulat `keygen`, fiecare rulează pe rând `share`, apoi, după ce toți au rulat `share`, `confirm`:

   ```bash
   npx evoting-trustee share   --key <ID>-t1.trustee-key.json --token <TOKEN>
   npx evoting-trustee confirm --key <ID>-t1.trustee-key.json --token <TOKEN>   # depune singur contestația dacă o parte e greșită
   ```

3. **Comisia** importă CSV-ul cu CNP-uri și apasă **Deschide votul** (în intervalul stabilit).
4. **Alegătorii** votează din aplicație (10.8). Pentru o încercare rapidă fără telefoane, simulatorul (10.9).
5. **Comisia** publică periodic hash-ul board-ului afișat în panou. La ora închiderii, serverul închide singur votul (sau comisia apasă **Închide votul**).
6. **Decriptarea.** După modul rapid: în panou, **Decriptare automată** → fișierul de chei și parola → **Verifică registrul și decriptează** (sau, din terminal, `npx evoting-trustee decrypt --bundle <ID>-chei-trustees.json`). După ceremonia distribuită, fiecare trustee:

   ```bash
   npx evoting-trustee decrypt --key <ID>-t1.trustee-key.json --token <TOKEN>   # cere parola dacă e criptat
   ```

   Înainte să decripteze, programul verifică tot registrul, inclusiv jurnalul și marca de timp de la închidere (`--tsa-ca <fișier.pem>` adaugă o autoritate de timp, pe lângă FreeTSA). La t-din-n ajung primii t trustees care decriptează; ceilalți nu mai au nimic de făcut.

7. **Oricine**:

   ```bash
   npx evoting-verify --api http://localhost:3000 --election <ID> --head <SEQ:HASH publicat>
   npx evoting-verify --api http://localhost:3000 --election <ID> --save arhiva.json   # păstrezi totul pentru verificare offline
   npx evoting-verify --bundle arhiva.json
   npx evoting-verify --bundle arhiva.json --workers 1      # pe un singur fir, pentru comparație (implicit: toate nucleele)
   ```

8. **Comisia** deschide **Proces-verbal** (pe pagina publică a scrutinului sau în panou), apasă „Rulează verificarea publică”, apoi „Tipărește / salvează PDF”, și îl semnează.
9. **După perioada de contestații** (`PURGE_AFTER_HOURS`, implicit 72 de ore după rezultat), comisia șterge datele personale: în panou, cardul **Datele personale (GDPR)** → ID-ul scrutinului și bifa → **Șterge definitiv datele personale** (sau `npm run purge -w @evoting/backend -- --election <ID> --confirm <ID>`). Verificarea publică trece la fel și după.

La pasul 1, comisia mai poate alege: **mai multe scrutine pe același buletin**, **revotul** („ultimul vot contează”), **cvorumul** și **pragul** de decriptare („oricare 2 din 3”). Dacă scrutinul cere identificare sigură, bifează **„Doar cu cartea electronică (NFC)”**: alegătorii se pot înregistra atunci doar citind cipul CEI cu telefonul (9.21).

Prin Caddy, adresa API-ului e `https://localhost/api`; cu certificatul local, Node cere încrederea în el, deci pentru CLI-uri e mai simplu `http://localhost:3000`.

## 10.7.1 Comenzi utile ale serverului

```bash
npm run backup -w @evoting/backend          # copia bazei (din DATABASE_URL), în apps/backend/backups/
npm run registrar-key -w @evoting/backend   # cheile autorității de înregistrare
npm run csca -w @evoting/backend -- --ml LISTA.ml --root RADACINA.cer --country RO --out csca   # certificatele CSCA (vezi apps/backend/csca/README.md)
npm run crl -w @evoting/backend             # listele de revocare ale CSCA-urilor, cu cache (vezi apps/backend/crl/README.md)
```

Cu Docker Compose, CRL-urile se descarcă în volumul autorității de înregistrare: `docker compose run --rm registrar node dist/src/nfc/crl-cli.js`.

Variabile noi în `apps/backend/.env`: `REGISTRAR_SECRET_KEY` (cheia autorității; fără ea, scrutinele noi nu au autoritate separată), `EVOTING_ROLE` (`all`, `registrar`, `ballot-box`), `REGISTRAR_PUBLIC_KEY` (doar la urnă), `BALLOT_WORKERS` (`auto` = toate nucleele mai puțin unul).

## 10.7.2 Verificatorul independent, în Python

Același scrutin, verificat a doua oară de un program scris separat, în alt limbaj, doar după `docs/SPECIFICATIE.md` (9.64):

```bash
pip install -r tools/verifier-python/requirements.txt
cd tools/verifier-python
python -m evoting_verify --api http://localhost:3000 --election <ID> --save arhiva.json   # de pe server
python -m evoting_verify --bundle arhiva.json                                            # din arhivă
python -m evoting_verify --bundle arhiva.json --head 120:3fa4… --json                    # față de hash-ul publicat, raport JSON
python -m evoting_verify audit-ballot --api http://localhost:3000 --election <ID> --code ABCD-EFGH
```

Codul de ieșire e 0 dacă trece tot, 1 dacă pică ceva și 2 dacă datele nu se pot verifica (fișierul lipsă, nu e JSON, nu e un pachet de audit, serverul nu răspunde). Marca de timp se verifică până la rădăcina FreeTSA; pentru altă autoritate (de exemplu cea de test), `--tsa-ca radacina.pem`.

## 10.8 Aplicația pe telefon

| Variantă | Ce merge | Cum |
| --- | --- | --- |
| **APK-ul stabil** (Release `vX.Y.Z`) | tot: profilul cu cipul sau camera, Chip Authentication și Active Authentication, amprenta/fața, votul, verificarea | Publicat de workflow-ul „Lansare” la un tag de versiune, semnat cu cheia proiectului. Pe telefon: `https://github.com/CerneaBogdanAndrei/E-VOTING-Platform/releases/latest/download/vot-verificabil.apk` („surse necunoscute” permise pentru browser). Pornește cu serverul integrat; serverul real se alege din Profil → Server. |
| **APK-ul de test** (Release `apk`) | la fel, din orice commit | Doar la cerere: Actions → Android APK → Run workflow → „publicare: test” (~15 minute). Același link fix ca înainte, `…/releases/download/apk/vot-verificabil.apk`, semnat cu aceeași cheie, deci se instalează peste versiunea stabilă și invers. La push, GitHub face doar un build de verificare (artifact), fără să schimbe link-ul. |
| **Emulatorul de pe GitHub** | pornirea aplicației, fără NFC | `android-emulator.yml`: jurnalul (logcat) și o captură de ecran, ca artifact; pică dacă aplicația se închide la pornire. |
| **Development build** | ca APK-ul, cu reîncărcarea codului de pe calculator | `cd apps/mobile && npx expo run:android` (cere Android Studio și telefonul conectat cu USB, cu „USB debugging”). |

**Cheia de semnare.** Android instalează o actualizare doar dacă e semnată cu aceeași cheie. Până la 1.0, APK-ul era semnat cu cheia de test din șablonul Expo (publică), deci primul APK semnat cu cheia proiectului nu se instalează peste unul vechi: o singură dată, dezinstalezi aplicația veche și refaci profilul. Cheia se generează o singură dată (`node scripts/generate-release-keystore.mjs`) și se păstrează: pierdută, aplicația instalată nu mai poate fi actualizată.

**APK-ul release cu R8, pe telefonul tău.** Din GitHub: Actions → Android APK → ultima rulare a branch-ului → artifactul `vot-verificabil-verificare` (sau, semnat cu cheia proiectului, Run workflow cu „publicare: test”). Cu telefonul conectat prin USB și „USB debugging” pornit:

```bash
gh run download <ID-ul rulării> -n vot-verificabil-verificare -D apk
adb install -r apk/vot-verificabil.apk
adb logcat -s ReactNativeJS AndroidRuntime   # dacă aplicația se închide, aici apare de ce
```

Un APK semnat cu cheia temporară a unui build de verificare nu se instalează peste unul semnat cu cheia proiectului: întâi `adb uninstall ro.udjg.evoting` (se pierd datele aplicației). Pe telefon se încearcă ce nu poate emulatorul: citirea cipului (PACE, DG15 și Active Authentication), camera, blocarea cu amprentă și seiful cheilor de vot.

**Prima pornire:** „Începe” → cum îți citim buletinul (cartea electronică prin NFC e recomandată: CAN-ul de pe fața buletinului, apoi telefonul așezat pe buletin) → confirmi datele → activezi blocarea cu amprentă, față sau PIN. Apoi, la un scrutin deschis, **Votează**: înscrierea se face singură.

**Cu serverul real:** în aplicație, **Profil → Server → Serverul instituției**, scrii adresa, apeși „Testează conexiunea”, apoi „Salvează și repornește aplicația”. Pentru serverul pornit pe calculator (10.4): `http://<IP-ul calculatorului>:3000` (de exemplu `http://192.168.1.20:3000`; IP-ul îl afli cu `ipconfig`). Telefonul și calculatorul trebuie să fie în aceeași rețea Wi-Fi, iar firewall-ul Windows trebuie să permită portul 3000. Pe internet se acceptă doar `https://`. Voturile și chitanțele se păstrează separat pentru fiecare server. Opțional, serverul implicit se poate pune la construirea APK-ului: Actions → „Android APK” → „Run workflow” → `api_url` (sau `EXPO_PUBLIC_API_URL` în `apps/mobile/.env.local`, pentru Expo).

## 10.9 Simulatorul și demonstrațiile de atac

```bash
# serverul pornit cu RATE_LIMIT=off (în apps/backend/.env)
npx evoting-simulate --admin-token <TOKEN> --voters 1000 --report raport.json
npx evoting-simulate --admin-token <TOKEN> --voters 1000 --nfc 0.2 --pki apps/backend/pki   # 20% prin NFC, cu cipuri de test

npm run build -w @evoting/attacks
npm run cnp -w @evoting/attacks              # 1. SHA-256 vs HMAC
npm run deterministic -w @evoting/attacks    # 2. vot ghicit: RSA vs ElGamal
npm run bsgs -w @evoting/attacks             # 3. totaluri vs. cheie
node demos/attacks/dist/api-bruteforce.js --api http://localhost:3000                  # 4. cu RATE_LIMIT=on
DATABASE_URL=... node demos/attacks/dist/tamper-board.js --election <ID> --seq 3       # 5. modifică și restaurează
```

## 10.10 Probleme frecvente

| Ce vezi | Cauza și rezolvarea |
| --- | --- |
| `PostgreSQL de test indisponibil … testele end-to-end sunt sărite` | Docker Desktop nu e pornit, containerul `evoting-test` e oprit sau lipsește `TEST_DATABASE_URL`. |
| `Lipsesc variabilele de mediu: …` la pornirea serverului | Lipsește `apps/backend/.env` (sau `.env` de la rădăcină, pentru Compose). |
| Browserul avertizează la `https://localhost` | Normal: certificat local. Continui sau instalezi `root.crt` (10.5). |
| Site-ul de pe `:8080` nu încarcă datele | Nu ai acceptat încă certificatul de pe `https://localhost`. |
| Telefonul nu vede serverul | Folosește IP-ul calculatorului, aceeași rețea Wi-Fi, portul 3000 permis în firewall. |
| Android refuză instalarea APK-ului nou peste cel vechi | Dezinstalezi întâi aplicația veche (profilul se pierde și se face din nou). |
| `429 Prea multe încercări` | Limitarea de rată: aștepți un minut. Pentru simulări, `RATE_LIMIT=off`. |
| `Cheia scrutinului nu e încă publicată` | Nu toți trustees și-au trimis cheia. |
| `Data închiderii a trecut deja` la deschidere | Modifici intervalul scrutinului (e încă în configurare). |
| `Votul nu a început încă` | Comisia a deschis mai devreme, dar votul începe la `opensAt`. |
| Portul 80 sau 443 e ocupat la `docker compose up` | Alt program îl folosește (IIS, Skype); îl oprești sau schimbi porturile în `docker-compose.yml`. |
| Aplicația mobilă nu vede o modificare din `packages/` | `npm run build:packages` la rădăcină, apoi repornești Expo. |
| `fișierul de cheie e criptat` la `decrypt` | Dai parola cu `--password` sau prin `TRUSTEE_KEY_PASSWORD`. |
| Pe `localhost:<port>` apare alt site (alt titlu, de exemplu „Magazin Gestiune”) | Un *service worker* al unui proiect pornit înainte pe același port. În Chrome: F12 → **Application** → **Service workers** → **Unregister**, apoi **Storage** → **Clear site data** (sau `chrome://serviceworker-internals` → **Unregister**). Ori deschizi site-ul pe `127.0.0.1:<port>`, care e altă origine. |
| `DATABASE_URL conține încă „[YOUR-DATABASE-PASSWORD]”` | Adresa e copiată din Supabase fără parolă: pune parola în locul acelui text sau, mai simplu, în `DATABASE_PASSWORD` (10.6). |
| `DATABASE_URL nu e o adresă validă` | Parola are caractere ca `@ # / ?` scrise direct în adresă. O pui în `DATABASE_PASSWORD`. |
| `/health` răspunde 503 („Baza de date nu răspunde”) | Baza nu e pornită sau nu e accesibilă: containerul de Docker oprit, proiectul Supabase pus în pauză (îl repornești din panou), rețeaua. Cauza exactă e în logul serverului. |
| `npm run format:check` pică pe aproape toate fișierele, pe Windows | Fișiere scoase cu CRLF dintr-o clonă mai veche. `.gitattributes` cere acum LF; o dată, `npx prettier --write .` (sau o clonă nouă) le aduce la LF fără să schimbe conținutul. |
| Un CLI se termină cu `Assertion failed: !(handle->flags & UV_HANDLE_CLOSING)` | Versiune veche a CLI-urilor (cu `process.exit()` după `fetch`, care prăbușește Node pe Windows). `npm run build` la rădăcină. |

## 10.11 Prezentarea: alegătorul în stânga, comisia în dreapta

Ca să se vadă pe proiector cum votul de pe telefon ajunge în panoul comisiei, aplicația și site-ul trebuie să vorbească cu **același server**. Serverul integrat nu ajunge: aplicația și site-ul ar avea fiecare datele lui.

1. **Serverul**, pe calculator: `npm run dev -w @evoting/backend`. Folosește `apps/backend/.env` (baza din Supabase) și ascultă pe portul 3000, pe toate interfețele. Certificatele CSCA ale României se încarcă singure, deci merge și buletinul real.
2. **Site-ul**: `apps/web/.env.local` cu `VITE_API_URL=http://127.0.0.1:3000`, apoi `npm run dev -w @evoting/web -- --host 127.0.0.1`. În browser, `http://127.0.0.1:5173` → **Comisie** → `ADMIN_TOKEN` din `apps/backend/.env` (sau token-ul unui membru creat la **Membri**).
3. **Telefonul**, în aceeași rețea Wi-Fi: în aplicație, **Profil → Server → Serverul instituției** → `http://<IP-ul calculatorului>:3000` (IP-ul îl dă `ipconfig`) → „Testează conexiunea” → „Salvează și repornește aplicația”.
4. **Ecranul telefonului pe calculator**, cu **scrcpy** (gratuit, open-source, de pe GitHub):
   - pe telefon: Setări → Despre telefon → Informații software → atingi de 7 ori „Număr versiune” (apar Opțiunile pentru dezvoltatori), apoi Opțiuni pentru dezvoltatori → „Depanare USB”;
   - telefonul legat prin cablu, apeși „Permite” pe telefon;
   - pe calculator, din arhiva scrcpy pentru Windows: `scrcpy.exe` (opțional `scrcpy --window-title Alegator --stay-awake`);
   - fereastra telefonului în stânga, browserul cu panoul în dreapta (Win + ← și Win + →).

   Cipul, camera și amprenta merg, pentru că aplicația rulează pe telefon; pe calculator se vede doar imaginea. Fără cablu, pe un Samsung merge și „Legătură la telefon” (Phone Link) din Windows, dar scrcpy are o întârziere mai mică. Un emulator Android (Android Studio) ar rula APK-ul, dar fără NFC și fără cameră, deci fără citirea buletinului; acolo adresa serverului ar fi `http://10.0.2.2:3000`.
5. **Scrutinul**, înainte de prezentare: **Scrutin nou** (un singur trustee e de ajuns), trustee-ul rulează `keygen` (10.7), comisia importă CSV-ul cu CNP-ul tău și apasă **Deschide votul**.
6. **Pe scenă:** în stânga votezi (înscrierea se face singură, cu cipul); în dreapta, după o reîncărcare a paginii, participarea crește și buletinul apare în registrul public, cu codul de urmărire din chitanța ta. Apoi **Închide votul**, trustee-ul rulează `decrypt`, iar rezultatul și procesul-verbal apar în panou. Cu lista de la secție, „Cine a votat electronic” îți arată rândul.

---

# Partea 11. Testele: ce verifică fiecare

Un **test automat** e un mic program care folosește codul proiectului și verifică un rezultat așteptat („buletinul cu două voturi trebuie respins”). Dacă o modificare strică ceva, testul pică. Proiectul are **323 de teste** în JavaScript (256 pentru criptografie, API și server, 34 pentru site, 33 pentru aplicația mobilă), rulate cu `npm test` (aplicația mobilă separat, cu `cd apps/mobile && npm test`), plus **40 de teste Python** ale verificatorului independent (`python -m unittest discover -s tools/verifier-python/tests`), toate rulate și la fiecare `git push`, de GitHub Actions.

| Suită | Teste | Rulează pe |
| --- | --- | --- |
| `packages/crypto` | 86 | doar matematica, fără server (inclusiv protocolul 2: angajamentele cheilor, jurnalul cu lanț, marca de timp în verificator, t-din-n, scrutinele multiple, revotul și buletinul vechi pus din nou, autoritatea de înregistrare, semnăturile stricte și verificarea pe `worker_threads` reale) |
| `packages/api` | 71 | timeout-ul clientului HTTP, verificarea finală, versiunile și compatibilitatea aplicației, exportul rezultatului și `/health` pe serverul integrat, provocarea pentru Active Authentication și DG15 lipsă, fișierul de cheie v3 (AAD) și ceremonia automată cap-coadă, marca de timp RFC 3161 (și un răspuns real al FreeTSA), buletinele auditate, ștergerea datelor de identitate, parserele de identitate, rezultatul Chip Authentication și Active Authentication pe înțeles, formatările în română (și amprenta de culoare a hash-urilor), măsurătorile de pe telefon și serverul integrat (și datele păstrate între porniri, cine a votat electronic) |
| `apps/backend` | 99 | serverul real, pornit pe un PostgreSQL real (68: și sesiunile comisiei, confirmarea dublă, Active Authentication cu provocarea serverului, verificatorul în Python pe un scrutin complet); testele CLI rulează programele ca procese separate; 31 de teste fără bază (opțiunile conexiunii, configurarea de producție și PKI-ul de test refuzat, Active Authentication, listele de revocare, scriptul SQL, `/health`, copia de siguranță, lista CSCA) |
| `apps/web` | 34 | site-ul întreg, cu rutele reale, într-un browser simulat (jsdom), pe serverul integrat; antetele de securitate din nginx și Caddy |
| `apps/mobile` | 33 | componentele și logica aplicației (jest-expo, React Native Testing Library), pe serverul integrat, plus accesibilitatea (textul mărit, TalkBack, ajutorul pentru cip) și ecranul de eroare |
| `tools/verifier-python` | 40 | verificatorul independent, în Python: toți vectorii de test (primitivele, dovezile, DKG, mărcile de timp, cele 32 de scrutine, pas cu pas ca verificatorul în TypeScript) și linia de comandă |

Testele serverului se numesc **end-to-end** (e2e): pornesc serverul adevărat, îi trimit cereri HTTP adevărate și verifică inclusiv ce a ajuns în baza de date.

## 11.1 `packages/crypto` (86)

**`protocol-v2.test.ts` (10):** codificarea cu lungimi (4 octeți big-endian, apoi UTF-8); pseudonimul CNP diferit la fiecare scrutin, refăcut cu HMAC-SHA256 obișnuit, și amprenta veche păstrată la protocolul 1; angajamentul cheii se potrivește doar cu cheia, trustee-ul și scrutinul angajate; lanțul jurnalului prinde o intrare modificată, scoasă sau copiată în alt scrutin; un scrutin în protocolul 2 trece toți cei opt pași (marca de timp verificată de funcția injectată, cu amprenta corectă); ora mărcii poate fi cu cel mult 5 minute înaintea ultimului buletin (ceasuri diferite), nu mai mult; un scrutin în configurare, cu chei încă netrimise, nu pică (o dovadă greșită pică și atunci), iar numeralele raportului sunt acordate; o cheie care nu corespunde angajamentului pică; o cheie dezvăluită înaintea ultimului angajament e prinsă în jurnal; jurnalul lipsă și o marcă de timp pe alt registru pică.

**`encoding.test.ts` (6):** JSON-ul canonic nu depinde de ordinea cheilor; ignoră câmpurile `undefined` și respinge valorile instabile; HMAC-SHA256 respectă vectorul de test oficial RFC 4231; HMAC(CNP) diferă la chei diferite și e același la aceeași cheie; scalarii se codifică reversibil, iar valorile ≥ q sunt respinse; hex-ul de lungime greșită sau cu caractere invalide e respins.

**`elgamal.test.ts` (4):** criptare și decriptare; același vot dă de fiecare dată alt criptotext; suma criptotextelor criptează suma voturilor; baby-step giant-step găsește totaluri mici, inclusiv 0 și maximul.

**`ballot.test.ts` (15):** un buletin corect trece; o opțiune în afara listei e refuzată la criptare; vot 2 → pică dovada 0/1; vot −1 → pică dovada 0/1; două voturi → trec dovezile 0/1, pică dovada sumei; buletin gol → pică dovada sumei; buletin „viclean” +2/−1 → trece suma, pică dovezile 0/1; dovezile refolosite în alt scrutin sunt respinse chiar cu semnătură refăcută; un buletin copiat și semnat de alt credential e respins; o modificare a criptotextului invalidează semnătura; un buletin cu număr greșit de criptotexte sau fără dovezi e respins la formă; semnătura Ed25519 a provocării; provocarea Benaloh confirmă opțiunea și prinde o aplicație care criptează altceva.

**`trustee.test.ts` (6):** dovada Schnorr e legată de scrutin și de trustee; o cheie publică invalidă sau o dovadă stricată sunt respinse fără ca programul să cadă; cheia secretă trebuie să corespundă celei publice; decriptarea cere toți trustees și dă totalurile corecte; un trustee care trișează e detectat; agregatul nu se poate decripta fără cheia completă.

**`verifier.test.ts` (19, unul pentru buletinul vechi pus din nou în registru la revot):** un scrutin corect trece toți pașii; un scrutin deschis are agregatul și decriptarea „sărite”, nu „picate”; un buletin modificat e găsit exact; un buletin modificat cu hash-urile refăcute e trădat de semnătură; ordinea schimbată e detectată; un buletin șters e detectat; un vot de la un credential neînregistrat (ballot stuffing) e detectat; un credential care votează de două ori e detectat; o decriptare parțială modificată e atribuită trustee-ului vinovat; un rezultat falsificat e detectat; un rezultat cu o opțiune în plus (cu voturi inventate) sau dublată e detectat; un scrutin publicat fără trustees e raportat ca pas picat, nu ca excepție; un agregat greșit e detectat; board-ul rescris față de hash-ul publicat independent e detectat; alegătorul își verifică buletinul după cod; o cheie de trustee fără dovadă validă e detectată; orele primirii trebuie să fie crescătoare și în interval; progresul e raportat (inclusiv începutul fiecărui pas), iar verificatorul cedează periodic controlul.

**`parallel.test.ts` (10):** `checkBallot` validează buletine trimise deodată pe fire diferite, cu același verdict ca `verifyBallot`; pe `worker_threads` reale, raportul e identic cu cel de pe un singur fir; cu un buletin trișat și o semnătură furată, eșecurile sunt aceleași, în aceeași ordine; rezultatele revin în ordinea board-ului chiar dacă bucățile se termină în altă ordine, iar progresul ajunge la total; agregatul adunat pe bucăți e identic, iar un buletin trunchiat dă aceeași eroare ca pe un fir; un fir căzut oprește verificarea cu eroare; o intrare `null` pe board e raportată, fără ca verificarea să se oprească; auditul Benaloh deosebește datele incomplete de o nepotrivire reală (2 teste); cheile Ed25519 de ordin mic sunt respinse.

**`dkg.test.ts` (7):** fiecare parte se deschide și corespunde angajamentelor; oricare t trustees refac aceeași cheie x, iar t − 1 nu; decriptarea cu oricare 2 din 3 dă rezultatul corect și trece verificatorul; o decriptare cu partea brută xᵢ sau sub prag e prinsă; o împărțire greșită sau o confirmare lipsă opresc verificarea cheilor; o parte greșită e văzută de destinatar, iar contestația lui se verifică public (și una nefondată sau cu o cheie inventată e respinsă); decriptarea parțială se verifică față de Y′ⱼ.

**`contests.test.ts` (9):** buletinul cu două scrutine trece, cu câte o dovadă a sumei; alegerile lipsă sau în scrutinul greșit sunt refuzate; buletinul nu se poate muta pe altă împărțire, iar dovezile de sumă nu se pot omite sau schimba între ele; un singur scrutin păstrează formatul vechi; verificatorul: totalurile pe scrutine, opțiunile amestecate, revotul (și același board fără revot e o fraudă), o înregistrare nesemnată de autoritate, scrutinele vechi neschimbate.

## 11.2 `packages/api` (71)

**`http.test.ts` (2):** o cerere fără răspuns e abandonată după timeout, cu codul TIMEOUT (și când vine doar antetul); erorile serverului își păstrează codul stabil.

**`final-check.test.ts` (1):** verificarea finală: încă nenumărat, numărat (cu verificatorul public trecut), înlocuit la revot, codul lipsă din registru.

**`version.test.ts` (2):** compararea versiunilor; aplicația sub versiunea minimă sau un protocol mai nou cer actualizarea, un server vechi nu o blochează.

**`result-export.test.ts` (3):** exportul JSON (metadatele, voturile, procentele care însumează 100 pe fiecare scrutin, hash-ul registrului, niciun credential în fișier); CSV-ul (BOM, CRLF, metadatele, apoi rezultatul, virgulele și ghilimelele din nume citate); `/health` al serverului integrat.

**`chip.test.ts` (5):** rezumatul cipului pe înțeles (și DG15 lipsă, explicit); etichetele confirmării serverului (și `active-authentication-server`); serverul integrat: Chip Authentication notată, semnătura cipului nepretinsă; provocarea pentru Active Authentication, de unică folosință, și politicile „Dacă e disponibilă” și „Obligatorie”.

**`keyfile.test.ts` (5):** fișierul de cheie v3 se deschide doar cu parola și păstrează cheia, angajamentul și token-ul; orice schimbare în metadate (serverul, data, trustee-ul, scrutinul, Yᵢ, angajamentul, parametrii scrypt) face decriptarea să pice (A5); fără parolă, secretul stă în clar; un fișier al versiunii 2 (CLI-ul vechi) se citește; ceremonia automată, n-din-n și 2 din 3: angajamente, chei, pachetul criptat, decriptarea automată, verificatorul trece.

**`timestamp.test.ts` (5):** rădăcina FreeTSA din cod e aceeași cu fișierul `.pem`; un răspuns real al FreeTSA trece verificarea până la rădăcină, iar pe altă declarație pică; autoritatea de test: cerere, răspuns, verificare, apoi eșec cu altă rădăcină sau cu un octet schimbat; un răspuns pentru altă amprentă e refuzat la primire; ora publicată trebuie să fie cea semnată.

**`audited-ballot.test.ts` (2):** buletinul auditat, publicat sub un cod scurt, găsit după cod (și cu cratimă sau litere mici), verificat; unul mincinos rămâne vizibil și pică la verificare; codurile nu folosesc caractere care se confundă.

**`privacy.test.ts` (2):** ștergerea datelor de identitate pe serverul integrat (confirmată cu ID-ul, definitivă, participarea păstrată, verificarea trece); pseudonimul depinde de scrutin.

**`cnp.test.ts` (5):** cifra de control și data; data nașterii din CNP (secolul din prima cifră); formatul, prima cifră și județul greșite; generatorul produce doar CNP-uri valide; lista CSV (antet, coloane separate prin `;` sau `,`, ghilimele, CRLF, liniile invalide cu numărul lor).

**`mrz.test.ts` (7):** cifra de control ICAO pe exemplele din documentul 9303; exemplul oficial TD1; exemplul oficial TD2; buletinul vechi (CNP-ul reconstituit); CEI (CNP-ul din câmpul opțional); text OCR cu zgomot și confuzii O/0 citit corect, iar o cifră greșită prinsă; text fără MRZ.

**`dg1.test.ts` (3):** MRZ-ul TD1 și TD2 împachetat și despachetat; DG1 fără eticheta 61 sau fără MRZ respins; base64 reversibil.

**`mock.test.ts` (19):** un scrutin complet pe serverul integrat, verificat de verificatorul public; chitanța pierdută se recuperează de pe board, după credential (cine n-a votat n-are ce recupera); scrutinele de demonstrație trec verificatorul; re-înregistrarea înlocuiește credentialul dacă persoana n-a votat, fără să coboare nivelul de încredere; votul alb e criptat ca oricare altă opțiune și apare în rezultat; modificarea și ștergerea doar în configurare; votul refuzat în afara intervalului și închiderea automată; uneltele demonstrative, CNP-ul propriu adăugat în listă și membrii comisiei; scoaterea din lista de eligibili, cu aceleași reguli ca serverul real; scrutinul „doar NFC”; cvorumul și anularea; două scrutine pe buletin; revotul; t-din-n cu o contestație; autoritatea de înregistrare; **datele păstrate între porniri** (votul rămâne pe board și se verifică, persoana nu se mai poate înregistra din nou, o stare stricată se ignoră); **înscrierea deschisă** (orice CNP valid, doar cu opțiunea; CNP invalid și scrutin încheiat refuzate); **votul încheiat și numărat la cerere**, cu votul alegătorului inclus.

**`format.test.ts` (6):** acordul numeralelor („1 cheie”, „2 chei”, „20 de chei”, „105 voturi”, „120 de voturi”); duratele („45 de minute”, „21 de ore”, „2 zile și 3 ore”); procentele și zecimalele cu virgulă („58,2%”, „60%”); data completă, cu anul, pentru procesul-verbal; faza intervalului, cu marginile incluse.

## 11.3 `apps/backend` (99, dintre care 68 pe PostgreSQL)

**`election-flow.e2e.test.ts` (18), un scrutin cap-coadă:**

1. comisia creează scrutinul; fără token, cererea e refuzată; token-urile trustees nu se păstrează în clar;
2. trustees trimit Yᵢ cu dovadă Schnorr; token greșit, token al altui trustee sau dovadă invalidă sunt refuzate;
3. importul păstrează doar HMAC(CNP) și merge și după deschidere;
4. înregistrarea optică: eligibilitate, re-înregistrare înainte de vot, un credential per persoană;
5. înregistrarea NFC: Passive Authentication acceptă cipul semnat și respinge un DG1 modificat, un CSCA străin, un Document Signer revocat în CRL (cu codul `PA_DSC_REVOKED`) și o semnătură alterată; o înregistrare NFC nu poate fi înlocuită prin OCR;
6. votul: provocare semnată, buletin verificat, cod de urmărire; chitanța se poate recupera după credential (404 pentru cine n-a votat); al doilea vot și re-înregistrarea după vot sunt refuzate;
7. autentificarea respinge semnături greșite, provocări refolosite și credentiale neînregistrate;
8. buletinele invalide sunt respinse: semnătură greșită, dovezi care nu se potrivesc, buletin făcut pentru alt scrutin;
9. două voturi trimise simultan cu același credential: doar unul intră pe board;
10. board-ul e append-only chiar și pentru cine are acces direct la baza de date (`UPDATE`, `DELETE`, `TRUNCATE`);
11. board-ul se citește pe pagini, cele mai noi intrări primele;
12. la închidere se publică agregatul; un trustee care trișează e respins; după toți, rezultatul e corect;
13. rezultatul și decriptările parțiale publicate nu se mai pot modifica, șterge sau goli din baza de date;
14. verificatorul public trece pe datele publicate;
15. exportul rezultatului din pachetul de audit (voturile, hash-ul registrului) și `/health`, cu versiunile;
16. CNP-urile nu apar nicăieri în clar în baza de date;
17. un administrator care modifică board-ul direct în bază e prins de verificator, exact la buletinul modificat;
18. jurnalul de audit conține acțiunile comisiei (cu numele) și ale trustees și e accesibil doar comisiei.

**`interval.e2e.test.ts` (5):** votul nu se poate trimite înainte de deschidere; un scrutin cu data închiderii trecută nu se poate deschide; 16 voturi trimise deodată primesc ore crescătoare, în ordinea de pe board, și trec de verificator; ora unei intrări noi nu e niciodată mai veche decât a celei anterioare (ceasuri diferite pe instanțe); după `closesAt` votul e refuzat, iar serverul închide singur scrutinul.

**`commission.e2e.test.ts` (8):** cipul original (semnătura Active Authentication verificată de server, o provocare schimbată și un DG15 străin refuzate, Chip Authentication notată, jurnalul); membrii comisiei (token propriu, observatorul doar citește, revocarea, actorul din jurnal); modificarea și ștergerea doar în configurare; votul alb, numărat separat; scoaterea din lista de eligibili (observatorul refuzat, înregistrarea nevotată ștearsă, votul păstrat, persoana scoasă nu mai votează și nu se mai înregistrează, re-adăugarea, jurnalul fără CNP-uri, refuz după închidere, verificatorul public trece); scrutinul „doar NFC” (OCR refuzat, un cip de test semnat acceptat, setarea schimbată doar în configurare, jurnalul).

**`rate-limit.e2e.test.ts` (6):** ghicirea token-ului comisiei e oprită după câteva încercări (429); cu `RATE_LIMIT=off` nu se aplică nicio limită, nici cea strictă; rutele publice nu sunt afectate; `/health` răspunde fără token și verifică și baza; blocarea e în bază (rămâne după repornire, o vede altă instanță, cheia e un hash); două instanțe împart aceeași limită.

**`timestamps.e2e.test.ts` (5):** la închidere, registrul primește marca autorității de test, verificată până la rădăcina ei (și refuzată fără ea); cu autoritatea indisponibilă, închiderea merge, iar marca se obține la reîncercare; marca primită și jurnalul nu se pot schimba sau șterge nici direct în bază, iar o intrare scrisă direct în jurnal primește și ea hash-ul ei; cu `TSA_URL=off`, pasul e sărit; buletinele auditate: doar cu votul deschis, găsite după cod, fără identitate în bază, o minciună rămâne vizibilă.

**`privacy.e2e.test.ts` (3):** același CNP are pseudonime diferite la două scrutine, iar un scrutin vechi își păstrează amprenta; ștergerea datelor de identitate: confirmată cu ID-ul, doar rolul `comisie`, registrul identic și verificarea trece după ea, nimic nu se mai poate pune înapoi; înainte de rezultat sau de perioada de contestații e refuzată, cu data de la care se poate.

**`config.test.ts` (5, fără bază):** în dezvoltare, `SESSION_SECRET` și `CORS_ORIGINS` au valori implicite; în producție, lipsa lor oprește pornirea, cu numele variabilelor; autoritatea de înregistrare nu are nevoie de `SESSION_SECRET`; în producție, PKI-ul de test cere `ALLOW_TEST_PKI=true` pus explicit; CSCA-ul de test rămas în `CSCA_DIR` (un volum vechi) oprește pornirea în producție.

**`chip-auth.test.ts` (4, fără bază):** Active Authentication cu ECDSA (altă provocare, altă cheie și o provocare scurtă pică); RSA cu ISO 9796-2, cu SHA-1 și SHA-256 (o semnătură modificată pică); o cheie pe care serverul n-o poate citi nu e luată drept clonare; DG14.

**`database.e2e.test.ts` (6), baza „ca în producție” (Supabase):** `sql/schema.sql` creează exact schema migrărilor (coloane, constrângeri, indecși, trigger-e, funcții, RLS), după el `migrate` nu mai aplică nimic, iar a doua rulare a scriptului nu schimbă nimic; trei migrări pornite deodată aplică fiecare fișier o singură dată; conexiunile libere tăiate de server (`pg_terminate_backend`) nu opresc procesul, iar cererile următoare merg; o tranzacție tăiată în plină desfășurare eșuează curat, iar bazinul deschide o conexiune nouă; 12 înregistrări simultane trec toate, aceeași persoană de pe două telefoane deodată rămâne cu un singur credential, iar voturile simultane de după trec de verificator; o parolă cu caractere speciale (`@ # / ? % :` și apostrof) dată prin `DATABASE_PASSWORD` chiar conectează (cu un utilizator PostgreSQL creat pentru test).

**`cli.e2e.test.ts` (1):** CLI-urile reale, ca procese separate: `keygen` (un trustee cu cheie criptată cu parolă, unul fără; a doua rulare nu suprascrie cheia), `status`, vot, `decrypt` refuzat înainte de închidere și fără parolă sau cu parola greșită, `decrypt` reușit, verificarea online și offline (din arhivă), aceeași verificare pe două fire (`--workers 2`, raport identic), `--workers` invalid refuzat, un fișier Benaloh incomplet cu codul 2, codul de ieșire 1 la un hash publicat greșit.

**`pg-options.test.ts` (6, fără bază de date):** local fără SSL, la distanță cu SSL și avertisment; `sslmode=disable` oprește SSL-ul și dispare din URL; `DATABASE_PASSWORD` înlocuiește parola din adresă; adresa copiată cu `[YOUR-DATABASE-PASSWORD]` (sau `[YOUR-PASSWORD]`) și una invalidă dau mesaje clare, fără parolă în ele; `DATABASE_POOL_MAX`; `DATABASE_SSL` are întâietate, iar `DATABASE_CA` pornește verificarea certificatului.

**`schema-sql.test.ts` (2, fără bază):** `sql/schema.sql` e la zi cu `migrations/`; le conține pe toate, în ordine, fiecare notată în `schema_migrations`, totul într-o tranzacție.

**`health.test.ts` (3, fără bază):** cu baza indisponibilă, `/health` răspunde 503 fără adresa sau parola bazei în răspuns, dar cu versiunile; cu baza disponibilă, `ok`, timpul de răspuns, protocolul, versiunea minimă a aplicației și versiunea serverului; `MIN_APP_VERSION` validat.

**`commission-security.e2e.test.ts` (3):** sesiunile (token-ul membrului doar la `/admin/login`, sesiunea păstrată doar ca SHA-256, expirarea, ieșirea, revocarea membrului); confirmarea dublă (rutele directe dau 409, cererea unui membru, aprobarea altuia, care nu poate fi chiar el, ambii în jurnal); cererile validate de la început, respinse, retrase, expirate, iar două aprobări simultane execută o singură dată.

**`active-auth.e2e.test.ts` (5):** politica Active Authentication (implicită, schimbată, validată); la „doar NFC”, cipul cu DG15 trece doar cu provocarea serverului (`active-authentication-server`), iar provocarea nu se mai poate folosi a doua oară; provocarea altui scrutin, una expirată, alta decât cea semnată, o semnătură peste alt nonce și cheia AA a altui cip, refuzate; documentul fără DG15, acceptat la „Dacă e disponibilă” și refuzat la „Obligatorie”; la scrutinele cu OCR rămân dovezile de la citire.

**`python-verifier.e2e.test.ts` (1):** un scrutin complet pe serverul real (ceremonia automată cu prag 2 din 3, revot, un buletin auditat, marca autorității de test, decriptarea a doi trustees, ștergerea datelor de identitate), apoi verificatorul independent în Python, ca proces separat: pachetul exportat trece (exit 0, toți cei opt pași `ok`, marca verificată până la rădăcina de test), la fel descărcat direct de pe server; un criptotext înlocuit sau un rezultat falsificat pică (exit 1); fără rădăcina de test, marca nu e de încredere (exit 1); un fișier care nu e pachet de audit dă exit 2; buletinul auditat, luat după cod, trece. Fără Python (cu `cryptography` și `asn1crypto`) testul e sărit, iar în CI e obligatoriu (`REQUIRE_PYTHON_VERIFIER=1`).

**`crl.test.ts` (6, fără bază):** PKI-ul de test emite un CRL: DSC-ul valid trece (`revocation: ok`), cel revocat pică cu `PA_DSC_REVOKED` și un mesaj cu seria și data; un CRL semnat de alt CSCA (cu același nume) sau modificat e ignorat, iar unul vechi revocă în continuare; un CSCA revocat (`PA_CSCA_REVOKED`); `CRL_REQUIRED` (`PA_CRL_MISSING`); serverul încarcă CRL-urile din director (DER și PEM) și le aplică; descărcarea de pe un server HTTP local: din cache, `--force`, eșecul care păstrează cache-ul, un CRL mai vechi sau semnat de altcineva refuzat.

**Noi în runda din 3 decembrie:** `advanced.e2e.test.ts` (6: scrutinele multiple, revotul cu trigger-ul bazei, t-din-n cu o contestație și decriptarea de 2 din 3, autoritatea de înregistrare, urna și autoritatea rulate separat, validarea pe fire și pachetul în flux), un test nou în `commission.e2e.test.ts` (cvorumul și anularea), unul în `cli.e2e.test.ts` (t-din-n prin CLI), `backup.test.ts` (2) și `master-list.test.ts` (2), plus un test nou în `pg-options.test.ts` (certificatul Supabase). În `packages/api`: `benchmark.test.ts` (3) și patru teste noi în `mock.test.ts`.

## 11.4 `apps/web` (34, Vitest și jsdom)

**`resilience.test.tsx` (2):** „Confidențialitate” din subsol, cu toate secțiunile; ErrorBoundary: mesajul, eroarea și „Reîncarcă”.

**`security-headers.test.ts` (3):** nginx trimite toate antetele de securitate, cu directivele care contează (`frame-ancestors 'none'`, `script-src 'self'`, fără `unsafe-inline` sau `unsafe-eval`); Caddy trimite exact aceleași valori; `index.html` nu are niciun script scris direct în pagină.

**`public.test.tsx` (10):** pagina de start arată cele trei scrutine de demonstrație, pe etape, ultimele buletine de pe registru și eticheta „Mod demonstrativ”, cu legătura spre explicație; scrutinul numărat se deschide pe rezultat, tab-urile merg cu săgețile (un singur tab în ordinea Tab) și rămân în adresă; scrutinul deschis arată „Urna e sigilată” și bara participării, cu cvorumul; după o căutare reușită pe board, editarea câmpului nu mai produce alarma falsă; la revot, codul unui buletin înlocuit spune că alegătorul a votat din nou și că se numără doar ultimul; un cod inexistent e raportat ca negăsit; auditul Benaloh: date corecte → verde, opțiune declarată greșit → roșu, date incomplete sau JSON greșit → galben, fără acuzație; verificatorul public trece toți cei șase pași pe scrutinul numărat și pune ștampila „VERIFICAT”; un hash publicat independent greșit face lanțul să pice, fără ștampilă; procesul-verbal arată participarea, rezultatul și hash-ul board-ului, datele au anul, iar verificarea rulată din pagină trece și completează rândul mărcii de timp.

**`commission.test.tsx` (16):** „Export rezultate” (CSV și JSON, cu voturile, procentele și hash-ul registrului); politica Active Authentication în formular și pe pagina publică; fără token, panoul cere token-ul (în modul demonstrativ, cel al administratorului e completat): unul greșit e refuzat, al administratorului intră (apoi „Ieșire”), al unui observator adăugat din panou intră fără butoanele care schimbă ceva; formularul cu două scrutine pe buletin, revotul și pragul „2 din 3” ajung în scrutinul creat; „Anulează scrutinul” cere motivul și confirmarea, iar jurnalul arată „Scrutin anulat”, cu motivul; „Închide votul” cere confirmare, „Nu” lasă votul deschis, „Da” îl închide; token-urile trustees rămân după „Modifică → Renunță” și după reîncărcare, până la „Am transmis”; „Scoate” din lista de eligibili cere confirmare și raportează scoși, păstrați, absenți, invalide; „Cine a votat electronic” apare doar după închidere, arată rândurile din lista de la secție ale celor care au votat și le descarcă în CSV; „Modifică scrutinul” salvează bifa „doar NFC” (și debifarea) și păstrează scrutinele de pe buletin, revotul și cvorumul; scrutinul „doar NFC”: bifa din formular ajunge la scrutin, OCR-ul e refuzat, setarea apare în parametrii publici; token-ul comisiei se verifică o singură dată, oricâte pagini ale panoului se deschid; o eroare de rețea nu deloghează (token-ul rămâne, „Încearcă din nou” intră), doar 401 cere din nou intrarea; pragul „Oricare 3 din 4” revine la „toți” când se scoate un trustee (înainte, textul rămânea „Cu 3 din 3”); token-ul unui membru nou se copiază cu „Copiază”, iar „Revocă” cere confirmare: „Nu” îl lasă activ, „Da, revocă definitiv” îl revocă.

## 11.4.1 `apps/mobile` (33, jest-expo)

**`wipe.test.ts` (1):** după „Șterge profilul”, din SecureStore (simulat în memorie) nu rămâne nimic: nici sesiunile unui server folosit anterior, nici profilul, setările sau registrul; datele serverului integrat și amintirile dispar.

**`vault.test.ts` (4):** fără seif cheia rămâne cum e, cu el se sigilează fără deblocare; se deschide doar după deblocare, cerută o singură dată; cheia invalidată de Android dă o eroare clară, fără dialog inutil; FLAG_SECURE pornit cât timp un ecran sensibil e în față.

**`final-checks.test.tsx` (1):** verificarea finală rulează doar la scrutinele numărate, păstrează „numărat”, semnalează o chitanță greșită; cardul „Votul tău a fost numărat”.

**`send-ballot.test.ts` (1):** votul a ajuns, dar răspunsul s-a pierdut: chitanța din registru; „Reîncearcă” nu mai trimite nimic; un vot care chiar nu a ajuns lasă eroarea.

**`update.test.tsx` (1), `privacy.test.tsx` (1):** „Actualizează aplicația” (motivul, descărcarea APK-ului, „Verifică din nou”) și „Confidențialitate”.

**`components.test.tsx` (16):** înscrierea la „doar NFC” cu provocarea serverului semnată de cip (o provocare nouă la fiecare înscriere), cipul citit din nou când are DG15, blocarea explicită fără DG15 la „Obligatorie”, mesajele pentru documentul revocat și pentru erorile provocării; acțiunea următoare după stare (`actionPlan`: „Votează” cu înscrierea automată, revotul, cipul cerut la „doar NFC”, înscrierea de acum în configurare, scrutin anulat, rezultat); profilul din buletin: înscrierea dintr-o atingere (optic, și cu cip la „doar NFC”; profilul fără cip refuzat) și votul cu cheia ei; cardul buletinului (numele, CNP-ul ascuns, „Verificat cu cipul”); adresa serverului (HTTPS pe internet, HTTP doar în rețeaua locală); gruparea scrutinelor și timpul pe înțeles; erorile serverului pe înțeles; lista candidaților pe scrutine; alegerea unei opțiuni și ștampila „VOTAT” în căsuța aleasă; aspectul (automat, luminos sau întunecat; culoarea și fontul textului, după paletă și greutate); verificarea alegerii (criptarea în curs, apoi trimiterea; detaliile tehnice); „Ce primește serverul” (cifrele afișate sunt chiar începutul criptotextelor din buletin, iar numele ales nu apare) și „Ai votat!” (ștampila mare, vibrația la impact); participarea (câți au votat, cât mai lipsește pentru cvorum, apoi „cvorum atins”); rezultatul după încheierea votului la cerere; `useAsync`; momentele amintirilor.

**`accessibility.test.tsx` (5):** textul mărit din setările telefonului crește până la dublu, iar cifrele din cercurile pașilor doar până la 1,3; câmpurile își anunță eticheta odată cu câmpul, explicația ca indiciu și eroarea ca alertă; pașii alegătorului și bara de progres se citesc ca progres („Pasul 2 din 3: Vot. Făcut: înscriere”); ajutorul pentru cip are cei șapte pași, butonul spre setările NFC și variantele fără cip; când scrutinul cere cipul, în locul lor apare votul la secție.

**`crash.test.tsx` (3):** o eroare la randare apare pe ecranul de eroare, cu mesajul, iar „Încearcă din nou” redă aplicația; o eroare fatală din afara randării ajunge pe același ecran, iar cele nefatale merg mai departe la handler-ul de dinainte; în dezvoltare, handler-ul nu se schimbă (rămâne ecranul roșu al React Native).

## 11.4.2 `tools/verifier-python` (40, unittest)

**`test_vectors.py` (33):** grupul (q, G, identitatea, RFC 9496 A.1 și A.2, adunări, scalari valizi și nevalizi, reducerea a 64 de octeți); codificările (JSON canonic cu ordinea UTF-16, LP, `hashToScalar` cu lungimi UTF-16, SHA-256); Ed25519 (RFC 8032, cazurile refuzate de verificarea strictă, cheile de credential); ElGamal și cele trei dovezi, fiecare și cu o variantă stricată; cheia și angajamentul unui trustee; buletinele (rezumatul, semnătura, hash-ul, dovezile, auditul Benaloh și o minciună prinsă); registrul, declarația mărcii, jurnalul; mesajele semnate și pseudonimul CNP; DKG (împărțirile, măștile, cheile de verificare, contestațiile); Lagrange și baby-step giant-step; fișierul de cheie v3 deschis cu `cryptography` (și AAD-ul schimbat, refuzat); marca reală FreeTSA și cea a autorității de test (BER), cu altă declarație, fără rădăcină, stricată sau cu ora publicată diferită; **cele 2 scrutine complete și cele 30 de variante**, cu aceeași stare a fiecărui pas ca verificatorul în TypeScript; toleranța de 5 minute dintre ora mărcii și ultimul buletin.

**`test_cli.py` (7):** pachetul valid dă 0 și „REZULTATUL ESTE VERIFICAT”; cel modificat dă 1; JSON stricat, un pachet incomplet, un fișier lipsă, lipsa argumentelor și un `--head` greșit dau 2; raportul JSON, cu pașii în ordine, și `--head` (corect, apoi greșit); `--require-timestamp` fără marcă; fluxul NDJSON (complet trece, întrerupt dă 2); `audit-ballot` (corect 0, minciuna 1, date incomplete 2).

## 11.5 Ce nu e testat automat

Pornirea aplicației construite ca release e verificată pe un emulator Android (`android-emulator.yml`), nu în testele de mai sus. Ecranele întregi ale aplicației mobile (cu navigarea Expo Router), modulele native, blocarea cu amprentă, notificările reale și aspectul animațiilor nu au teste automate; componentele și logica au (11.4.1), iar fluxul complet a fost parcurs în varianta web a aplicației (9.46, 9.48). Site-ul are testele de mai sus; în plus, a fost verificat cap-coadă în Chrome (18–19 nov.). Modulele Kotlin s-au verificat pe un telefon real (citirea unei CEI), nu automat. Simulatorul nu are test propriu, dar rularea lui e ea însăși un test complet (rezultatul publicat trebuie să fie egal cu voturile simulate, iar verificatorul trebuie să treacă).

---

# Partea 12. Performanța, pe înțeles

Performanța s-a măsurat cu **simulatorul** (`tools/simulator`): un scrutin complet contra serverului real, cu alegători sintetici care se înregistrează, se autentifică, criptează și trimit voturi, câte 8 în paralel; apoi închiderea, decriptarea și verificarea publică. Simulatorul compară la final rezultatul publicat cu voturile „în clar” pe care le-a generat.

**Măsurătorile din plan** (26 octombrie 2026, 3 candidați, 3 trustees, clientul, serverul și PostgreSQL pe același calculator; rapoartele în `docs/evaluare/simulare-*.json`):

| Metrică | 100 de alegători | 1.000 | 10.000 |
| --- | --- | --- | --- |
| Criptare + dovezi per buletin (client) | 20,8 ms | 19,2 ms | 19,5 ms |
| Trimitere + validare (dus-întors, sub încărcare) | 218 ms | 209 ms | 230 ms |
| Buletine pe secundă | 17,4 | 19,5 | 19,0 |
| Închidere (calculul agregatului) | 115 ms | 718 ms | 7,8 s |
| Decriptare parțială per trustee | 16 ms | 13 ms | 13 ms |
| Verificare publică completă | 2,5 s | 25,8 s | 239 s (4 min) |
| Verificare per buletin | 24,9 ms | 25,8 ms | 23,9 ms |
| Mărimea pachetului de audit | 0,2 MB | 2,2 MB | 21,7 MB |
| Rezultat = voturile simulate | da | da | da |

**Remăsurat pe 18 noiembrie**, pe codul final, pe un PC cu Windows și PostgreSQL în Docker Desktop, cu 1.000 de alegători (`docs/evaluare/simulare-1000-18-nov.json`): rezultatul a fost din nou exact, iar verificatorul (inclusiv noua verificare a orelor) a trecut. Timpii au fost cu 25–30% mai mari la toate metricile (criptare 24 ms, verificare 32,9 ms per buletin, 14,3 buletine pe secundă), **inclusiv la cele care nu depind deloc de server** (criptarea și verificarea rulează doar local). Diferența vine deci de la calculator, nu de la modificările din etapa a doua.

**Ce înseamnă cifrele:**

- **Criptarea pe telefon e instantanee pentru om**: ~20 ms în Node, ~9 ms în browser și **~200 ms pe un telefon Android real** (tabelul de mai jos): votul se criptează cât apeși „Continuă”.
- **Serverul validează un buletin în ~25 ms de procesor** (semnătura și toate dovezile), deci pe un singur fir primește ~40 de buletine pe secundă; cu `BALLOT_WORKERS`, validarea se face pe toate nucleele (tabelul de mai jos). Pentru o facultate cu 10.000 de alegători care votează pe parcursul unei zile, media e sub 0,2 voturi pe secundă: de peste 200 de ori sub capacitate.
- **Verificarea publică și închiderea cresc liniar** cu numărul de buletine: fiecare buletin înseamnă 3 dovezi 0/1, o dovadă a sumei și o semnătură de verificat. Pe un singur fir, 4 minute pentru 10.000 de buletine; **în paralel** (vezi mai jos), de ~5 ori mai puțin pe un PC obișnuit.
- **Decriptarea nu depinde de numărul de buletine** (~13 ms per trustee), pentru că trustees decriptează doar cele 3 totaluri, nu buletinele.

**Verificarea în paralel** (18 noiembrie, 1.000 de buletine, 3 candidați, același pachet de audit verificat de `evoting-verify --bundle … --workers N`; Intel i7-10700F, 8 nuclee fizice și 16 logice, Windows; mediana a trei rulări; raportul complet în `docs/evaluare/verificare-paralela-18-nov.json`):

| Fire | Total | Semnături | Dovezi ZK | Agregat | Accelerare |
| --- | --- | --- | --- | --- | --- |
| 1 | 30,2 s | 1,97 s | 27,3 s | 0,87 s | ×1,0 |
| 2 | 18,7 s | 1,23 s | 16,8 s | 0,60 s | ×1,61 |
| 4 | 10,5 s | 0,79 s | 9,2 s | 0,33 s | ×2,88 |
| 8 | 6,6 s | 0,74 s | 5,5 s | 0,21 s | ×4,57 |
| 16 | 6,1 s | 0,72 s | 4,9 s | 0,24 s | ×4,93 |

Pe fiecare rând, raportul e identic. Dovezile ZK (90% din timp pe un fir) se accelerează cel mai mult; semnăturile sunt puține și rapide, deci acolo contează mai mult pornirea firelor (~0,25 s). De la 8 la 16 fire câștigul e mic, pentru că procesorul are 8 nuclee fizice: al doilea fir de pe fiecare nucleu (hyperthreading) împarte aceleași unități de calcul. În browser (Chrome, tab-ul „Verificare publică”, serverul de dezvoltare Vite, cu descărcarea pachetului inclusă): **16,1 s pe un fir, 6,1 s pe 16 Web Workers**. La 10.000 de buletine, asta înseamnă cam 1 minut în loc de 5.

**Cu baza pe Supabase** (2 decembrie, serverul pe același PC, baza în Irlanda, planul gratuit; 40 de alegători, câte 4 deodată, 30% prin NFC; `docs/evaluare/supabase-02-dec.json`). Fiecare drum până la bază durează ~55 ms, deci aici contează **câte drumuri** face serverul, nu cât calculează. Măsurat de două ori, în aceleași condiții, înainte și după reducerea lor (9.27):

| Metrică | Înainte | După |
| --- | --- | --- |
| Buletine pe secundă | 1,53 | **2,71** |
| Trimitere + validare (dus-întors, media) | 873 ms | **555 ms** |
| Înregistrare (dus-întors, media) | 1.123 ms | **416 ms** |
| Închidere (agregatul) | 732 ms | 731 ms |
| Verificarea publică (40 de buletine, pe un fir / pe 16) | 1,18 s / 0,56 s | 1,17 s / 0,56 s |
| Rezultat = voturile simulate, verificatorul trece | da | da |

**Validarea pe mai multe nuclee** (3 decembrie; serverul și simulatorul pe același PC, i7-10700F cu 16 nuclee logice, PostgreSQL local în Docker; 400 de alegători, câte 16 deodată; `docs/evaluare/scalare-validare-03-dec.json`):

| Metrică | `BALLOT_WORKERS=0` (un fir) | `BALLOT_WORKERS=auto` (15 fire) |
| --- | --- | --- |
| Buletine pe secundă | 17,8 | **35,0** |
| Trimitere + validare (dus-întors, mediana) | 487 ms | **98 ms** |
| Trimitere + validare (p95) | 572 ms | 290 ms |
| Criptare + dovezi pe client (mediana) | 18,6 ms | 18,5 ms |

Cu validarea în firul principal, voturile simultane stau la coadă: fiecare așteaptă ~25 ms de procesor pentru fiecare vot din fața lui. Pe fire, se validează deodată. Câștigul e limitat aici de faptul că simulatorul (care criptează voturile) rulează pe același calculator; pe un server separat ar fi mai mare. Ecranul „Măsurători” din aplicație măsoară criptarea pe telefonul real.

**Pe telefonul real** (3 decembrie, ecranul „Măsurători” din APK; Samsung SM-S948B, Android, API 37; un buletin cu 4 opțiuni: 3 candidați și votul alb; 50 de repetări, pe o cheie de test generată local; `docs/evaluare/telefon-03-dec.json`):

| Pe buletin | Mediana | Media | p95 | Minim | Maxim |
| --- | --- | --- | --- | --- | --- |
| Criptare + dovezi + semnătură | 200,1 ms | 200,2 ms | 216,4 ms | 161,0 ms | 409,6 ms |
| Verificarea buletinului (ce face serverul) | 290,6 ms | 283,6 ms | 314,1 ms | 229,6 ms | 314,2 ms |
| Auditul Benaloh (recriptarea opțiunii) | 29,1 ms | 28,4 ms | 31,3 ms | 23,3 ms | 31,4 ms |

Buletinul are 2.189 de octeți. Toate cele 50 de repetări au durat 25,9 s. Telefonul e de ~10 ori mai lent decât Node pe PC (200 ms față de ~20 ms), cum s-a estimat, dar o criptare rămâne în jur de o cincime de secundă: 95% dintre ele au durat sub 217 ms, iar și cea mai lentă (410 ms, un caz izolat) e greu de observat la apăsarea unui buton. Verificarea durează ceva mai mult decât criptarea, ca și pe PC (~25 ms față de ~20 ms): pe lângă dovezi, se verifică și semnătura; pe server ea se face o singură dată per vot, pe mai multe nuclee. Scenariul „2 scrutine pe buletin (4 + 3 opțiuni)” rămâne de măsurat.

Un vot ține scrutinul blocat cât timp face drumurile de sub blocare, iar celelalte voturi la același scrutin așteaptă. De aceea, cu baza la distanță, numărul de voturi pe secundă e limitat de latență, nu de procesor. Cu 4 drumuri de ~55 ms, plafonul e de câteva voturi pe secundă per scrutin. Pentru o facultate ajunge cu mult: 10.000 de voturi într-o zi înseamnă în medie sub 0,2 pe secundă. Pentru alegeri mari, serverul ar sta în același centru de date cu baza (latență sub 1 ms), ca în măsurătorile de mai sus cu PostgreSQL local.

---

# Partea 13. Limitări spuse cinstit și ce ar urma

O lucrare bună spune deschis ce **nu** face sistemul. Iată limitările, grupate.

**Limitări de principiu (asumate, ca la Helios):**

1. **Constrângerea și cumpărarea voturilor.** Cineva poate sta lângă tine când votezi; codul de urmărire nu dezvăluie votul. Revotul (2.19) permite votarea din nou, singur, dar nu ajută dacă cel care constrânge păstrează telefonul până la închidere.
2. **Telefonul alegătorului e de încredere.** Benaloh prinde o aplicație care criptează altceva, dar un telefon infectat ar putea fura credentialul din SecureStore.
3. **Toți trustees împreună** (la t-din-n, oricare t) ar putea decripta orice buletin individual. Secretul votului presupune că **cel mult t − 1 trustees** (la n-din-n, n − 1) conspiră; de aceea trustees se aleg din tabere diferite (comisia, observatorii, reprezentanții candidaților).
4. **Autoritatea de înregistrare** (2.20) nu mai poate fi ocolită de urnă, dar ea însăși, dacă ar fi coruptă, ar putea semna credentiale pentru alegătorii care nu se prezintă. Lista publică de credentiale și numărul public de înregistrări fac frauda vizibilă statistic; separarea reală cere ca autoritatea să fie administrată de altcineva decât urna.
5. **Cine administrează serverul poate afla cine a votat** (nu și cum), pentru că are cheia HMAC și lista importată.

**Limitări ale implementării actuale:**

6. **Pragul t-din-n** e opțional: implicit decriptarea îi cere pe toți. La t-din-n, o contestație dezvăluie public cheia comună dintre doi trustees, deci partea trimisă celui acuzat (pe care acesta o știe oricum); un trustee care ar contesta de multe ori și-ar expune mai multe părți proprii.
7. **NFC pe documente reale:** certificatele CSCA ale României sunt incluse (9.36), iar împotriva cipurilor clonate se folosesc protocoalele ICAO 9303 Active Authentication și Chip Authentication (9.59), cu o limită: Chip Authentication o face telefonul (serverul doar notează rezultatul). La scrutinele „doar NFC”, cipul semnează provocarea serverului chiar la înscriere (9.62). Ce oferă cipul CEI (DG14, DG15) se confirmă pe buletinul real. Lista CSCA trebuie reîmprospătată când România emite un CSCA nou, iar CRL-urile (`npm run crl`) când expiră.
8. **Nivelul „optic”** acceptă orice MRZ cu cifre de control corecte, inclusiv unul printat; la acest nivel, re-înregistrarea permite cuiva care are datele MRZ ale altei persoane să-i înlocuiască credentialul înainte ca aceasta să voteze (vizibil în jurnal). La scrutinele unde contează, comisia bifează acum **„doar NFC”** (9.21) și riscul dispare, cu prețul că fiecare alegător are nevoie de o carte electronică și de un telefon cu NFC.
9. **Mai multe instanțe ale serverului:** provocările și contoarele limitării stricte de rată sunt în baza de date, iar sesiunile merg dacă toate instanțele au același `SESSION_SECRET` (obligatoriu în producție); doar limita generală (600 de cereri pe minut) e numărată separat de fiecare instanță.
10. **Certificatul bazei de date** se verifică singur la Supabase (9.35); la alți furnizori trebuie dat `DATABASE_CA`. Un proiect Supabase gratuit se pune în pauză după o săptămână fără activitate.
11. **Scalare:** verificarea publică merge pe toate nucleele (~6 s la 1.000 de buletine), serverul validează pe toate nucleele (`BALLOT_WORKERS`), iar pachetul de audit se poate descărca în flux; un singur scrutin rămâne totuși serializat de blocarea board-ului (voturile intră pe rând), iar semnăturile nu se verifică în lot.
12. **Codul criptografic are un audit intern** (`docs/AUDIT-CRIPTOGRAFIC.md`, trei probleme reparate) și un al doilea verificator, scris separat în Python după specificație (9.64), **nu și un audit independent**: ambele au fost făcute în cadrul aceluiași proiect. BigInt-ul din JavaScript nu e în timp constant la nivel de procesor.
13. **Testele aplicației mobile** acoperă componentele, nu și ecranele întregi cu navigarea sau modulele native.
14. **De măsurat pe un telefon real:** ecranul „Măsurători” e gata (9.38); rezultatele de pe telefonul autorului urmează să intre în `docs/evaluare`, la fel ca rata de citire corectă a OCR-ului.
15. **Serverul nu e găzduit online** (baza da, pe Supabase, 9.25). Pentru o demonstrație publică e nevoie și de un server (un VPS, Render, Railway), de preferat în aceeași regiune cu baza (eu-west-1), și de reconstruirea APK-ului cu adresa lui.
16. **Doar Android.** Modulele native (cipul, OCR-ul) sunt scrise pentru Android. Pe iPhone, Core NFC poate citi documente ICAO (din iOS 13), dar modulul nu e scris.
17. **Votul de pe calculator** nu există (2.22); s-ar putea adăuga cu un cititor de carduri și certificatul de autentificare al CEI.
18. **Legătura cu lista de la secție** e un fișier CSV încărcat de comisie după închidere, nu o legătură directă cu un registru electoral.
19. **Textul mărit și TalkBack** au teste pe componente; verificarea pe telefon, cu fontul la maxim și cu TalkBack pornit, se face de mână.

**Ce ar urma**, în ordinea valorii pentru lucrare (detaliat în `docs/ANALIZA.md`):

1. măsurătorile de pe telefonul real (ecranul există, 9.38) și găzduirea serverului online;
2. confirmarea pe buletinul real a protecției anti-clonare și, dacă CEI-ul o permite, un server care joacă rolul terminalului (Chip Authentication verificabilă de server);
3. semnăturile verificate în lot;
4. un audit extern al codului criptografic;
5. trecerea la Expo SDK 58 (după susținere, `ANALIZA.md`, punctul 28);
6. aplicația pe iPhone și votul de pe calculator cu cititor de carduri (2.22).

---

# Partea 14. Pregătirea pentru susținere: întrebări și răspunsuri

Întrebări pe care le poate pune comisia de licență, cu răspunsuri scurte pe care le poți dezvolta.

**1. De ce nu e suficient HTTPS? Ce aduce criptarea votului pe telefon?**
HTTPS protejează doar drumul până la server; serverul vede votul în clar. Criptat pe telefon cu cheia trustees, votul nu poate fi citit nici de server, nici de cine administrează baza de date.

**2. Cum numărați voturi pe care nu le puteți citi?**
Prin proprietatea homomorfă a lui ElGamal exponențial: suma criptotextelor e criptarea sumei voturilor. Se adună toate buletinele încă criptate și se decriptează doar totalul fiecărui candidat.

**3. Cine poate decripta un vot individual?**
Niciun trustee singur și nicio parte din ei: cheia e Y = Y₁ + … + Yₙ, iar decriptarea cere toate cele n părți. Toți împreună ar putea, deci secretul presupune cel puțin un trustee onest; de aceea trustees vin din tabere diferite. În plus, programul trustee-ului decriptează doar agregatul, după ce verifică tot board-ul.

**4. Ce e o dovadă zero-knowledge și de ce aveți nevoie de ea?**
O dovadă că o afirmație e adevărată fără să dezvăluie nimic în plus. Fără ea, un alegător ar putea cripta „5 voturi pentru Ana” sau „−3 pentru Bogdan”, iar serverul n-ar observa, pentru că nu vede votul. Cu dovezile 0/1 și cu dovada sumei, fiecare buletin e garantat valid, fără să se afle pe cine votează.

**5. Ce înseamnă Fiat-Shamir?**
O dovadă interactivă (angajament, provocare, răspuns) devine neinteractivă dacă provocarea e hash-ul datelor publice. În hash intră și contextul (scrutinul, credentialul, poziția), deci o dovadă nu poate fi copiată în alt buletin.

**6. Ce împiedică un alegător să voteze de două ori?**
O singură înregistrare activă per HMAC(CNP), un singur vot per credential (blocarea rândului scrutinului plus constrângerea `UNIQUE` din baza de date, testate cu două voturi trimise simultan), iar verificatorul public verifică din nou.

**7. Cum știe alegătorul că votul lui a fost numărat?**
Primește un cod de urmărire (hash-ul intrării lui de pe board), își găsește buletinul pe board, iar telefonul recalculează amprentele. Agregatul e suma tuturor buletinelor de pe board, iar oricine o poate recalcula; decriptarea vine cu dovezi. Deci votul de pe board e sigur în total.

**8. Ce se întâmplă dacă serverul modifică un vot după ce a fost trimis?**
Lanțul de hash-uri se rupe, iar codul de urmărire al alegătorului nu mai corespunde. Dacă serverul ar reface tot lanțul de după vot, hash-ul publicat independent de comisie n-ar mai corespunde. Testul e2e și demonstrația 5 arată exact asta: verificatorul indică buletinul modificat.

**9. De ce ristretto255 și nu RSA?**
ElGamal pe curbe eliptice dă chei și criptotexte mici (32 de octeți), operații rapide și, mai ales, proprietatea homomorfă aditivă de care e nevoie la numărare. Ristretto255 elimină capcanele de cofactor ale curbei 25519 și e standardizat (RFC 9496). RSA-ul „de manual” e determinist, deci voturile se pot ghici (demonstrația 2).

**10. De ce ElGamal „exponențial”?**
Pentru că votul stă în exponent (m·G): așa, suma criptotextelor dă suma voturilor. Prețul e că la decriptare se obține T·G, nu T, dar T e mic (cel mult numărul de alegători) și se află prin baby-step giant-step în milisecunde.

**11. Dacă puteți afla T din T·G, de ce nu se poate afla și cheia secretă din Y?**
Pentru că T ≤ numărul de alegători (√10.000 = 100 de pași), iar cheia e un număr de 252 de biți (2¹²⁶ pași, imposibil). Demonstrația 3 pune cifrele alături.

**12. De ce HMAC pentru CNP și nu criptare?**
Serverul nu are nevoie să afle CNP-ul înapoi, doar să compare. HMAC e o amprentă într-un singur sens; fără cheie, nu se poate nici calcula, nici inversa. SHA-256 simplu s-ar sparge prin încercări, pentru că CNP-urile sunt puține (demonstrația 1: 68 ms).

**13. Ce garantează Passive Authentication? Dovedește că persoana e titularul actului?**
Garantează că datele de pe cip au fost scrise și semnate de stat și n-au fost modificate. Nu dovedește că persoana care ține actul e titularul (nu se verifică biometria) Împotriva unui cip clonat, aplicația cere cipului să-și dovedească cheia secretă (Chip Authentication sau Active Authentication, 9.59). CAN-ul cere oricum accesul fizic la card.

**14. De ce două niveluri de încredere?**
Pentru că nu toți studenții au carte electronică de identitate. Nivelul „optic” (OCR) e mai slab, iar sistemul îl marchează separat, ca să fie vizibil câte înregistrări au fost făcute așa; o înregistrare NFC nu poate fi înlocuită printr-una optică.

**15. Ce e provocarea Benaloh și de ce nu poate trișa aplicația?**
După criptare, alegătorul poate cere ca aplicația să dezvăluie numerele aleatoare; oricine recriptează și compară. Buletinul auditat se aruncă. Aplicația nu știe dinainte care buletin va fi auditat, deci, dacă trișează, riscă să fie prinsă de fiecare dată.

**16. Ce se întâmplă dacă alegătorul își pierde telefonul?**
Dacă n-a votat, se înregistrează din nou de pe alt telefon, iar credentialul vechi devine inutilizabil. Dacă a votat, votul lui e deja pe board; nu mai poate vota a doua oară.

**17. Ce se întâmplă dacă un trustee își pierde cheia?**
Cu schema n-din-n, rezultatul nu se mai poate decripta. De aceea fișierul de cheie se poate cripta cu o parolă și păstra în mai multe copii. Soluția de fond e t-din-n.

**18. Poate serverul să voteze în locul celor care nu votează?**
Doar dacă inventează și înregistrări. Fiecare buletin trebuie semnat de un credential din lista publică, iar numărul de înregistrări e public. E protecția parțială descrisă în lucrare; protecția completă cere o autoritate de înregistrare separată (Belenios).

**19. Votul e anonim? Cine știe că am votat?**
Conținutul votului e secret. Faptul că ai votat (participarea) îl poate afla cine administrează serverul, ca la votul pe hârtie, unde lista semnată arată cine a venit.

**20. Ce se întâmplă la ora închiderii?**
Serverul refuză orice vot după `closesAt`, închide singur scrutinul (verifică la fiecare minut) și publică agregatul. Verificatorul verifică faptul că niciun buletin nu are ora în afara intervalului.

**21. Cât de rapid e sistemul?**
Criptarea unui buletin durează ~20 ms; serverul validează ~40 de buletine pe secundă pe un fir, iar cu `BALLOT_WORKERS` pe toate nucleele (pe 16 nuclee, votul dus-întors scade de la 487 la 98 ms la 16 voturi simultane); verificarea publică ia ~24 ms per buletin pe un fir (4 minute la 10.000), dar se împarte pe toate nucleele: ~6 s în loc de ~30 s la 1.000 de buletine, pe un PC cu 8 nuclee. Pentru o facultate (10.000 de voturi într-o zi, sub 0,2 pe secundă în medie) e suficient. Cu baza pe Supabase, departe de server, limita o dă latența rețelei: ~2,7 voturi pe secundă per scrutin după optimizare (Partea 12).

**22. Cum ați testat?**
318 teste automate, dintre care 66 pornesc serverul real pe PostgreSQL (inclusiv conexiuni tăiate intenționat din bază și trustees t-din-n prin CLI-ul real), 10 verifică lucrul în paralel pe fire reale, 33 verifică site-ul (cele mai multe îl folosesc ca un om, într-un browser simulat), iar 33 testează aplicația mobilă; cinci demonstrații de atac; simulări cu 100, 1.000 și 10.000 de alegători, în care rezultatul publicat a fost egal cu voturile simulate și verificatorul a trecut; GitHub Actions rulează totul la fiecare modificare; tot sistemul pornit în Docker, prin HTTPS.

**23. De ce TypeScript peste tot?**
Ca o dovadă generată pe telefon să fie verificată de exact același cod pe server și la audit. Două implementări ale aceleiași matematici, în limbaje diferite, ar putea diferi într-un detaliu.

**24. Prin ce diferă de Helios și Belenios?**
Folosește aceleași idei (numărare homomorfă, dovezi ZK, verificare publică), dar adaugă identitatea cu actul național (OCR și NFC cu Passive Authentication) și protecția CNP-ului prin HMAC. Belenios are, în plus, o autoritate de credentiale separată, pe care proiectul o are doar ca extensie viitoare.

**25. De ce nu blockchain?**
Proprietatea necesară (istoria nu se poate rescrie fără să se observe) o dau lanțul de hash-uri și hash-ul publicat independent, fără costul, consumul și complexitatea unui blockchain.

**26. Ce s-ar întâmpla la 100.000 de alegători?**
Serverul ar face față votului (în medie, câteva voturi pe minut), dar verificarea publică ar dura ~40 de minute pe un singur fir. Verificarea în paralel (făcută: `worker_threads` și Web Workers) o reduce de ~5 ori pe un PC obișnuit, deci la ~8 minute; restul ar veni din semnăturile verificate în lot și din descărcarea pachetului de audit pe bucăți.

**27. Ce ați face diferit dacă ați reîncepe?**
Un răspuns onest: aș pune de la început t-din-n și o autoritate de înregistrare separată, și aș scrie testele de interfață odată cu interfețele (site-ul le are acum, 9.20; aplicația mobilă încă nu).

**28. Cum ați accelerat verificarea publică și de ce nu e de 16 ori mai rapidă pe 16 nuclee?**
Buletinele sunt independente, deci semnăturile, dovezile și agregatul lor se verifică pe bucăți, pe mai multe fire (`worker_threads` în Node, Web Workers în browser); doar lanțul de hash-uri, care leagă fiecare intrare de cea dinainte, rămâne pe firul principal. Rezultatele se pun la loc în ordinea board-ului, deci raportul e identic, lucru verificat în teste. Accelerarea e de ~5 ori, nu 16: cele 16 nuclee „logice” sunt 8 fizice cu hyperthreading, pornirea firelor costă ~0,25 s, iar partea secvențială (lanțul, combinarea) rămâne (legea lui Amdahl).

**29. Poate comisia să scoată pe cineva din listă după ce a votat? Sau să „șteargă” un vot?**
Nu. Scoaterea din listă (9.18) refuză persoanele care au votat deja: votul lor e pe board, iar board-ul e append-only (un trigger în baza de date refuză orice modificare sau ștergere) și legat prin hash-uri. Cine n-a votat poate fi scos, iar credentialul lui dispare din lista publică; acțiunea apare în jurnalul de audit, cu numele membrului comisiei, dar fără CNP-uri.

**30. Cum vă apărați de cineva care printează MRZ-ul altei persoane?**
Prin două lucruri. Înregistrarea prin OCR e marcată public drept „optică”, separat de cea prin NFC. Iar la scrutinele unde contează, comisia bifează „doar NFC” (9.21): serverul refuză atunci orice înregistrare prin scanare, iar datele de pe cip sunt semnate de stat și verificate prin Passive Authentication, deci nu pot fi printate sau inventate.

**31. Ce e procesul-verbal și de ce e util?**
O pagină de tipărit (sau de salvat ca PDF) cu tot ce e public despre scrutin: parametrii, participarea, rezultatul, hash-ul board-ului și verificarea publică rulată chiar atunci, în browser (9.22). Comisia îl semnează ca pe un proces-verbal obișnuit, dar cifrele din el pot fi reverificate oricând de oricine.

**32. De ce Supabase și nu Firebase?**
Pentru că integritatea votului stă în garanțiile unei baze relaționale: `UNIQUE` (un singur vot per credential), chei străine (vot doar de la un credential înregistrat, înregistrare doar pentru cineva de pe listă), blocarea rândului scrutinului (ordinea de pe board) și trigger-e (board-ul append-only). Firestore, baza principală din Firebase, e o bază de documente, fără ele; ar fi trebuit refăcute în cod, mai slab. Varianta PostgreSQL din Firebase e gratuită doar ca probă de 90 de zile. Supabase e PostgreSQL obișnuit: același cod merge și pe un PostgreSQL local, iar baza nu e legată de un furnizor (9.25).

**33. Datele de pe Supabase nu sunt expuse prin API-ul lui public?**
Nu. Pe toate tabelele e pornit Row Level Security, fără nicio regulă care să permită ceva. Încercat cu cheia publică a proiectului: fiecare tabelă întoarce o listă goală, iar o inserare e refuzată. Doar serverul, conectat ca proprietar al tabelelor, vede datele. Security Advisor-ul din Supabase raportează 0 erori și 0 avertismente (9.25).

**34. Ce se întâmplă dacă pică legătura cu baza în mijlocul unui vot?**
Tranzacția votului eșuează întreagă (ROLLBACK): votul fie e pe board cu tot ce ține de el, fie nu e deloc. Serverul nu se oprește (9.26), iar dacă răspunsul s-a pierdut după ce votul a intrat, aplicația își recuperează chitanța de pe board, după credential, și verifică local lanțul și semnătura (9.27). Un test taie intenționat conexiunile serverului din PostgreSQL ca să dovedească asta.

**35. Ce se întâmplă dacă un trustee își pierde cheia?**
La un scrutin n-din-n, rezultatul nu mai poate fi decriptat. De aceea comisia poate alege un prag t-din-n (de exemplu 2 din 3): cheia se generează distribuit (Pedersen, cu angajamente Feldman), fiecare trustee primește o parte, iar oricare t părți refac decriptarea prin interpolare Lagrange, fără ca vreodată cheia întreagă să existe undeva. t − 1 trustees nu pot afla nimic.

**36. Cum știți că un trustee n-a trimis o parte greșită la generarea cheii?**
Fiecare parte se verifică față de angajamentele publice ale celui care a trimis-o (fᵢ(j)·G = Σ Cᵢₖ·jᵏ). Dacă nu corespunde, destinatarul publică cheia comună cu dovada Chaum-Pedersen că e corectă; oricine deschide atunci partea și vede cine a greșit. Partea se anulează și se retrimite.

**37. Ce face revotul împotriva constrângerii?**
Dacă cineva te forțează să votezi într-un fel, poți vota din nou mai târziu, singur; se numără doar ultimul vot. Cel care te-a constrâns nu poate ști dacă votul lui a rămas cel numărat. E modelul din Estonia. Nu ajută dacă telefonul îți e luat până la închidere.

**38. Ce împiedică serverul să adauge alegători inventați?**
Autoritatea de înregistrare, separată de urnă, semnează fiecare credential; urna are doar cheia ei publică, deci nu poate semna, și refuză credentialele nesemnate, iar verificatorul public cere semnătura pentru fiecare. Un administrator al bazei care inserează o înregistrare e prins (testul e2e o face).

**39. Cum verifică serverul o carte de identitate reală?**
Prin Passive Authentication, până la certificatul CSCA al României. Certificatele sunt luate din lista publică a Germaniei (BSI), a cărei semnătură am verificat-o până la CSCA-ul german, confruntând amprenta lui cu cea publicată de BSI (`apps/backend/csca/README.md`).

**40. Se pot vota două organe deodată?**
Da: un buletin poate avea mai multe scrutine (Consiliu și Senat), cu o singură înregistrare și un singur vot. Dovada că „s-a ales exact o opțiune” se face separat pentru fiecare scrutin.

**41. De ce aplicația nu are cont cu email și parolă?**
Pentru că ar fi mai slab și mai riscant. Contul e chiar buletinul: îl citești o dată, cu cipul (semnat de stat) sau cu camera, iar aplicația îl ține criptat pe telefon. O parolă identifică mai slab decât cartea electronică, se poate ghici sau fura, iar serverul ar trebui să păstreze o bază de emailuri și parole de apărat (și de declarat, după GDPR). Și nici așa cheia de vot n-ar putea sta pe server: cine are cheia poate vota în locul tău. Așa fac și sistemele reale: Estonia folosește cartea de identitate, nu conturi.

**42. Aplicația pe care o arătați merge fără server. Nu e doar o simulare?**
Nu. Rulează **același cod de server** (aceleași reguli și aceeași criptografie), doar că în aplicație: voturile sunt criptate cu ElGamal, dovezile se verifică, rezultatul iese din decriptarea totalului, iar registrul trece verificatorul public. Diferențele, spuse în aplicație: datele stau pe telefon, orice buletin valid se poate înscrie (pe serverul real, lista o importă comisia), iar trustees sunt simulați. Pentru o instalare reală se schimbă doar adresa serverului, din Profil → Server, iar serverul (NestJS + PostgreSQL, cu baza pe Supabase) e gata și testat (45 de teste pe PostgreSQL).

**43. Se poate debloca aplicația cu recunoașterea feței?**
Aplicația folosește dialogul de deblocare al Android-ului: amprentă, față sau PIN, după ce oferă telefonul. Nu face recunoaștere facială proprie: nu vede nicio imagine, primește doar „da” sau „nu” de la sistem. Cere nivelul „weak” de biometrie, deci fața apare acolo unde Android o oferă aplicațiilor; pe multe telefoane, inclusiv unele modele Samsung, recunoașterea facială deblochează doar ecranul, iar aplicațiile primesc amprenta și PIN-ul.

**44. Ce se întâmplă dacă îmi pierd telefonul?**
Cine îl găsește nu poate deschide aplicația fără amprenta, fața sau PIN-ul tău. Pe un telefon nou îți faci profilul din nou: dacă n-ai votat încă, înscrierea nouă înlocuiește cheia veche (cea de pe telefonul pierdut devine invalidă); dacă ai votat, votul rămâne în registru și se numără. Chitanța o poți căuta oricând după codul de urmărire, dacă l-ai păstrat.

**45. Cum ar arăta trecerea la producție?**
Serverul se pune pe o mașină a instituției (sau în cloud, cu Docker Compose și HTTPS, 10.5), baza rămâne pe PostgreSQL (Supabase sau a instituției), autoritatea de înregistrare rulează separat, comisia importă lista alegătorilor, iar în aplicație se alege serverul (sau se construiește APK-ul cu el ca implicit). Nu se schimbă nimic în cod.

**46. Ce sunt cifrele de la „Ce primește serverul”?**
Începutul criptotextelor reale ale buletinului tău, exact ce pleacă spre server: câte unul pentru fiecare opțiune, iar din fiecare, primele cifre ale celor două puncte de pe curbă, r·G și m·G + r·Y (m e 1 la opțiunea aleasă și 0 la celelalte, r e un număr aleator nou). Fără cheia secretă, pe care n-o are nimeni întreagă, toate arată la fel de aleator, deci nu se poate spune care e 1. Amestecarea de pe ecran e doar efectul vizual cât durează criptarea; cifrele care rămân sunt cele adevărate (un test automat verifică asta). Cine vrea dovada completă face auditul Benaloh, din „Detalii tehnice”.

**47. Animațiile nu încetinesc aplicația?**
Nu. Rulează pe firul nativ al telefonului (`Animated` din React Native, fără biblioteci în plus), separat de criptare, și durează sub o secundă. Dacă alegătorul a cerut „mai puține animații” în setările de accesibilitate, ele se opresc și totul apare direct. Ele au și un rost: arată ce se întâmplă (votul care devine numere aleatoare, pașii verificării unul câte unul), nu doar decorează.

**48. De ce o ștampilă și de ce fontul ăsta?**
Ștampila „VOTAT” e gestul pe care îl știe orice alegător din România. Îl ajută să înțeleagă din prima ce face pe ecran: alege o căsuță și o ștampilează. La „Ai votat!”, ștampila mare confirmă votul în același limbaj. Fontul, Atkinson Hyperlegible, a fost desenat de Braille Institute pentru cititorii cu vedere slabă. Un vot trebuie să poată fi folosit de oricine, iar codurile de urmărire se compară caracter cu caracter, deci 0 și O, 1 și l nu trebuie să se confunde. Tema întunecată urmează telefonul sau se alege din Profil.

**49. De ce arată site-ul așa și cum ați gândit interfața?**
Site-ul are trei feluri de vizitatori: alegătorul care își caută votul, observatorul care verifică rezultatul și comisia. Pentru primii doi, pagina de start spune ideea într-o frază și arată direct registrul public, ca un lanț; după numărare, pagina scrutinului se deschide pe rezultat, iar verificarea completă e un singur buton. Identitatea vizuală e aceeași cu a aplicației: fontul Atkinson Hyperlegible, desenat pentru vedere slabă, și „cerneala pe hârtie”, cu un singur element îndrăzneț, ștampila „VERIFICAT”. Restul ține de standarde: merge pe telefon (bara de sus pe două rânduri, tab-uri care se derulează, coloane ascunse), cu tastatura (focus vizibil, „Sari la conținut”, tab-urile cu săgețile, după WAI-ARIA) și cu cititoare de ecran (etichete, roluri), are contrast de cel puțin 4,5:1 în tema luminoasă și în cea întunecată (aceasta după standardul Material Design), iar adresa păstrează tab-ul ales, deci linkurile și butonul „Înapoi” fac ce se așteaptă.

**50. Ce sunt dungile colorate de lângă coduri?**
Amprenta de culoare a hash-ului: patru culori calculate din primii octeți ai codului, aceleași în aplicație și pe site. Alegătorul își găsește buletinul în registrul public dintr-o privire, comparând culorile de pe chitanță, iar lanțul se vede singur: „hash-ul anterior” al unui buletin are culorile buletinului de dinainte. Ideea e cea a imaginilor „randomart” ale cheilor SSH: oamenii compară mai ușor culori decât 64 de caractere. Nu înlocuiește verificarea: dovada rămâne codul întreg, pe care aplicația și verificatorul îl compară caracter cu caracter.

**51. De ce tema întunecată arată așa?**
Urmează standardul Material Design (Google), apropiat de ghidul Apple: fundal gri închis neutru (#121212), suprafețe mai deschise cu cât sunt mai ridicate, culoarea principală desaturată, cu text închis pe butoane, și contrast de cel puțin 4,5:1. Albastrul saturat al mărcii rămâne doar pe siglă. Tema urmează sistemul sau se alege din butonul din bara de sus (pe telefon, din Profil).

**52. Ce faceți dacă un membru al comisiei își pierde token-ul sau pleacă?**
Din „Membri”, administratorul îi revocă token-ul (cu confirmare, pentru că revocarea e definitivă) și, dacă e nevoie, îi creează unul nou. Serverul păstrează doar hash-ul token-urilor, deci nici administratorul nu poate vedea un token vechi; cel nou se afișează o singură dată, cu butonul „Copiază”, și se transmite pe un canal separat. Jurnalul de audit reține cine a creat și cine a revocat fiecare membru.

**53. Ce arată verificarea publică dacă votul e încă deschis?**
Verifică tot ce s-a publicat până atunci: cheile trustees, lanțul de hash-uri al registrului, semnăturile și credentialele, dovezile zero-knowledge ale fiecărui buletin. Agregatul și decriptarea nu există încă, deci acești doi pași apar ca „săriți”, iar verdictul e „Registrul e corect, până acum”, nu „Rezultatul e corect”. Oricine poate rula verificarea de mai multe ori în timpul votului; după numărare, aceeași verificare trece prin toți cei șase pași.


**54. De ce nu se poate vota de pe calculator?**
Pentru că identitatea sigură vine din cipul buletinului, iar cipul îl citește telefonul prin NFC, fără alt aparat; calculatoarele nu au NFC, iar browserele nu pot vorbi cu cipul unui document de identitate. Pe calculator ar rămâne doar CNP-ul scris de mână, pe care îl poate ști și altcineva. Apoi, cheia de vot stă pe telefon, în zona protejată a sistemului, deblocată cu amprenta; într-un browser ar fi mult mai expusă, mai ales pe un calculator folosit de mai mulți. Calculatorul nu e exclus: verificarea, rezultatul, procesul-verbal și panoul comisiei merg pe calculator. Votul de pe calculator s-ar putea adăuga cu un cititor de carduri și PIN-ul buletinului, ca în Estonia, dar cere un aparat pe care puțini îl au (2.22).

**55. Cum se adaptează aplicația pentru cei neexperimentați cu tehnologia?**
Întâi, nu sunt obligați să o folosească: votul electronic e un canal în plus, iar votul la secție rămâne. Pentru cine o folosește: fără cont și parolă (buletinul se citește o dată, înscrierea e o atingere), buletinul arată ca pe hârtie, cu ștampila „VOTAT”, iar verificarea se face singură. Fontul e desenat pentru vedere slabă, textul mărit din setările telefonului se aplică până la dublu, TalkBack citește butoanele, câmpurile și pașii, iar pentru citirea cipului există un ecran de ajutor, pas cu pas, cu butonul spre setările NFC și cu variantele fără cip (2.22).

**56. Ce împiedică pe cineva să voteze și din aplicație, și la secție?**
Votul electronic se închide înainte de ziua votului la secție. După închidere, comisia încarcă lista de la secție în panou, iar serverul îi spune care persoane au votat electronic, ca să fie tăiate de pe listă. Serverul spune doar dacă cineva a votat, niciodată cu cine, ca lista semnată de la secție. Lista nu se poate cere în timpul votului, ca nimeni să nu poată urmări cine a votat deja, și fiecare cerere apare în jurnalul de audit (2.22).


**57. Cum știți că datele citite prin NFC nu vin de pe un cip copiat?**
Passive Authentication arată doar că datele sunt cele scrise de stat; ele se pot copia pe alt cip. Cipul original are însă o cheie privată care nu se poate citi. Cu DG15, cipul semnează o provocare aleatoare, iar serverul verifică semnătura cu cheia din DG15, semnată de stat în SOD. Cu DG14, telefonul face Chip Authentication: cheile canalului se schimbă pe baza cheii cipului, iar o citire cu cheile noi reușește doar pe cipul original. Rezultatul apare în aplicație („Cip original”) și în jurnalul serverului. Limita: Chip Authentication o face telefonul, deci serverul o notează, nu o reface.

**58. Cine a auditat criptografia?**
Există un audit intern, cu metoda și rezultatele scrise în `docs/AUDIT-CRIPTOGRAFIC.md`: codul citit linie cu linie față de standarde, atacurile cunoscute din Helios și Belenios căutate pe rând, câte un test pentru fiecare problemă. A găsit și a reparat trei lucruri, cel mai important fiind un buletin vechi pus din nou în registru la revot. Bibliotecile de bază (`@noble/*`) au audituri externe publicate. Un audit independent al codului proiectului rămâne recomandat înainte de alegeri reale.

**59. De ce un al doilea verificator, în Python?**
Un verificator care folosește aceleași funcții ca serverul ar repeta orice greșeală a lor. Protocolul e scris complet în `docs/SPECIFICATIE.md`, iar verificatorul din `tools/verifier-python` a fost scris doar după document, în alt limbaj, fără cod comun (ristretto255 și Ed25519 de la zero). Pe vectorii de test generați din implementarea reală (două scrutine complete și 30 de variante stricate), cele două verificatoare dau exact același verdict, pas cu pas; în CI, cel în Python verifică și un scrutin desfășurat pe serverul real. La scriere a găsit trei probleme mici (de exemplu certificatele autorității de timp de test, care nu erau DER), toate reparate. Oricine poate scrie un al treilea verificator după același document și îl poate verifica pe aceiași vectori.

---

# Partea 15. Glosar

| Termen | Ce înseamnă |
| --- | --- |
| **AES-256-GCM** | Criptare simetrică (aceeași cheie criptează și decriptează) care detectează și orice modificare a datelor. Folosită la fișierul de cheie al trustee-ului. |
| **Agregat** | Suma criptotextelor tuturor buletinelor, câte una per opțiune. Criptează totalul fiecărui candidat. |
| **Angajament (Feldman)** | Valoare publică Cₖ = aₖ·G care „promite” un coeficient al polinomului fără să-l dezvăluie; cu ele oricine verifică o parte a cheii t-din-n. |
| **API** | Lista de operații pe care serverul le oferă programelor (rutele HTTP). |
| **Append-only** | Se poate doar adăuga, nu modifica sau șterge. Board-ul e append-only. |
| **Audit Benaloh** | Vezi *provocarea Benaloh*. |
| **Autoritate de înregistrare** | Serviciul, separat de urnă, care verifică identitatea și semnează fiecare credential înregistrat (2.20). |
| **Baby-step giant-step (BSGS)** | Algoritm care află un număr mic T din T·G în aproximativ √T pași. |
| **Serverul integrat (mock)** | Varianta serverului care rulează în aplicație sau în browser (`packages/api/src/mock`), cu aceleași reguli și criptografia reală, cu datele păstrate pe dispozitiv; până pe 3 dec. se numea „backend simulat”. Folosit pentru demonstrații fără server („Mod demonstrativ”). |
| **Ballot stuffing** | Adăugarea de buletine false, de exemplu în numele celor care nu votează. |
| **Bulletin board (board)** | Registrul public al tuturor buletinelor criptate, legate între ele prin hash-uri. |
| **Caddy** | Server web care face HTTPS automat; în proiect, primește traficul pe portul 443 și îl trimite site-ului și serverului. |
| **CAN** | *Card Access Number*: cele 6 cifre tipărite pe fața CEI, necesare pentru PACE. |
| **CEI** | Cartea electronică de identitate, cu cip. |
| **Chaum-Pedersen** | Dovadă zero-knowledge că două puncte au același multiplicator față de două baze. Folosită la suma buletinului și la decriptarea parțială. |
| **Active Authentication** | Protocol ICAO prin care cipul semnează o provocare cu cheia lui privată (cheia publică e în DG15); dovedește că nu e o copie. Semnătura se verifică pe server. |
| **Chip Authentication** | Protocol ICAO prin care telefonul și cipul schimbă cheile canalului pe baza cheii statice a cipului (DG14); doar cipul original le poate calcula, deci nu e o copie. |
| **CI** | *Continuous Integration*: rularea automată a testelor la fiecare modificare (GitHub Actions). |
| **Cifră de control** | O cifră calculată din celelalte, care prinde greșelile de citire (la CNP și în MRZ). |
| **CLI** | Program din linia de comandă (terminal): `evoting-trustee`, `evoting-verify`, `evoting-simulate`. |
| **CNP** | Codul numeric personal, 13 cifre. |
| **Cod de urmărire** | Hash-ul intrării alegătorului de pe board; cu el își caută buletinul. |
| **Comisie / observator** | Cele două roluri ale membrilor comisiei: primul poate face orice, al doilea doar citește. |
| **Container / imagine (Docker)** | Imaginea e un program împachetat cu tot ce-i trebuie; containerul e imaginea pornită. |
| **Contestație (t-din-n)** | Dovada publică, depusă de un trustee, că partea primită de la altul nu corespunde angajamentelor lui. |
| **Context (Fiat-Shamir)** | Datele care intră în hash-ul unei dovezi (scrutin, credential, poziție), ca dovada să nu poată fi copiată în alt loc. |
| **CORS** | Regula browserului care spune ce site-uri au voie să cheme API-ul; serverul declară originile permise (`CORS_ORIGINS`). |
| **Credential** | Perechea de chei Ed25519 a alegătorului, generată pe telefon. Cheia publică e pe server, cea secretă rămâne pe telefon. |
| **Criptotext** | Rezultatul criptării; la ElGamal, perechea (A, B). |
| **CSCA / DSC** | Certificatul rădăcină al statului emitent / certificatul care semnează SOD-ul unui document. |
| **CSCA Master List** | Listă semnată cu certificatele CSCA ale mai multor state (ICAO 9303-12); proiectul folosește lista publică a Germaniei. |
| **CSV** | Fișier text cu valori separate prin virgulă; lista de eligibili e un CSV cu un CNP pe linie. |
| **DG1 / SOD** | Grupul de date cu MRZ-ul / obiectul cu amprentele grupurilor de date, semnat de stat. Ambele citite de pe cip. |
| **Docker Compose** | Pornirea mai multor containere legate între ele dintr-un singur fișier (`docker-compose.yml`). |
| **Dovadă zero-knowledge (ZK)** | Dovadă că o afirmație e adevărată, fără să dezvăluie nimic altceva. |
| **Draft / open / closed / tallied** | Stările scrutinului: configurare, vot deschis, vot închis, rezultat publicat. |
| **Ed25519** | Algoritm de semnătură digitală, folosit pentru credentiale. |
| **ElGamal exponențial** | Criptarea folosită pentru voturi: Enc(m) = (r·G, m·G + r·Y). Suma criptotextelor criptează suma voturilor. |
| **End-to-end (verificabilitate)** | Votul se poate verifica de la un capăt la altul: criptat cum a vrut alegătorul, înregistrat cum l-a trimis, numărat cum a fost înregistrat. |
| **Expo / React Native** | Platforma și cadrul cu care e scrisă aplicația mobilă, în TypeScript. |
| **Fiat-Shamir** | Transformarea unei dovezi interactive în una neinteractivă: provocarea devine hash-ul datelor publice. |
| **Genesis (hash)** | Hash-ul de pornire al lanțului, derivat din ID-ul scrutinului. |
| **Grup / punct / scalar** | Mulțimea în care se fac calculele (ristretto255) / elementele ei / numerele cu care se înmulțesc punctele. |
| **Guard** | În NestJS, clasa care decide dacă o cerere are voie la o rută (`AdminGuard`, `CommissionGuard`). |
| **Hash** | Amprentă de lungime fixă a unui text; proiectul folosește SHA-256. |
| **Hash publicat independent** | Perechea `poziție:hash` a ultimei intrări, publicată de comisie în afara serverului, ca istoria board-ului să nu poată fi rescrisă. |
| **Helmet** | Bibliotecă ce adaugă antetele de securitate HTTP. |
| **Hex** | Scrierea octeților cu caracterele 0–9 și a–f, câte două per octet. |
| **HMAC** | Hash cu cheie secretă; fără cheie, amprenta nu se poate calcula. |
| **Homomorfă (proprietate)** | Operația pe criptotexte corespunde unei operații pe mesaje: suma criptotextelor criptează suma voturilor. |
| **HSTS** | Antet care obligă browserul să folosească doar HTTPS pentru acel site. |
| **HTTPS / TLS** | HTTP criptat; TLS e protocolul de criptare. |
| **Interpolare Lagrange** | Refacerea valorii unui polinom în 0 din t puncte ale lui; la t-din-n, combinarea decriptărilor parțiale. |
| **jsdom** | Un browser simulat în Node, folosit de testele site-ului: pagina există doar în memorie, fără ecran. |
| **JSON canonic** | JSON cu cheile sortate și fără spații, ca același obiect să dea mereu același hash. |
| **Jurnal de audit** | Lista acțiunilor (cine, ce, când), vizibilă comisiei. |
| **Logaritm discret** | Problema găsirii lui x din x·G; practic imposibilă pentru x mare. Pe ea se bazează securitatea. |
| **Migrare** | Fișier SQL care creează sau modifică tabelele; se aplică automat, o singură dată. |
| **Monorepo / workspaces** | Mai multe pachete într-un singur depozit git, instalate și legate împreună de npm. |
| **MRZ** | *Machine Readable Zone*: rândurile cu `<<<` de pe act. |
| **n-din-n** | Schema în care decriptarea cere toți cei n trustees. |
| **NDJSON** | JSON pe linii: câte un obiect pe rând, citit pe măsură ce sosește. Formatul pachetului de audit în flux. |
| **NestJS** | Cadrul cu care e scris serverul (controllere, servicii, guard-uri, module). |
| **NFC** | Comunicare fără fir la câțiva centimetri; telefonul citește cipul CEI. |
| **Nonce** | Număr aleator folosit o singură dată (la provocarea de autentificare). |
| **OCR** | Recunoașterea textului dintr-o imagine. |
| **Optic / criptografic** | Nivelul de încredere al înregistrării: prin OCR (MRZ citit din fotografie) sau prin NFC (datele semnate de stat, verificate). |
| **PACE** | Protocolul care deschide un canal criptat între telefon și cip, pe baza CAN-ului. |
| **Passive Authentication** | Verificarea semnăturii statului pe datele cipului (SOD → DSC → CSCA). |
| **PKI de test** | Un CSCA și un DSC „de laborator” pentru cipuri simulate; nu au legătură cu certificatele reale. |
| **PostgreSQL** | Baza de date a serverului. |
| **Proces-verbal** | Documentul de tipărit al scrutinului (`/scrutin/:id/proces-verbal`): parametrii, participarea, rezultatul, hash-ul board-ului și verificarea publică. |
| **Provocare (challenge)** | Număr aleator trimis de server, pe care telefonul îl semnează ca să dovedească posesia cheii. |
| **Provocarea Benaloh** | Auditul unui buletin prin dezvăluirea numerelor aleatoare; buletinul auditat se aruncă. |
| **Re-înregistrare** | Înlocuirea credentialului unei persoane care n-a votat încă (alt telefon), la același nivel de încredere sau mai mare. |
| **Revot** | „Ultimul vot contează”: alegătorul poate vota din nou, iar la numărare intră doar ultimul lui buletin (2.19). |
| **Ristretto255** | Grupul de ordin prim (RFC 9496), construit peste Curve25519, în care se fac toate calculele. |
| **Rută** | O adresă a API-ului cu o metodă HTTP, de exemplu `POST /elections/:id/ballots`. |
| **Schnorr (dovadă)** | Dovadă zero-knowledge că știi x pentru Y = x·G; folosită la cheile trustees. |
| **Scrutin de pe buletin (contest)** | Unul dintre organele votate pe același buletin (de exemplu Senatul), cu opțiunile și dovada sumei lui (2.18). |
| **scrypt** | Funcție care obține o cheie dintr-o parolă, lentă intenționat, ca ghicirea parolei să fie scumpă. |
| **SecureStore** | Stocarea criptată de pe telefon (cu cheie din Android Keystore). |
| **Sesiune** | Token semnat de server, valabil 10 minute, care permite trimiterea buletinului. |
| **SHA-256 / SHA-512** | Funcții hash standard, cu amprente de 32, respectiv 64 de octeți. |
| **Specificația** | Descrierea completă a protocolului (`docs/SPECIFICATIE.md`), din care se poate scrie un verificator fără să citești codul (9.64). |
| **Supabase** | Serviciu care oferă PostgreSQL găzduit. |
| **t-din-n** | Schema în care oricare t din n trustees pot decripta (extensie viitoare). |
| **t-din-n (prag)** | Oricare t din cei n trustees pot decripta rezultatul; t − 1 nu pot afla nimic (2.17). |
| **Timp constant (comparație)** | Comparație a cărei durată nu depinde de conținut, ca un atacator să nu afle nimic din timpul de răspuns. |
| **Token** | Șir secret care dă acces (comisie, membru, trustee); serverul păstrează doar SHA-256 al lui. |
| **Tranzacție** | Grup de operații pe baza de date care reușesc toate sau niciuna. |
| **Trigger** | Regulă a bazei de date care rulează automat la o operație; aici, refuză modificarea board-ului. |
| **Trustee** | Deținătorul unei părți din cheia de decriptare. |
| **TypeScript** | JavaScript cu tipuri; limbajul întregului proiect, în afară de modulele Kotlin și de verificatorul independent (Python). |
| **Vectori de test** | Intrări și rezultate exacte, generate din implementarea reală (`docs/test-vectors.json`), pe care orice altă implementare trebuie să le reproducă (9.64). |
| **Verificator independent** | Al doilea verificator, scris în Python doar după specificație, fără cod comun cu primul (`tools/verifier-python`, 9.64). |
| **Verificator public** | Programul care reface toate verificările unui scrutin (`verifyElection`, în browser și CLI). |
| **Vot alb** | Opțiunea „niciun candidat”, tratată criptografic ca orice altă opțiune și afișată separat. |

---

*Ghid scris pe 18 noiembrie 2026 și actualizat pe 3 decembrie 2026, pe codul de atunci. Dacă se schimbă codul, actualizează în special Părțile 4, 6, 7, 9 și 11 (fișierele, tabelele, rutele, schimbările și numărul de teste), plus `DIAGRAME.md`.*
