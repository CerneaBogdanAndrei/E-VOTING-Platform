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
