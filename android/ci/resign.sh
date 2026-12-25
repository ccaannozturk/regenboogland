#!/usr/bin/env bash
# Re-signs an APK with v1 (JAR), v2 and v3 signatures. AGP skips v1 when minSdk is 24 or higher even if it is
# enabled in the signing config, but the release is required to carry all three, so apksigner does it explicitly.
#   resign.sh <in.apk> <out.apk>      key from RELEASE_KEYSTORE_FILE, RELEASE_KEYSTORE_PASSWORD, RELEASE_KEY_ALIAS, RELEASE_KEY_PASSWORD
set -euo pipefail
IN="$1"; OUT="$2"
APKSIGNER="$(find "$ANDROID_HOME/build-tools" -name apksigner | sort -V | tail -1)"
"$APKSIGNER" sign --ks "$RELEASE_KEYSTORE_FILE" --ks-key-alias "$RELEASE_KEY_ALIAS" \
  --ks-pass env:RELEASE_KEYSTORE_PASSWORD --key-pass env:RELEASE_KEY_PASSWORD \
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true \
  --out "$OUT" "$IN"
