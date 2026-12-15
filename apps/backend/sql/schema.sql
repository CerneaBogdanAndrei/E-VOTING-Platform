-- Schema bazei de date a sistemului de vot verificabil, într-un singur script.
-- GENERAT din apps/backend/migrations/ cu „npm run sql -w @evoting/backend”: nu-l modifica de mână.
--
-- Supabase: SQL Editor → New query → lipești tot fișierul → Run. Se rulează pe o bază goală:
-- creează tabelele, constrângerile, trigger-ele append-only și Row Level Security, apoi notează
-- migrările în schema_migrations, ca serverul pornit după aceea să nu le mai aplice o dată.
-- Totul e într-o tranzacție: dacă tabelele există deja, scriptul se oprește fără să schimbe nimic.
--
-- Nu e obligatoriu: serverul aplică singur aceleași migrări la pornire (sau „npm run migrate”).
-- Datele (scrutine, voturi) nu sunt aici, doar structura: le creează serverul, prin API.

BEGIN;

CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());

-- ───────────── 001_init.sql ─────────────

-- Schema sistemului de vot: nouă tabele. Singura legătură cu identitatea
-- reală e HMAC(CNP); cheia HMAC nu se află niciodată în baza de date.

CREATE TABLE elections (
  id          text PRIMARY KEY,
  title       text NOT NULL,
  status      text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'open', 'closed', 'tallied')),
  opens_at    timestamptz NOT NULL,
  closes_at   timestamptz NOT NULL,
  -- Y = ΣYᵢ, publicată după ce toți trustees și-au trimis cheia
  public_key  text,
  -- criptotextele agregate per candidat, publicate la închidere
  aggregate   jsonb,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (closes_at > opens_at)
);

CREATE TABLE candidates (
  id           text PRIMARY KEY,
  election_id  text NOT NULL REFERENCES elections (id),
  name         text NOT NULL,
  description  text NOT NULL DEFAULT '',
  -- ordinea definește poziția în vectorul de vot
  position     integer NOT NULL CHECK (position >= 0),
  UNIQUE (election_id, position)
);

CREATE TABLE trustees (
  id                text PRIMARY KEY,
  election_id       text NOT NULL REFERENCES elections (id),
  name              text NOT NULL,
  position          integer NOT NULL,
  -- SHA-256 al token-ului dat trustee-ului; token-ul în clar se afișează o singură dată
  token_hash        text NOT NULL,
  -- doar Yᵢ și dovada Schnorr, niciodată xᵢ
  public_key_share  text,
  key_proof         jsonb,
  UNIQUE (election_id, position)
);

CREATE TABLE eligible_voters (
  election_id  text NOT NULL REFERENCES elections (id),
  cnp_hmac     text NOT NULL,
  PRIMARY KEY (election_id, cnp_hmac)
);

CREATE TABLE registrations (
  id                 bigserial PRIMARY KEY,
  election_id        text NOT NULL,
  cnp_hmac           text NOT NULL,
  credential_pubkey  text NOT NULL,
  method             text NOT NULL CHECK (method IN ('ocr', 'nfc')),
  trust_level        text NOT NULL CHECK (trust_level IN ('optic', 'criptografic')),
  registered_at      timestamptz NOT NULL DEFAULT now(),
  -- o persoană se înregistrează o singură dată per scrutin
  UNIQUE (election_id, cnp_hmac),
  UNIQUE (election_id, credential_pubkey),
  FOREIGN KEY (election_id, cnp_hmac) REFERENCES eligible_voters (election_id, cnp_hmac)
);

-- Bulletin board-ul: append-only, fiecare intrare conține hash-ul celei anterioare.
CREATE TABLE ballots (
  election_id        text NOT NULL REFERENCES elections (id),
  seq                integer NOT NULL CHECK (seq >= 1),
  credential_pubkey  text NOT NULL,
  ciphertexts        jsonb NOT NULL,
  proofs             jsonb NOT NULL,
  signature          text NOT NULL,
  ballot_hash        text NOT NULL,
  prev_hash          text NOT NULL,
  hash               text NOT NULL UNIQUE,
  -- păstrat ca text ISO, exact cum intră în hash-ul intrării
  received_at        text NOT NULL,
  PRIMARY KEY (election_id, seq),
  -- un singur vot per credential (politica de revot din plan: primul vot contează)
  UNIQUE (election_id, credential_pubkey),
  FOREIGN KEY (election_id, credential_pubkey) REFERENCES registrations (election_id, credential_pubkey)
);

CREATE FUNCTION ballots_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'bulletin board-ul este append-only: % interzis', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER ballots_append_only
  BEFORE UPDATE OR DELETE ON ballots
  FOR EACH ROW EXECUTE FUNCTION ballots_append_only();

CREATE TABLE partial_decryptions (
  election_id   text NOT NULL REFERENCES elections (id),
  trustee_id    text NOT NULL REFERENCES trustees (id),
  shares        jsonb NOT NULL,
  proofs        jsonb NOT NULL,
  submitted_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (election_id, trustee_id)
);

CREATE TABLE results (
  election_id    text PRIMARY KEY REFERENCES elections (id),
  counts         jsonb NOT NULL,
  total_ballots  integer NOT NULL,
  published_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_log (
  id           bigserial PRIMARY KEY,
  election_id  text REFERENCES elections (id),
  actor        text NOT NULL,
  action       text NOT NULL,
  payload      jsonb,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX audit_log_election ON audit_log (election_id, id);

INSERT INTO schema_migrations (name) VALUES ('001_init.sql');

-- ───────────── 002_rls.sql ─────────────

-- Row Level Security pe toate tabelele, fără nicio politică.
-- Pe Supabase, asta blochează accesul prin API-ul REST public (rolurile anon și
-- authenticated). Backend-ul se conectează ca proprietar al tabelelor, deci nu e afectat.
ALTER TABLE elections ENABLE ROW LEVEL SECURITY;
ALTER TABLE candidates ENABLE ROW LEVEL SECURITY;
ALTER TABLE trustees ENABLE ROW LEVEL SECURITY;
ALTER TABLE eligible_voters ENABLE ROW LEVEL SECURITY;
ALTER TABLE registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE ballots ENABLE ROW LEVEL SECURITY;
ALTER TABLE partial_decryptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE results ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE schema_migrations ENABLE ROW LEVEL SECURITY;

INSERT INTO schema_migrations (name) VALUES ('002_rls.sql');

-- ───────────── 003_settings_members_challenges.sql ─────────────

-- Votul alb (un „candidat” special), membrii comisiei cu roluri și provocările de
-- autentificare păstrate în bază (ca serverul să poată fi repornit sau rulat în mai multe instanțe).

ALTER TABLE candidates
  ADD COLUMN kind text NOT NULL DEFAULT 'candidate' CHECK (kind IN ('candidate', 'blank'));

-- Membrii comisiei: ADMIN_TOKEN rămâne „rădăcina”; cu el se creează membri cu token propriu.
-- Serverul păstrează doar SHA-256 al token-ului, ca la trustees.
CREATE TABLE commission_members (
  id          text PRIMARY KEY,
  name        text NOT NULL,
  role        text NOT NULL CHECK (role IN ('comisie', 'observator')),
  token_hash  text NOT NULL UNIQUE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  revoked_at  timestamptz
);

-- Provocările de autentificare ale alegătorilor (nonce-ul semnat de telefon), valabile 2 minute.
CREATE TABLE auth_challenges (
  id                 text PRIMARY KEY,
  election_id        text NOT NULL REFERENCES elections (id) ON DELETE CASCADE,
  credential_pubkey  text NOT NULL,
  nonce              text NOT NULL,
  expires_at         timestamptz NOT NULL
);

CREATE INDEX auth_challenges_expires ON auth_challenges (expires_at);

ALTER TABLE commission_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_challenges ENABLE ROW LEVEL SECURITY;

INSERT INTO schema_migrations (name) VALUES ('003_settings_members_challenges.sql');

-- ───────────── 004_require_nfc.sql ─────────────

-- Setarea per scrutin „doar NFC”: înregistrarea se face numai cu cartea electronică (CEI), prin
-- Passive Authentication. Scanarea optică (OCR) acceptă orice MRZ cu cifre de control corecte, inclusiv
-- unul printat; pentru scrutinele unde contează, comisia o poate opri.
ALTER TABLE elections
  ADD COLUMN require_nfc boolean NOT NULL DEFAULT false;

INSERT INTO schema_migrations (name) VALUES ('004_require_nfc.sql');

-- ───────────── 005_append_only.sql ─────────────

-- Ce s-a publicat nu se mai schimbă. Board-ul era deja append-only pentru UPDATE și DELETE
-- (001_init.sql), dar TRUNCATE ocolește trigger-ele pe rând; acum e oprit și el. Decriptările
-- parțiale și rezultatul devin și ele append-only: aplicația doar adaugă în aceste tabele, deci
-- o modificare ar cere întâi dezactivarea deliberată a trigger-elor, nu o greșeală. Protecția de
-- bază rămâne lanțul de hash-uri, verificat de oricine, și hash-ul publicat independent.
-- Funcțiile au search_path fix (gol), cum cere Security Advisor-ul din Supabase.

CREATE FUNCTION append_only() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'tabela % este append-only: % interzis', TG_TABLE_NAME, TG_OP;
END;
$$;

ALTER FUNCTION ballots_append_only() SET search_path = '';

CREATE TRIGGER ballots_no_truncate
  BEFORE TRUNCATE ON ballots
  FOR EACH STATEMENT EXECUTE FUNCTION append_only();

CREATE TRIGGER partial_decryptions_append_only
  BEFORE UPDATE OR DELETE ON partial_decryptions
  FOR EACH ROW EXECUTE FUNCTION append_only();

CREATE TRIGGER partial_decryptions_no_truncate
  BEFORE TRUNCATE ON partial_decryptions
  FOR EACH STATEMENT EXECUTE FUNCTION append_only();

CREATE TRIGGER results_append_only
  BEFORE UPDATE OR DELETE ON results
  FOR EACH ROW EXECUTE FUNCTION append_only();

CREATE TRIGGER results_no_truncate
  BEFORE TRUNCATE ON results
  FOR EACH STATEMENT EXECUTE FUNCTION append_only();

INSERT INTO schema_migrations (name) VALUES ('005_append_only.sql');

-- ───────────── 006_quorum_cancel.sql ─────────────

-- Cvorumul ca setare a scrutinului și anularea unui scrutin (deschis sau închis, înainte de rezultat).

-- Cvorumul: numărătorul/numitorul din eligibili, plus unu (implicit o treime + 1, ca până acum);
-- numărătorul 0 înseamnă „fără cvorum”.
ALTER TABLE elections
  ADD COLUMN quorum_numerator smallint NOT NULL DEFAULT 1,
  ADD COLUMN quorum_denominator smallint NOT NULL DEFAULT 3,
  ADD CONSTRAINT elections_quorum CHECK (quorum_denominator BETWEEN 1 AND 100 AND quorum_numerator >= 0 AND quorum_numerator < quorum_denominator);

-- Starea nouă „anulat”, cu data și motivul (amândouă obligatorii exact pentru scrutinele anulate).
ALTER TABLE elections DROP CONSTRAINT elections_status_check;
ALTER TABLE elections
  ADD CONSTRAINT elections_status_check CHECK (status IN ('draft', 'open', 'closed', 'tallied', 'cancelled')),
  ADD COLUMN cancelled_at timestamptz,
  ADD COLUMN cancel_reason text,
  ADD CONSTRAINT elections_cancelled CHECK ((status = 'cancelled') = (cancelled_at IS NOT NULL AND cancel_reason IS NOT NULL));

-- Un scrutin cu rezultat publicat sau anulat nu-și mai schimbă starea, nici direct din SQL.
CREATE FUNCTION elections_final_status() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = ''
AS $$
BEGIN
  IF OLD.status IN ('tallied', 'cancelled') AND NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'scrutinul % e în starea finală %: starea nu se mai schimbă', OLD.id, OLD.status;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER elections_final_status
  BEFORE UPDATE OF status ON elections
  FOR EACH ROW EXECUTE FUNCTION elections_final_status();

INSERT INTO schema_migrations (name) VALUES ('006_quorum_cancel.sql');

-- ───────────── 007_contests.sql ─────────────

-- Mai multe scrutine pe același buletin (de exemplu Consiliul Facultății și Senatul), cu o singură
-- înregistrare și un singur vot. Opțiunile fiecărui scrutin stau una după alta pe buletin, scrutin
-- după scrutin; un scrutin obișnuit are aici un singur rând, cu titlul lui.
CREATE TABLE contests (
  id           text PRIMARY KEY,
  election_id  text NOT NULL REFERENCES elections (id),
  title        text NOT NULL,
  position     integer NOT NULL CHECK (position >= 0),
  UNIQUE (election_id, position)
);
ALTER TABLE contests ENABLE ROW LEVEL SECURITY;

-- scrutinele existente: câte un singur scrutin pe buletin
INSERT INTO contests (id, election_id, title, position) SELECT id || '-s1', id, title, 0 FROM elections;

ALTER TABLE candidates
  ADD COLUMN contest integer NOT NULL DEFAULT 0,
  ADD CONSTRAINT candidates_contest FOREIGN KEY (election_id, contest) REFERENCES contests (election_id, position);

INSERT INTO schema_migrations (name) VALUES ('007_contests.sql');

-- ───────────── 008_revote.sql ─────────────

-- „Ultimul vot contează” (ca în Estonia), ca setare a scrutinului: cine a fost forțat să voteze
-- poate vota din nou mai târziu, iar la numărare intră doar ultimul buletin al fiecărui credential.
-- Toate buletinele rămân pe board (append-only); verificatorul public numără la fel.
ALTER TABLE elections
  ADD COLUMN allow_revote boolean NOT NULL DEFAULT false;

-- Al câtelea vot al credentialului e fiecare buletin. Unicitatea trece de la (scrutin, credential)
-- la (scrutin, credential, rundă): fără revot, trigger-ul de mai jos lasă doar runda 1.
ALTER TABLE ballots
  ADD COLUMN round integer NOT NULL DEFAULT 1 CHECK (round >= 1);
ALTER TABLE ballots DROP CONSTRAINT ballots_election_id_credential_pubkey_key;
ALTER TABLE ballots ADD CONSTRAINT ballots_credential_round UNIQUE (election_id, credential_pubkey, round);

CREATE FUNCTION ballots_round_check() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = ''
AS $$
BEGIN
  IF NEW.round > 1 AND NOT (SELECT e.allow_revote FROM public.elections e WHERE e.id = NEW.election_id) THEN
    RAISE EXCEPTION 'scrutinul % nu permite revotul: un credential votează o singură dată', NEW.election_id;
  END IF;
  IF NEW.round <> 1 + (SELECT count(*) FROM public.ballots b WHERE b.election_id = NEW.election_id AND b.credential_pubkey = NEW.credential_pubkey) THEN
    RAISE EXCEPTION 'runda % nu urmează ultimului vot al credentialului', NEW.round;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER ballots_round_check
  BEFORE INSERT ON ballots
  FOR EACH ROW EXECUTE FUNCTION ballots_round_check();

INSERT INTO schema_migrations (name) VALUES ('008_revote.sql');

-- ───────────── 009_threshold.sql ─────────────

-- Trustees t-din-n: oricare t din cei n pot decripta rezultatul (NULL = toți, protocolul n-din-n de până acum).
-- Cheia se generează distribuit (Pedersen, cu angajamente Feldman): după cheile Yᵢ, fiecare trustee publică
-- angajamentele polinomului lui și câte o parte criptată pentru fiecare trustee, apoi fiecare confirmă că
-- părțile primite corespund angajamentelor. Totul e public; nicio parte nu apare în clar.
ALTER TABLE elections
  ADD COLUMN threshold integer CHECK (threshold >= 1);

ALTER TABLE trustees
  ADD COLUMN dkg_commitments jsonb,
  ADD COLUMN dkg_shares jsonb,
  ADD COLUMN dkg_confirmed_at timestamptz,
  -- Y'ⱼ = x'ⱼG, calculată public din angajamente; cu ea se verifică decriptarea parțială a trustee-ului
  ADD COLUMN verification_key text;

INSERT INTO schema_migrations (name) VALUES ('009_threshold.sql');

-- ───────────── 010_registrar.sql ─────────────

-- Autoritatea de înregistrare, separată de urna de vot (ca în Belenios): semnează cu cheia ei fiecare
-- credential înregistrat, iar urna și verificatorul public acceptă doar credentiale semnate. Cine controlează
-- urna sau baza ei de date nu poate adăuga alegători inventați fără cheia autorității.
-- Scrutinele create înainte de această migrare nu au cheie (NULL): verificatorul spune că nu există autoritate.
ALTER TABLE elections
  ADD COLUMN registrar_pubkey text;

ALTER TABLE registrations
  ADD COLUMN registrar_signature text;

INSERT INTO schema_migrations (name) VALUES ('010_registrar.sql');

-- ───────────── 011_rate_limits.sql ─────────────

-- Contoarele limitării de rată pentru rutele sensibile (token-ul comisiei, autentificarea, înregistrarea,
-- token-urile trustees), păstrate în bază: mai multe instanțe ale serverului împart aceleași contoare, iar o
-- repornire nu dă unui atacator încercări noi. Cheia e un SHA-256 (ruta + adresa IP), nu adresa în clar.
-- Fereastră fixă: `hits` cereri până la `window_end`; peste limită, adresa e blocată până la `blocked_until`.
-- Limita generală (600 de cereri pe minut, pe toate rutele) rămâne în memoria fiecărei instanțe: e doar o
-- frână împotriva abuzului, iar un drum în plus până la bază la fiecare cerere ar încetini tot serverul.
CREATE TABLE rate_limits (
  key            text NOT NULL,
  throttler      text NOT NULL,
  hits           integer NOT NULL,
  window_end     timestamptz NOT NULL,
  blocked_until  timestamptz,
  PRIMARY KEY (key, throttler)
);

CREATE INDEX rate_limits_window_end ON rate_limits (window_end);

ALTER TABLE rate_limits ENABLE ROW LEVEL SECURITY;

INSERT INTO schema_migrations (name) VALUES ('011_rate_limits.sql');

COMMIT;
