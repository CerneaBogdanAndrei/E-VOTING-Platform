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
