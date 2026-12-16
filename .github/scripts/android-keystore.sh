#!/usr/bin/env bash
# Cheia cu care se semnează build-ul release în CI (vezi apps/mobile/plugins/with-release-signing.js).
#
#   android-keystore.sh release     cheia proiectului, din secretele GitHub; pică dacă lipsesc
#   android-keystore.sh temporara   o cheie nouă, aruncată după job: pentru build-urile de verificare
#                                   (branch-uri, emulator), care nu se publică niciodată
#
# Scrie fișierul în $RUNNER_TEMP și pune cele patru variabile ANDROID_* în $GITHUB_ENV, pentru pașii următori.
# Secretele (release): ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD.
set -euo pipefail

mode="${1:?folosire: android-keystore.sh release|temporara}"
keystore="$RUNNER_TEMP/release.p12"

case "$mode" in
  release)
    missing=()
    for v in ANDROID_KEYSTORE_BASE64 ANDROID_KEYSTORE_PASSWORD ANDROID_KEY_ALIAS ANDROID_KEY_PASSWORD; do
      [ -n "${!v:-}" ] || missing+=("$v")
    done
    if [ "${#missing[@]}" -gt 0 ]; then
      echo "::error::Lipsesc secretele de semnare: ${missing[*]}. Generează cheia cu node scripts/generate-release-keystore.mjs și pune-le în Settings → Secrets and variables → Actions."
      exit 1
    fi
    printf '%s' "$ANDROID_KEYSTORE_BASE64" | base64 --decode > "$keystore"
    password="$ANDROID_KEYSTORE_PASSWORD"
    alias="$ANDROID_KEY_ALIAS"
    key_password="$ANDROID_KEY_PASSWORD"
    # cheia trebuie să se deschidă cu parola dată (altfel Gradle ar pica mult mai târziu, cu un mesaj vag)
    if ! keytool -list -storetype PKCS12 -keystore "$keystore" -storepass:env ANDROID_KEYSTORE_PASSWORD -alias "$alias" > /dev/null; then
      echo "::error::Cheia din ANDROID_KEYSTORE_BASE64 nu se deschide cu ANDROID_KEYSTORE_PASSWORD sau nu conține alias-ul $alias."
      exit 1
    fi
    ;;
  temporara)
    password="$(openssl rand -hex 24)"
    alias="verificare"
    key_password="$password"
    EVOTING_KEYSTORE_PASSWORD="$password" keytool -genkeypair -noprompt -storetype PKCS12 -keystore "$keystore" \
      -alias "$alias" -keyalg RSA -keysize 2048 -validity 1 -dname "CN=Build de verificare (nu se publica), C=RO" \
      -storepass:env EVOTING_KEYSTORE_PASSWORD -keypass:env EVOTING_KEYSTORE_PASSWORD > /dev/null
    echo "Cheie temporară generată: APK-ul acestui build e doar pentru verificare și nu se publică."
    ;;
  *)
    echo "::error::mod necunoscut: $mode (release sau temporara)"
    exit 1
    ;;
esac

echo "::add-mask::$password"
[ "$key_password" = "$password" ] || echo "::add-mask::$key_password"
{
  echo "ANDROID_KEYSTORE_PATH=$keystore"
  echo "ANDROID_KEYSTORE_PASSWORD=$password"
  echo "ANDROID_KEY_ALIAS=$alias"
  echo "ANDROID_KEY_PASSWORD=$key_password"
} >> "$GITHUB_ENV"
