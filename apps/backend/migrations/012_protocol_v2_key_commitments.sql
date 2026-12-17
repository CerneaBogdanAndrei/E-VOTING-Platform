-- Versiunea 1.0: protocolul 2. Fiecare scrutin își știe versiunea, ca cele vechi să se verifice în
-- continuare după regulile lor:
--   1 = scrutinele create înainte (amprenta CNP HMAC(k, CNP), cheile trustees publicate direct);
--   2 = cele noi: fiecare trustee publică întâi angajamentul cheii și abia după ce le-au publicat toți, cheia
--       (constatarea A4 din docs/AUDIT-CRIPTOGRAFIC.md); amprenta CNP e un pseudonim diferit la fiecare scrutin.
ALTER TABLE elections ADD COLUMN protocol_version smallint NOT NULL DEFAULT 1 CHECK (protocol_version IN (1, 2));
ALTER TABLE elections ALTER COLUMN protocol_version SET DEFAULT 2;

-- H(domeniu ‖ scrutin ‖ trustee ‖ Yᵢ ‖ dovada), publicat înaintea cheii (packages/crypto, keyCommitment)
ALTER TABLE trustees ADD COLUMN key_commitment text CHECK (key_commitment ~ '^[0-9a-f]{64}$');
ALTER TABLE trustees ADD COLUMN committed_at timestamptz;
