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
