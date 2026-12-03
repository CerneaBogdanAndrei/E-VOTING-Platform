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
