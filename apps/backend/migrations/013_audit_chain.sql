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
