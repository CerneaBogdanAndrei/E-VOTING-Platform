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
