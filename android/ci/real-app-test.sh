#!/usr/bin/env bash
# Runs inside reactivecircus/android-emulator-runner: the real-app test (see real-app-test.mjs).
# Env: APK_OLD, APK_NEW (signed QA APKs), CODE_OLD, CODE_NEW, NAME_OLD, NAME_NEW, WM_SIZE, WM_DENSITY.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
export ART="$ROOT/android/build/ci-artifacts-real"
mkdir -p "$ART"
node --version
adb version | head -1
node "$ROOT/android/ci/real-app-test.mjs" 2>&1 | tee "$ART/run.log"
RC=${PIPESTATUS[0]}
adb logcat -d -t 3000 > "$ART/logcat-tail.txt" 2>/dev/null || true
exit "$RC"
