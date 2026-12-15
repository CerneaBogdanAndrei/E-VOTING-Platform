# Diagramele sistemului

Diagramele sunt scrise în Mermaid: GitHub le desenează singur când deschizi fișierul, iar în alte
editoare (VS Code, WebStorm) le arată extensia Mermaid. Textul fiecăreia stă chiar aici, deci se
actualizează odată cu codul. Explicațiile pe larg sunt în `GHID-COMPLET.md` (Părțile 2, 5, 6 și 7).

1. [Arhitectura](#1-arhitectura)
2. [Stările unui scrutin](#2-stările-unui-scrutin)
3. [Votul, de la înregistrare la verificare](#3-votul-de-la-înregistrare-la-verificare)
4. [Cheia scrutinului, t-din-n](#4-cheia-scrutinului-t-din-n)
5. [Numărarea și verificarea publică](#5-numărarea-și-verificarea-publică)
6. [Schema bazei de date](#6-schema-bazei-de-date)

## 1. Arhitectura

Cine vorbește cu cine. Urna (serverul care primește voturile) și autoritatea de înregistrare rulează
separat: doar autoritatea are cheia cu care semnează credentialele, iar urna acceptă numai credentiale
semnate. Caddy (HTTPS) trimite rutele de înregistrare la autoritate și restul la urnă.

```mermaid
flowchart LR
  subgraph Alegator["Alegătorul"]
    APP["Aplicația mobilă<br/>(Expo, React Native)<br/>criptează votul local"]
  end
  subgraph Comisie["Comisia și publicul"]
    WEB["Site-ul<br/>(React + Vite)<br/>panou, pagini publice,<br/>verificare în browser"]
  end
  subgraph Trustees["Trustees"]
    TCLI["evoting-trustee<br/>keygen, share, confirm, decrypt"]
  end
  VCLI["evoting-verify<br/>(oricine)"]
  CADDY["Caddy<br/>HTTPS, /api"]
  subgraph Server["Serverul (NestJS)"]
    REG["Autoritatea de înregistrare<br/>EVOTING_ROLE=registrar<br/>OCR / NFC, semnează credentialul"]
    BOX["Urna<br/>EVOTING_ROLE=ballot-box<br/>scrutine, vot, board, numărare"]
  end
  DB[("PostgreSQL<br/>(Supabase)")]
  CSCA["csca/<br/>CSCA România<br/>(lista BSI, verificată)"]

  APP --> CADDY
  WEB --> CADDY
  CADDY -- "/elections/*/register/*" --> REG
  CADDY -- "restul rutelor" --> BOX
  TCLI --> BOX
  VCLI -- "pachetul de audit (NDJSON)" --> BOX
  REG --> DB
  BOX --> DB
  CSCA -. "Passive Authentication" .-> REG
```

## 2. Stările unui scrutin

`tallied` și `cancelled` sunt finale: un trigger din baza de date nu le mai lasă să se schimbe, nici
direct din SQL. Un scrutin anulat își păstrează board-ul public, ca anularea să poată fi verificată.

```mermaid
stateDiagram-v2
  [*] --> draft: comisia creează scrutinul
  draft --> draft: modificare, chei trustees,<br/>(t-din-n) părți și confirmări
  draft --> [*]: ștergere (doar în configurare)
  draft --> open: deschidere (toate cheile, eligibili,<br/>închiderea încă în viitor)
  open --> closed: închidere (comisia sau serverul,<br/>la ora închiderii); se publică agregatul
  closed --> tallied: ultima decriptare parțială<br/>necesară (toți sau t din n)
  open --> cancelled: anulare, cu motiv public
  closed --> cancelled: anulare, cu motiv public
  tallied --> [*]
  cancelled --> [*]
```

## 3. Votul, de la înregistrare la verificare

Telefonul generează credentialul (o pereche de chei Ed25519) și criptează votul; serverul nu vede
niciodată opțiunea aleasă și nici legătura dintre persoană și buletin.

```mermaid
sequenceDiagram
  autonumber
  actor Ana as Ana (telefonul)
  participant R as Autoritatea de înregistrare
  participant U as Urna
  participant B as Board (în baza de date)

  Ana->>Ana: generează credentialul (cheie Ed25519)
  Ana->>R: MRZ (OCR) sau DG1 + SOD (NFC), cheia publică
  R->>R: HMAC(CNP) în lista de eligibili?<br/>NFC: Passive Authentication până la CSCA
  R->>B: înregistrarea + semnătura autorității
  R-->>Ana: înregistrată
  Ana->>U: cere o provocare
  U-->>Ana: nonce
  Ana->>U: nonce semnat cu credentialul
  U-->>Ana: sesiune
  Ana->>Ana: criptează alegerea (ElGamal), dovezi ZK,<br/>semnează buletinul
  opt audit Benaloh
    Ana->>Ana: dezvăluie r-urile, verifică, recriptează
  end
  Ana->>U: buletinul
  U->>U: semnătură, dovezi ZK (pe un fir liber),<br/>credential semnat de autoritate, interval
  U->>B: intrarea nouă, legată de hash-ul celei anterioare
  U-->>Ana: codul de urmărire (hash-ul intrării)
  Ana->>U: caută codul pe board
  U-->>Ana: intrarea
  Ana->>Ana: recalculează hash-urile și compară cu buletinul trimis
```

## 4. Cheia scrutinului, t-din-n

Cu pragul t din n, oricare t trustees pot decripta rezultatul, iar t − 1 nu pot afla nimic. Fără prag
(n-din-n), după runda 1 nu mai e nimic de făcut până la decriptare.

```mermaid
sequenceDiagram
  autonumber
  participant Ti as Trustee i
  participant S as Server (public)
  participant Tj as Trustee j

  Note over Ti,Tj: Runda 1 (keygen), fiecare alege xᵢ
  Ti->>S: Yᵢ = xᵢG + dovadă Schnorr
  Tj->>S: Yⱼ = xⱼG + dovadă Schnorr
  S->>S: cheia scrutinului Y = ΣYᵢ
  Note over Ti,Tj: Runda 2 (share), polinom fᵢ de grad t − 1, cu fᵢ(0) = xᵢ
  Ti->>S: angajamentele Cᵢₖ = aᵢₖG<br/>și pentru fiecare j: fᵢ(j) + mască(xᵢYⱼ)
  Tj->>S: la fel
  Note over Ti,Tj: Runda 3 (confirm), fiecare își deschide părțile
  S-->>Tj: părțile criptate pentru j
  Tj->>Tj: fᵢ(j)G = Σₖ Cᵢₖ jᵏ ?
  alt toate părțile sunt corecte
    Tj->>S: confirmare
  else partea de la i e greșită
    Tj->>S: contestație: cheia comună xⱼYᵢ + dovadă Chaum-Pedersen
    S->>S: verifică public, partea lui i se anulează,<br/>i retrimite, toți confirmă din nou
  end
  S->>S: după toate confirmările, Y′ⱼ = Σᵢ Σₖ Cᵢₖ jᵏ (public)
```

## 5. Numărarea și verificarea publică

Nimeni nu decriptează buletine individuale: se adună criptat, iar trustees decriptează doar suma.

```mermaid
flowchart TB
  BOARD["Board: buletine criptate,<br/>legate prin hash-uri"] --> COUNT{"revot permis?"}
  COUNT -- "nu" --> ALL["toate buletinele"]
  COUNT -- "da" --> LAST["ultimul buletin<br/>al fiecărui credential"]
  ALL --> AGG["Agregatul homomorf<br/>Σ criptotexte, per opțiune"]
  LAST --> AGG
  AGG --> PD["Decriptări parțiale Dⱼ = x′ⱼA<br/>cu dovezi Chaum-Pedersen"]
  PD --> COMB{"prag?"}
  COMB -- "n-din-n" --> SUM["Σ Dᵢ (toți trustees)"]
  COMB -- "t-din-n" --> LAG["Σ λⱼDⱼ (oricare t,<br/>coeficienți Lagrange)"]
  SUM --> BSGS["TG = B − ΣD, apoi T<br/>prin baby-step giant-step"]
  LAG --> BSGS
  BSGS --> RES["Rezultatul publicat"]

  subgraph V["Verificatorul public (site, CLI, oricine)"]
    V0["0. cheile trustees, Y = ΣYᵢ,<br/>(t-din-n) angajamente și confirmări"]
    V1["1. lanțul de hash-uri și orele"]
    V2["2. semnăturile, credentialele înregistrate<br/>și semnate de autoritate, revotul"]
    V3["3. dovezile ZK (0/1 și suma per scrutin)"]
    V4["4. agregatul, recalculat"]
    V5["5. decriptările și rezultatul"]
    V0 --> V1 --> V2 --> V3 --> V4 --> V5
  end
  RES -. "refăcut pas cu pas" .-> V
```

## 6. Schema bazei de date

Douăsprezece tabele (plus `schema_migrations`, care ține evidența migrărilor). CNP-urile nu apar
nicăieri: doar HMAC(CNP), cu o cheie care stă în mediul serverului. Board-ul (`ballots`), decriptările
parțiale și rezultatul sunt append-only, apărate de trigger-e.

```mermaid
erDiagram
  elections ||--|{ contests : "are pe buletin"
  elections ||--|{ candidates : "are"
  contests ||--|{ candidates : "grupează"
  elections ||--|{ trustees : "are"
  elections ||--o{ eligible_voters : "lista de eligibili"
  eligible_voters ||--o| registrations : "o înregistrare per persoană"
  registrations ||--o{ ballots : "votează (cu revot, de mai multe ori)"
  elections ||--o{ ballots : "board"
  trustees ||--o| partial_decryptions : "decriptează"
  elections ||--o| results : "rezultat"
  elections ||--o{ audit_log : "jurnal"
  elections ||--o{ auth_challenges : "provocări"

  elections {
    text id PK
    text title
    text status "draft, open, closed, tallied, cancelled"
    timestamptz opens_at
    timestamptz closes_at
    text public_key "Y = ΣYᵢ"
    jsonb aggregate
    boolean require_nfc
    int quorum_numerator
    int quorum_denominator
    boolean allow_revote
    int threshold "t, sau NULL = toți"
    text registrar_pubkey
    timestamptz cancelled_at
    text cancel_reason
  }
  contests {
    text id PK
    text election_id FK
    text title
    int position
  }
  candidates {
    text id PK
    text election_id FK
    text name
    text description
    int position "poziția pe buletin"
    text kind "candidate sau blank"
    int contest FK
  }
  trustees {
    text id PK
    text election_id FK
    text name
    int position "indicele j - 1"
    text token_hash
    text public_key_share "Yᵢ"
    jsonb key_proof
    jsonb dkg_commitments
    jsonb dkg_shares
    timestamptz dkg_confirmed_at
    text verification_key "Y′ⱼ"
  }
  eligible_voters {
    text election_id PK
    text cnp_hmac PK
  }
  registrations {
    bigint id PK
    text election_id FK
    text cnp_hmac FK
    text credential_pubkey
    text method "ocr sau nfc"
    text trust_level
    text registrar_signature
    timestamptz registered_at
  }
  ballots {
    text election_id PK
    int seq PK
    text credential_pubkey FK
    jsonb ciphertexts
    jsonb proofs
    text signature
    text ballot_hash
    text prev_hash
    text hash "codul de urmărire"
    text received_at
    int round "al câtelea vot"
  }
  partial_decryptions {
    text election_id PK
    text trustee_id PK
    jsonb shares
    jsonb proofs
  }
  results {
    text election_id PK
    jsonb counts
    int total_ballots
  }
  audit_log {
    bigint id PK
    text election_id FK
    text actor
    text action
    jsonb payload
  }
  commission_members {
    text id PK
    text name
    text role "comisie sau observator"
    text token_hash
    timestamptz revoked_at
  }
  auth_challenges {
    text id PK
    text election_id FK
    text credential_pubkey
    text nonce
    timestamptz expires_at
  }
  rate_limits {
    text key PK "SHA-256 al rutei și al IP-ului"
    text throttler PK
    integer hits
    timestamptz window_end
    timestamptz blocked_until
  }
```
