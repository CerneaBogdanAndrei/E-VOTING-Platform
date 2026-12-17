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
