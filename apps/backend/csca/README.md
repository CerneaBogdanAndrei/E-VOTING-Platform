# Certificatele CSCA ale României

Certificatele rădăcină cu care statul român (Direcția Generală de Pașapoarte, „CSCA Romania”) semnează
certificatele Document Signer de pe cipurile pașapoartelor și ale cărților electronice de identitate (CEI).
Cu ele, serverul face Passive Authentication pe cărțile reale: datele citite prin NFC sunt cele scrise de stat.
Serverul le încarcă singur la pornire, pe lângă cele din `CSCA_DIR` (de exemplu PKI-ul de test).

## De unde vin

România nu publică certificatele CSCA pe un site propriu. Le-am luat din **German Master List**, lista
publică a certificatelor CSCA din peste 100 de state, publicată de BSI (oficiul federal german pentru securitate
informatică) și semnată de CSCA-ul Germaniei:

- lista: <https://www.bsi.bund.de/SharedDocs/Downloads/DE/BSI/ElekAusweise/CSCA/GermanMasterList.html>
  (fișierul `DE_ML_2026-10-01-11-50-52.ml`, descărcat pe 3 decembrie 2026, 609 certificate);
- rădăcina germană care semnează lista: `csca-germany` (certificatul 10/2024, autosemnat), de pe
  <https://www.bsi.bund.de/EN/Themen/Oeffentliche-Verwaltung/Elektronische-Identitaeten/Public-Key-Infrastrukturen/CSCA/Root_Cert_Germany/Root_Certificate_node.html>,
  cu amprenta SHA-256 `20:84:AE:D7:A9:91:B3:15:8E:63:AD:75:0D:3D:C3:8B:C6:C9:DC:F5:95:8F:28:D1:16:2F:49:88:4E:91:AD:A8`,
  aceeași cu cea afișată pe pagina BSI.

Comanda care a verificat lista (atributele semnate, semnătura „CSCA Master List Signer” și faptul că el e emis
de rădăcina germană) și a scris fișierele de aici:

```
npm run csca -w @evoting/backend -- --ml DE_ML_2026-10-01-11-50-52.ml --root "[ROOT-CA]_CSCA07.cer" --country RO --out csca
```

Lista avea 9 certificate pentru România; 2 expiraseră pe 28 noiembrie 2026 și au fost omise. Codul e în
`src/nfc/master-list.ts` (și `master-list-cli.ts`), testat în `test/master-list.test.ts`.

## Fișierele

Certificatele „de legătură” (link certificates) poartă cheia nouă a CSCA-ului, semnată cu cheia veche; ajută la
documentele emise în perioada de trecere. Fiecare fișier are în antet subiectul, perioada și amprenta.

| Fișier | Valabil de la | Până la | Fel | SHA-256 |
| --- | --- | --- | --- | --- |
| RO-2f08f6bac108.pem | Dec 6 10:57:58 2019 GMT | Jul 6 11:27:58 2035 GMT | autosemnat | `2f08f6bac10853d67a1b2181710f91ab6268840380458ced9cb076492cf24427` |
| RO-859d155c22fe.pem | Aug 9 10:17:52 2023 GMT | Mar 9 10:47:52 2039 GMT | autosemnat | `859d155c22feb68252ab97f494b359e63fdfcd50a715348de102a96218cce1b3` |
| RO-a65a7fe7b2b8.pem | May 25 10:35:15 2017 GMT | May 25 11:05:15 2032 GMT | autosemnat | `a65a7fe7b2b843d122212a950d4d722e448e0504d43b92ca40a273c1ebc9d920` |
| RO-a9ff1678c87b.pem | Aug 9 10:17:52 2023 GMT | Mar 9 10:47:52 2039 GMT | certificat de legătură | `a9ff1678c87b41cd9ba9d6fa2086aa55c3f30e3155a7c4525b7424b68395358e` |
| RO-ba6b687b0f0a.pem | Sep 1 11:44:05 2014 GMT | Sep 1 12:14:05 2029 GMT | autosemnat | `ba6b687b0f0a699aa5de8d7a51d8c56e3697b409b7ede50f116901e275094974` |
| RO-dd4f0b61cc2b.pem | Dec 6 10:57:58 2019 GMT | Jul 6 11:27:58 2035 GMT | certificat de legătură | `dd4f0b61cc2be908805c6db9d04818e19829288b4fc664484cd8792d9989eb51` |
| RO-fc0a8bae229c.pem | May 25 10:35:15 2017 GMT | Sep 1 12:14:05 2029 GMT | certificat de legătură | `fc0a8bae229c4f12c451f73d1c6cac3215857bd134e3c9439eb3366f3d7a1f0d` |

## Reîmprospătarea

BSI publică o listă nouă la câteva luni. Pentru a o folosi: descarcă arhiva listei și certificatul rădăcină
german de pe paginile de mai sus, verifică amprenta rădăcinii cu cea de pe pagina BSI, apoi rulează din nou
comanda de mai sus (după ce ștergi fișierele vechi de aici).
