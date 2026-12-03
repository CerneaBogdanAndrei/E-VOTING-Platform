-- Autoritatea de înregistrare, separată de urna de vot (ca în Belenios): semnează cu cheia ei fiecare
-- credential înregistrat, iar urna și verificatorul public acceptă doar credentiale semnate. Cine controlează
-- urna sau baza ei de date nu poate adăuga alegători inventați fără cheia autorității.
-- Scrutinele create înainte de această migrare nu au cheie (NULL): verificatorul spune că nu există autoritate.
ALTER TABLE elections
  ADD COLUMN registrar_pubkey text;

ALTER TABLE registrations
  ADD COLUMN registrar_signature text;
