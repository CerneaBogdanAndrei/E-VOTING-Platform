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

-- ───────────── 012_protocol_v2_key_commitments.sql ─────────────

-- Versiunea 1.0: protocolul 2. Fiecare scrutin își știe versiunea, ca cele vechi să se verifice în
-- continuare după regulile lor:
--   1 = scrutinele create înainte (amprenta CNP HMAC(k, CNP), cheile trustees publicate direct);
--   2 = cele noi: fiecare trustee publică întâi angajamentul cheii și abia după ce le-au publicat toți, cheia
--       (constatarea A4 din docs/AUDIT-CRIPTOGRAFIC.md); amprenta CNP e un pseudonim diferit la fiecare scrutin.
ALTER TABLE elections ADD COLUMN protocol_version smallint NOT NULL DEFAULT 1 CHECK (protocol_version IN (1, 2));
ALTER TABLE elections ALTER COLUMN protocol_version SET DEFAULT 2;

-- H(domeniu ‖ scrutin ‖ trustee ‖ Yᵢ ‖ dovada), publicat înaintea cheii (packages/crypto, keyCommitment)
ALTER TABLE trustees ADD COLUMN key_commitment text CHECK (key_commitment ~ '^[0-9a-f]{64}$');
ALTER TABLE trustees ADD COLUMN committed_at timestamptz;

INSERT INTO schema_migrations (name) VALUES ('012_protocol_v2_key_commitments.sql');

-- ───────────── 013_audit_chain.sql ─────────────

-- Jurnalul de audit devine append-only, ca registrul, decriptările și rezultatul, și primește un lanț de hash-uri,
-- calculat chiar de baza de date (un trigger la fiecare INSERT), deci nicio cale din aplicație nu-l poate ocoli.
-- Fiecare scrutin are lanțul lui (acțiunile fără scrutin, de exemplu membrii comisiei, au unul comun, cu ID gol):
--
--   geneza  = SHA-256(LP('evoting/v2/audit-genesis', scrutin))
--   intrare = SHA-256(LP('evoting/v2/audit', scrutin, seq, prev_hash, actor, action, payload_text, created_text))
--
-- LP = fiecare parte precedată de lungimea ei în octeți (4 octeți, big-endian), în UTF-8; aceeași codificare ca în
-- packages/crypto (lengthPrefixed) și în docs/SPECIFICATIE.md. payload_text e textul JSON publicat (payload::text),
-- created_text ora ISO 8601 în UTC, cu milisecunde.

-- jurnalul păstrează și acțiunile unui scrutin șters în configurare: legătura rămâne doar ca text
ALTER TABLE audit_log DROP CONSTRAINT IF EXISTS audit_log_election_id_fkey;

ALTER TABLE audit_log
  ADD COLUMN seq bigint,
  ADD COLUMN prev_hash text,
  ADD COLUMN entry_hash text,
  ADD COLUMN payload_text text,
  ADD COLUMN created_text text;

-- părțile unui mesaj, fiecare cu lungimea ei în față (4 octeți big-endian), în UTF-8
CREATE FUNCTION audit_lp(parts text[]) RETURNS bytea
  LANGUAGE plpgsql IMMUTABLE
  SET search_path = ''
AS $$
DECLARE
  v_out bytea := ''::bytea;
  v_part text;
  v_bytes bytea;
BEGIN
  FOREACH v_part IN ARRAY parts LOOP
    v_bytes := convert_to(v_part, 'UTF8');
    v_out := v_out || int4send(octet_length(v_bytes)) || v_bytes;
  END LOOP;
  RETURN v_out;
END;
$$;

CREATE FUNCTION audit_iso(t timestamptz) RETURNS text
  LANGUAGE sql IMMUTABLE
  SET search_path = ''
AS $$ SELECT to_char(t AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') $$;

-- intrările existente intră în lanț în ordinea în care au fost scrise
DO $$
DECLARE
  r record;
  v_eid text;
  v_current text := NULL;
  v_seq bigint := 0;
  v_prev text;
  v_payload text;
  v_created text;
  v_hash text;
BEGIN
  FOR r IN SELECT id, election_id, actor, action, payload, created_at FROM public.audit_log ORDER BY coalesce(election_id, ''), id LOOP
    v_eid := coalesce(r.election_id, '');
    IF v_current IS NULL OR v_eid <> v_current THEN
      v_current := v_eid;
      v_seq := 0;
      v_prev := encode(sha256(public.audit_lp(ARRAY['evoting/v2/audit-genesis', v_eid])), 'hex');
    END IF;
    v_seq := v_seq + 1;
    v_payload := coalesce(r.payload::text, '');
    v_created := public.audit_iso(r.created_at);
    v_hash := encode(sha256(public.audit_lp(ARRAY['evoting/v2/audit', v_eid, v_seq::text, v_prev, r.actor, r.action, v_payload, v_created])), 'hex');
    UPDATE public.audit_log SET seq = v_seq, prev_hash = v_prev, entry_hash = v_hash, payload_text = v_payload, created_text = v_created WHERE id = r.id;
    v_prev := v_hash;
  END LOOP;
END;
$$;

ALTER TABLE audit_log
  ALTER COLUMN seq SET NOT NULL,
  ALTER COLUMN prev_hash SET NOT NULL,
  ALTER COLUMN entry_hash SET NOT NULL,
  ALTER COLUMN payload_text SET NOT NULL,
  ALTER COLUMN created_text SET NOT NULL;

-- un singur număr pentru fiecare poziție din fiecare lanț (și citirea rapidă a ultimei intrări)
CREATE UNIQUE INDEX audit_log_chain_seq ON audit_log ((coalesce(election_id, '')), seq);

-- Fiecare intrare nouă: blocarea lanțului scrutinului până la COMMIT (intrările se scriu pe rând), apoi
-- numărul, hash-ul anterior, ora și hash-ul ei. Ora se ia aici, după blocare (nu la începutul tranzacției),
-- ca lanțul să fie și în ordinea timpului, chiar cu tranzacții simultane.
CREATE FUNCTION audit_log_chain() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = ''
AS $$
DECLARE
  v_eid text := coalesce(NEW.election_id, '');
  v_last record;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('evoting/audit_log/' || v_eid, 0));
  SELECT seq, entry_hash, created_at INTO v_last FROM public.audit_log
    WHERE coalesce(election_id, '') = v_eid ORDER BY seq DESC LIMIT 1;
  NEW.created_at := greatest(clock_timestamp(), coalesce(v_last.created_at, '-infinity'::timestamptz));
  NEW.seq := coalesce(v_last.seq, 0) + 1;
  NEW.prev_hash := coalesce(v_last.entry_hash, encode(sha256(public.audit_lp(ARRAY['evoting/v2/audit-genesis', v_eid])), 'hex'));
  NEW.payload_text := coalesce(NEW.payload::text, '');
  NEW.created_text := public.audit_iso(NEW.created_at);
  NEW.entry_hash := encode(sha256(public.audit_lp(ARRAY[
    'evoting/v2/audit', v_eid, NEW.seq::text, NEW.prev_hash, NEW.actor, NEW.action, NEW.payload_text, NEW.created_text
  ])), 'hex');
  RETURN NEW;
END;
$$;

CREATE TRIGGER audit_log_chain
  BEFORE INSERT ON audit_log
  FOR EACH ROW EXECUTE FUNCTION audit_log_chain();

-- ce s-a scris nu se mai schimbă (aceeași funcție ca la registru, din 005_append_only.sql)
CREATE TRIGGER audit_log_append_only
  BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION append_only();

CREATE TRIGGER audit_log_no_truncate
  BEFORE TRUNCATE ON audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION append_only();

INSERT INTO schema_migrations (name) VALUES ('013_audit_chain.sql');

-- ───────────── 014_board_timestamps.sql ─────────────

-- Marca de timp RFC 3161 pusă pe registru la închiderea votului (protocolul 2). La închidere se scrie rândul cu
-- amprenta registrului de atunci; marca (TimeStampToken-ul autorității) se cere după COMMIT și se reîncearcă până
-- reușește (autoritatea poate fi temporar indisponibilă). Odată primită, marca nu se mai schimbă și nu se șterge.
CREATE TABLE board_timestamps (
  election_id   text PRIMARY KEY REFERENCES elections (id),
  -- intrarea marcată: ultima de la închidere (0 = registru gol) și hash-ul ei
  board_seq     integer NOT NULL CHECK (board_seq >= 0),
  board_head    text NOT NULL CHECK (board_head ~ '^[0-9a-f]{64}$'),
  -- SHA-256 al declarației LP('evoting/v2/board-timestamp', scrutin, seq, head) (packages/crypto, board.ts)
  imprint       text NOT NULL CHECK (imprint ~ '^[0-9a-f]{64}$'),
  tsa_url       text NOT NULL,
  -- TimeStampToken (DER, base64) și ora semnată de autoritate; NULL până răspunde
  token         text,
  gen_time      timestamptz,
  attempts      integer NOT NULL DEFAULT 0,
  last_error    text,
  requested_at  timestamptz NOT NULL DEFAULT now(),
  stamped_at    timestamptz,
  CHECK ((token IS NULL) = (gen_time IS NULL))
);

ALTER TABLE board_timestamps ENABLE ROW LEVEL SECURITY;

-- cât timp marca lipsește, rândul se poate actualiza (încercările, eroarea, apoi marca); după aceea, nu
CREATE FUNCTION board_timestamps_final() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' OR OLD.token IS NOT NULL THEN
    RAISE EXCEPTION 'marca de timp a registrului e definitivă: % interzis', TG_OP;
  END IF;
  IF NEW.election_id <> OLD.election_id OR NEW.board_seq <> OLD.board_seq OR NEW.board_head <> OLD.board_head OR NEW.imprint <> OLD.imprint THEN
    RAISE EXCEPTION 'amprenta registrului marcată la închidere nu se schimbă';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER board_timestamps_final
  BEFORE UPDATE OR DELETE ON board_timestamps
  FOR EACH ROW EXECUTE FUNCTION board_timestamps_final();

CREATE TRIGGER board_timestamps_no_truncate
  BEFORE TRUNCATE ON board_timestamps
  FOR EACH STATEMENT EXECUTE FUNCTION append_only();

INSERT INTO schema_migrations (name) VALUES ('014_board_timestamps.sql');

-- ───────────── 015_audited_ballots.sql ─────────────

-- Buletinele auditate (provocarea Benaloh, ca în Helios): aplicația publică buletinul pe care alegătorul a ales
-- să-l auditeze, cu numerele aleatoare r, sub un cod scurt; pe alt dispozitiv, site-ul îl ia după cod și reface
-- criptarea. Un buletin auditat nu se mai trimite la vot și nu e legat de credential sau de identitate.
CREATE TABLE audited_ballots (
  code         text PRIMARY KEY CHECK (code ~ '^[23456789ABCDEFGHJKMNPQRSTVWXYZ]{8}$'),
  election_id  text NOT NULL REFERENCES elections (id),
  ciphertexts  jsonb NOT NULL,
  secrets      jsonb NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX audited_ballots_election ON audited_ballots (election_id);

ALTER TABLE audited_ballots ENABLE ROW LEVEL SECURITY;

INSERT INTO schema_migrations (name) VALUES ('015_audited_ballots.sql');

-- ───────────── 016_identity_purge.sql ─────────────

-- GDPR, limitarea stocării: după perioada de contestații, comisia șterge definitiv datele de identitate ale unui
-- scrutin încheiat. Se șterg lista de eligibili (amprentele CNP) și legătura dintre persoane și credentiale
-- (registrations.cnp_hmac devine NULL); rămân intacte registrul, credentialele publice cu semnătura autorității de
-- înregistrare, dovezile, decriptările, rezultatul, jurnalul de audit și marca de timp, deci totul se verifică la fel.
ALTER TABLE registrations ALTER COLUMN cnp_hmac DROP NOT NULL;

ALTER TABLE elections
  ADD COLUMN purged_at timestamptz,
  -- câți eligibili erau înainte de ștergere (participarea și cvorumul se afișează în continuare)
  ADD COLUMN purged_eligible integer CHECK (purged_eligible >= 0);

-- după ștergere, la acel scrutin nu mai poate intra nicio amprentă CNP, nici direct în bază
CREATE FUNCTION identity_purged_guard() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = ''
AS $$
BEGIN
  IF NEW.cnp_hmac IS NOT NULL AND EXISTS (SELECT 1 FROM public.elections WHERE id = NEW.election_id AND purged_at IS NOT NULL) THEN
    RAISE EXCEPTION 'datele de identitate ale scrutinului % au fost șterse: % nu mai primește amprente CNP', NEW.election_id, TG_TABLE_NAME;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER registrations_identity_purged
  BEFORE INSERT OR UPDATE ON registrations
  FOR EACH ROW EXECUTE FUNCTION identity_purged_guard();

CREATE TRIGGER eligible_voters_identity_purged
  BEFORE INSERT OR UPDATE ON eligible_voters
  FOR EACH ROW EXECUTE FUNCTION identity_purged_guard();

-- ștergerea e definitivă: purged_at nu se mai schimbă odată pus
CREATE FUNCTION elections_purge_final() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = ''
AS $$
BEGIN
  IF OLD.purged_at IS NOT NULL AND (NEW.purged_at IS DISTINCT FROM OLD.purged_at OR NEW.purged_eligible IS DISTINCT FROM OLD.purged_eligible) THEN
    RAISE EXCEPTION 'ștergerea datelor de identitate ale scrutinului % e definitivă', OLD.id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER elections_purge_final
  BEFORE UPDATE OF purged_at, purged_eligible ON elections
  FOR EACH ROW EXECUTE FUNCTION elections_purge_final();

INSERT INTO schema_migrations (name) VALUES ('016_identity_purge.sql');

-- ───────────── 017_commission_sessions_dual_control.sql ─────────────

-- Sesiunile comisiei și confirmarea dublă.
--
-- Sesiunile: token-ul membrului (sau ADMIN_TOKEN) se dă doar la intrare; panoul lucrează apoi cu un token de sesiune,
-- păstrat aici doar ca SHA-256, care expiră după o perioadă fără activitate (ADMIN_SESSION_MINUTES) și cel mult după
-- 12 ore, și se invalidează la ieșire sau la revocarea membrului.
CREATE TABLE commission_sessions (
  token_hash   text PRIMARY KEY,
  -- `root` pentru ADMIN_TOKEN, altfel ID-ul membrului
  member_id    text NOT NULL,
  name         text NOT NULL,
  role         text NOT NULL CHECK (role IN ('comisie', 'observator')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL,
  revoked_at   timestamptz
);

CREATE INDEX commission_sessions_member ON commission_sessions (member_id);
ALTER TABLE commission_sessions ENABLE ROW LEVEL SECURITY;

-- Confirmarea dublă: închiderea, anularea și ștergerea datelor de identitate le cere un membru și le aprobă (sau le
-- respinge) altul, cu altă identitate. Ambii pași apar și în jurnalul de audit.
CREATE TABLE pending_actions (
  id                 text PRIMARY KEY,
  election_id        text NOT NULL REFERENCES elections (id),
  action             text NOT NULL CHECK (action IN ('close', 'cancel', 'purge')),
  reason             text,
  requested_by_id    text NOT NULL,
  requested_by_name  text NOT NULL,
  requested_at       timestamptz NOT NULL DEFAULT now(),
  expires_at         timestamptz NOT NULL,
  status             text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'withdrawn', 'expired', 'failed')),
  decided_by_id      text,
  decided_by_name    text,
  decided_at         timestamptz,
  error              text,
  -- cine aprobă nu poate fi cel care a cerut
  CHECK (status <> 'approved' OR decided_by_id <> requested_by_id)
);

CREATE INDEX pending_actions_election ON pending_actions (election_id, requested_at DESC);
-- o singură cerere în așteptare pentru aceeași acțiune la același scrutin
CREATE UNIQUE INDEX pending_actions_one_pending ON pending_actions (election_id, action) WHERE status = 'pending';
ALTER TABLE pending_actions ENABLE ROW LEVEL SECURITY;

INSERT INTO schema_migrations (name) VALUES ('017_commission_sessions_dual_control.sql');

-- ───────────── 018_active_authentication_challenges.sql ─────────────

-- Active Authentication cu provocarea serverului (limita A8 din auditul criptografic).
--
-- Politica per scrutin, pentru scrutinele „doar NFC”: `if-available` (implicit) cere semnătura cipului peste
-- provocarea serverului doar dacă documentul are Active Authentication (DG15 în SOD); `required` refuză și
-- documentele fără DG15.
ALTER TABLE elections
  ADD COLUMN active_auth text NOT NULL DEFAULT 'if-available' CHECK (active_auth IN ('if-available', 'required'));

-- Provocările de 8 octeți (ICAO 9303) date telefonului înaintea citirii cipului: legate de scrutin, de unică folosință,
-- cu expirare scurtă. Nu conțin nimic despre persoană; se șterg odată cu scrutinul și la câteva ore după expirare.
CREATE TABLE nfc_challenges (
  id          text PRIMARY KEY,
  election_id text NOT NULL REFERENCES elections (id) ON DELETE CASCADE,
  nonce       bytea NOT NULL CHECK (octet_length(nonce) = 8),
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz
);

CREATE INDEX nfc_challenges_expiry ON nfc_challenges (expires_at);
ALTER TABLE nfc_challenges ENABLE ROW LEVEL SECURITY;

INSERT INTO schema_migrations (name) VALUES ('018_active_authentication_challenges.sql');

COMMIT;
