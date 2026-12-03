-- Mai multe scrutine pe același buletin (de exemplu Consiliul Facultății și Senatul), cu o singură
-- înregistrare și un singur vot. Opțiunile fiecărui scrutin stau una după alta pe buletin, scrutin
-- după scrutin; un scrutin obișnuit are aici un singur rând, cu titlul lui.
CREATE TABLE contests (
  id           text PRIMARY KEY,
  election_id  text NOT NULL REFERENCES elections (id),
  title        text NOT NULL,
  position     integer NOT NULL CHECK (position >= 0),
  UNIQUE (election_id, position)
);
ALTER TABLE contests ENABLE ROW LEVEL SECURITY;

-- scrutinele existente: câte un singur scrutin pe buletin
INSERT INTO contests (id, election_id, title, position) SELECT id || '-s1', id, title, 0 FROM elections;

ALTER TABLE candidates
  ADD COLUMN contest integer NOT NULL DEFAULT 0,
  ADD CONSTRAINT candidates_contest FOREIGN KEY (election_id, contest) REFERENCES contests (election_id, position);
