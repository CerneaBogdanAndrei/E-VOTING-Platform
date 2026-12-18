# tools/: programele în linia de comandă

Cele în Node se construiesc cu `npm run build` de la rădăcină și se rulează cu `npx` sau direct cu `node tools/<nume>/dist/cli.js`; verificatorul independent din `verifier-python/` se rulează cu Python.

## `trustee/` – `evoting-trustee`

Programul trustee-ului. Cheia secretă xᵢ rămâne pe calculatorul lui, într-un fișier cu permisiuni 600, opțional criptat cu o parolă (`--encrypt` sau `--password`; scrypt + AES-256-GCM).

```bash
npx evoting-trustee keygen  --api http://localhost:3000 --election <ID> --trustee <ID>-t1 --token <TOKEN> [--encrypt] [--no-wait]
npx evoting-trustee reveal  --key <ID>-t1.trustee-key.json --token <TOKEN>   # după keygen --no-wait, când toți și-au publicat angajamentul
npx evoting-trustee share   --key <ID>-t1.trustee-key.json --token <TOKEN>   # doar t-din-n, după ce toți au rulat keygen
npx evoting-trustee confirm --key <ID>-t1.trustee-key.json --token <TOKEN>   # doar t-din-n, după ce toți au rulat share
npx evoting-trustee decrypt --key <ID>-t1.trustee-key.json --token <TOKEN> [--password <PAROLA>]   # sau TRUSTEE_KEY_PASSWORD
npx evoting-trustee decrypt --bundle <ID>-chei-trustees.json                    # toți trustees din fișierul modului rapid (panoul)
npx evoting-trustee status  --api http://localhost:3000 --election <ID>
```

`src/cli.ts` citește argumentele; comenzile sunt în `src/commands/` (`keygen.ts`, care publică întâi angajamentul cheii și așteaptă angajamentele celorlalți, `reveal.ts`, `dkg.ts` cu `share` și `confirm`, `decrypt.ts`, `status.ts`); `src/key-file.ts` scrie și citește fișierul de cheie (formatul v3, cu metadatele ca AAD, e în `@evoting/api`); `src/password.ts` cere parola. `decrypt` verifică singur registrul, cheile, jurnalul și marca de timp înainte să trimită decriptarea parțială (`--tsa-ca` adaugă o autoritate de timp).

## `verifier/` – `evoting-verify`

Verificatorul public: reface cheile, lanțul de hash-uri, semnăturile, dovezile ZK, agregatul și decriptarea. Codul de ieșire e 0 doar dacă trec toate.

```bash
npx evoting-verify --api http://localhost:3000 --election <ID> [--head SEQ:HASH] [--save arhiva.json] [--json]
npx evoting-verify --bundle arhiva.json [--workers N]     # N fire; implicit toate nucleele, 1 = un singur fir
npx evoting-verify audit-ballot --election <ID> --file audit.json
```

`src/commands/verify.ts` (descarcă pachetul de audit în flux, NDJSON) și `src/commands/audit-ballot.ts` (și cu mai multe alegeri pe buletin).

## `verifier-python/` – verificatorul independent

Al doilea verificator, scris în Python doar după [`docs/SPECIFICATIE.md`](../docs/SPECIFICATIE.md), fără cod comun cu cel de mai sus (biblioteca standard, plus `cryptography` și `asn1crypto` pentru marca de timp). Aceleași opt pași, aceleași coduri de ieșire (0 trece, 1 pică, 2 date nevalide). Detalii în [`verifier-python/README.md`](verifier-python/README.md).

```bash
pip install -r tools/verifier-python/requirements.txt
cd tools/verifier-python && python -m evoting_verify --bundle arhiva.json [--tsa-ca radacina.pem] [--json]
```

## `simulator/` – `evoting-simulate`

Alegeri complete cu alegători sintetici contra backend-ului real, cu metrici de performanță. Backend-ul trebuie pornit cu `RATE_LIMIT=off`.

```bash
npx evoting-simulate --admin-token <TOKEN> --voters 1000 [--nfc 0.2 --pki apps/backend/pki] [--report raport.json]
```

`src/cli.ts` rulează cele opt etape; `src/lib/` are `metrics.ts`, `pool.ts`, `synthetic.ts`, `output.ts`. Rapoartele măsurate sunt în `docs/evaluare/`.
