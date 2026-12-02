# Documentația

| Document | Ce conține | Citește-l dacă… |
| --- | --- | --- |
| [GHID-COMPLET.md](GHID-COMPLET.md) | **Tot proiectul explicat de la zero, într-un singur fișier**: ce face, ideile matematice explicate simplu, fiecare tehnologie și de ce a fost aleasă, fiecare folder și fișier, un vot urmărit prin cod, baza de date, rutele, securitatea, ce s-a schimbat în ultima etapă, cum pornești totul (și pe Windows), testele, performanța, limitările, întrebări și răspunsuri pentru susținere, glosar. | …vrei să înțelegi tot, de la început, sau te pregătești de susținere. **Începe de aici.** |
| [DOCUMENTATIE.md](DOCUMENTATIE.md) | Documentația completă, pas cu pas: ideea, arhitectura, pornirea, un scrutin cap-coadă, criptografia cu formule, identitatea (CNP, MRZ, NFC), backend-ul, modelul de amenințare, demonstrațiile de atac, testele, evaluarea, limitările, comparația cu Helios și Belenios, glosar. | …scrii lucrarea sau vrei teoria și cifrele. |
| [EXPLICATIE.md](EXPLICATIE.md) | Ce s-a construit, în ordinea în care s-a construit, și ce face fiecare fișier din proiect. Un vot urmărit prin tot sistemul. Ce a arătat testul cu buletinul real. | …vrei să știi unde e un anumit lucru în cod și de ce e acolo. |
| [ANALIZA.md](ANALIZA.md) | Analiza stării de pe 16 noiembrie: ce e bun, ce nu e bun, riscuri, planul de dezvoltare pe etape și, în secțiunea 5, ce s-a rezolvat de atunci. | …urmează să continui dezvoltarea. |
| [explicatii/](explicatii/README.md) | Ghidul de la zero, în șapte capitole: ideea și conceptele, tehnologiile și de ce, cum circulă cererile, codul explicat linie cu linie, harta fișierelor, performanța și testele, glosar. | …vrei să citești codul rând cu rând. |
| [evaluare/](evaluare/) | Rapoartele JSON ale simulărilor cu 100, 1.000 și 10.000 de alegători, plus remăsurarea cu 1.000 pe codul final (`simulare-1000-18-nov.json`), verificarea în paralel pe 1–16 fire (`verificare-paralela-18-nov.json`) și scrutinul simulat cu baza pe Supabase, înainte și după optimizare (`supabase-02-dec.json`). | …vrei cifrele brute. |

Pe lângă acestea, fiecare pachet și aplicație are un `README.md` scurt cu harta fișierelor lui: `packages/crypto`, `packages/api`, `apps/backend`, `apps/web`, `apps/mobile`, `tools`, `demos/attacks`.
