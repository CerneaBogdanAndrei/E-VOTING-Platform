#!/bin/sh
# Pentru demo (docker-compose.dev.yml): dacă e cerut și nu există încă, generează PKI-ul de test (CSCA +
# Document Signer) în volumul partajat, ca înregistrarea NFC cu cipuri simulate să funcționeze.
# În producție (NODE_ENV=production) doar cu ALLOW_TEST_PKI=true; altfel serverul oricum refuză să pornească,
# iar PKI-ul nu se mai scrie în volum.
set -e
allowed=true
if [ "$NODE_ENV" = "production" ] && [ "$ALLOW_TEST_PKI" != "true" ]; then allowed=false; fi
if [ "$GENERATE_TEST_PKI" = "true" ] && [ "$allowed" = "true" ] && [ -n "$PKI_DIR" ] && [ ! -f "$PKI_DIR/test-dsc.json" ]; then
  node dist/src/nfc/test-pki-cli.js "$PKI_DIR"
fi
exec "$@"
