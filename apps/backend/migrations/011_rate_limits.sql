-- Contoarele limitării de rată pentru rutele sensibile (token-ul comisiei, autentificarea, înregistrarea,
-- token-urile trustees), păstrate în bază: mai multe instanțe ale serverului împart aceleași contoare, iar o
-- repornire nu dă unui atacator încercări noi. Cheia e un SHA-256 (ruta + adresa IP), nu adresa în clar.
-- Fereastră fixă: `hits` cereri până la `window_end`; peste limită, adresa e blocată până la `blocked_until`.
-- Limita generală (600 de cereri pe minut, pe toate rutele) rămâne în memoria fiecărei instanțe: e doar o
-- frână împotriva abuzului, iar un drum în plus până la bază la fiecare cerere ar încetini tot serverul.
CREATE TABLE rate_limits (
  key            text NOT NULL,
  throttler      text NOT NULL,
  hits           integer NOT NULL,
  window_end     timestamptz NOT NULL,
  blocked_until  timestamptz,
  PRIMARY KEY (key, throttler)
);

CREATE INDEX rate_limits_window_end ON rate_limits (window_end);

ALTER TABLE rate_limits ENABLE ROW LEVEL SECURITY;
