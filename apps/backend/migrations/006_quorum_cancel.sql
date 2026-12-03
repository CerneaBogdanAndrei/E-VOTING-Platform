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
