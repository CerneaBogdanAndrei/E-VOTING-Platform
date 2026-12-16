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
