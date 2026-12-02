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
