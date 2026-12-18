# Verificatorul independent (Python)

Un al doilea verificator al scrutinelor, scris în Python **doar după specificație** ([`docs/SPECIFICATIE.md`](../../docs/SPECIFICATIE.md)), fără cod comun cu implementarea în TypeScript. Dacă amândouă dau același verdict pe același pachet de audit, o greșeală de implementare ar trebui să fie identică în două limbaje, scrise separat, ca să treacă neobservată.

Tot protocolul e scris de la zero, cu biblioteca standard: grupul ristretto255 (RFC 9496, verificat cu vectorii din anexa A a RFC-ului), Ed25519 cu verificarea strictă (RFC 8032, cu vectorii din secțiunea 7.1), JSON-ul canonic, dovezile zero-knowledge, registrul, generarea distribuită a cheii t-din-n, coeficienții Lagrange, numărarea și jurnalul de audit. Doar marca de timp RFC 3161 (CMS și certificate X.509) folosește două pachete cunoscute: [`cryptography`](https://cryptography.io) și [`asn1crypto`](https://github.com/wbond/asn1crypto).

## Instalare

Python 3.10 sau mai nou.

```bash
pip install -r tools/verifier-python/requirements.txt
```

## Folosire

Din rădăcina proiectului (sau cu `PYTHONPATH=tools/verifier-python` de oriunde):

```bash
cd tools/verifier-python

# un pachet de audit salvat (JSON sau fluxul NDJSON de la /audit-bundle/stream)
python -m evoting_verify --bundle pachet.json

# direct de pe server, salvând și pachetul
python -m evoting_verify --api http://localhost:3000 --election <ID> --save pachet.json

# hash-ul publicat independent (de exemplu pe site-ul facultății) pentru intrarea 120
python -m evoting_verify --bundle pachet.json --head 120:3fa4…

# o altă autoritate de timp de încredere (pe lângă FreeTSA); marca obligatorie la un scrutin închis
python -m evoting_verify --bundle pachet.json --tsa-ca radacina.pem --require-timestamp

# raportul ca JSON (aceleași câmpuri ca `evoting-verify --json`)
python -m evoting_verify --bundle pachet.json --json

# auditul unui buletin (provocarea Benaloh): după cod, de pe server, sau dintr-un fișier
python -m evoting_verify audit-ballot --api http://localhost:3000 --election <ID> --code ABCD-EFGH
python -m evoting_verify audit-ballot --bundle pachet.json --file buletin-auditat.json
```

Rădăcina de încredere implicită pentru marca de timp e `packages/api/src/timestamp/freetsa-root.pem` (FreeTSA); `--tsa-ca` adaugă alte certificate, ca la verificatorul în Node.

### Coduri de ieșire

| Cod | Înseamnă |
|---|---|
| 0 | Verificarea trece (sau buletinul auditat corespunde opțiunii declarate) |
| 1 | Verificarea pică: cel puțin un pas are probleme (sau buletinul auditat nu corespunde) |
| 2 | Datele nu se pot verifica: fișierul lipsește sau nu e JSON, nu e un pachet de audit, fluxul NDJSON e întrerupt, serverul nu răspunde |

### Raportul

Aceiași opt pași, în aceeași ordine, ca verificatorul public din `packages/crypto/src/verify.ts` (SPECIFICATIE §16): cheile trustees și angajamentele lor, lanțul registrului, marca de timp, credentialele și semnăturile (inclusiv ale autorității de înregistrare), dovezile buletinelor, agregatul, decriptarea și pragul t-din-n, jurnalul de audit. Fiecare problemă are locul exact („buletinul #12, Ana”).

## Cum e organizat

| Fișier | Ce face |
|---|---|
| `evoting_verify/group.py` | Curba Edwards25519, ristretto255 (codificare și decodare) și decodarea strictă Ed25519 |
| `evoting_verify/encoding.py` | Hex, scalari, puncte, JSON canonic (cu ordinea UTF-16 a cheilor), LP, `hashToScalar`, datele |
| `evoting_verify/ed25519.py` | Verificarea strictă a semnăturilor (ecuația cu cofactor) și cheile de credential |
| `evoting_verify/protocol.py` | Dovezile, buletinul, registrul, trustees și DKG, numărarea, mesajele semnate, jurnalul, auditul Benaloh |
| `evoting_verify/rfc3161.py` | Marca de timp: CMS (și forma BER), semnătura, lanțul certificatelor, scopul „timeStamping” |
| `evoting_verify/verifier.py` | Cei opt pași ai verificatorului |
| `evoting_verify/cli.py` | Linia de comandă, raportul și codurile de ieșire |

Algoritmii de semnătură acceptați la marca de timp: ECDSA, RSA PKCS#1 v1.5, RSA-PSS, Ed25519 și Ed448.

## Teste

```bash
python -m unittest discover -s tools/verifier-python/tests -v
```

`tests/test_vectors.py` trece prin toți vectorii din [`docs/test-vectors.json`](../../docs/test-vectors.json), generați din implementarea de referință de `scripts/test-vectors.mjs`: primitivele, codificările, dovezile, DKG, fișierul de cheie, cele două mărci de timp, două scrutine complete și 30 de variante modificate, la care starea fiecărui pas trebuie să fie exact cea dată de verificatorul în TypeScript. `tests/test_cli.py` verifică linia de comandă (codurile de ieșire, JSON-ul, fluxul NDJSON, `--head`, auditul Benaloh).

În CI mai rulează și `apps/backend/test/python-verifier.e2e.test.ts`: un scrutin complet pe serverul real, cu PostgreSQL (ceremonia automată a cheilor cu prag 2 din 3, voturi cu revot, un audit Benaloh, închiderea cu marca autorității de timp de test, decriptarea a doi trustees, ștergerea datelor de identitate), apoi acest verificator pe pachetul exportat (exit 0), pe unul modificat (exit 1) și pe date care nu sunt un pachet de audit (exit 2).

Ce a găsit verificatorul la scriere: autoritatea de timp de test codifica numele din certificate într-un singur SET neordonat (nu DER), pe care `cryptography` îl refuză, iar `eContent` e un OCTET STRING construit (BER valid în CMS). Prima s-a reparat în `packages/api/src/timestamp/test-tsa.ts`; a doua e acceptată acum explicit de specificație (§14) și de verificator.
