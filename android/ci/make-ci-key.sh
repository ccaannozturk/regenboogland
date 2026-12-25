#!/usr/bin/env bash
# Creates a throwaway signing key for CI builds and exports it to later steps via $GITHUB_ENV.
# It has nothing to do with the release key; it only lets assembleRelease/assembleQa produce signed, installable APKs.
set -euo pipefail
DIR="${RUNNER_TEMP:-$(mktemp -d)}"
PW="$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 20)"
echo "::add-mask::$PW"
keytool -genkeypair -keystore "$DIR/ci.jks" -storetype PKCS12 -storepass "$PW" -keypass "$PW" \
  -alias ci -keyalg RSA -keysize 2048 -validity 30 -dname "CN=Regenboogland CI throwaway" > /dev/null
{
  echo "RELEASE_KEYSTORE_FILE=$DIR/ci.jks"
  echo "RELEASE_KEYSTORE_PASSWORD=$PW"
  echo "RELEASE_KEY_ALIAS=ci"
  echo "RELEASE_KEY_PASSWORD=$PW"
} >> "${GITHUB_ENV:?GITHUB_ENV is not set}"
