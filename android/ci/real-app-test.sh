#!/usr/bin/env bash
# Runs inside reactivecircus/android-emulator-runner: the real-app test (see real-app-test.mjs).
# Env: APK_OLD, APK_NEW (signed QA APKs), CODE_OLD, CODE_NEW, NAME_OLD, NAME_NEW, WM_SIZE, WM_DENSITY.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
export ART="$ROOT/android/build/ci-artifacts-real"
mkdir -p "$ART"
node --version
# host side: shows whether the emulator itself ran out of memory or died
( while sleep 5; do echo "$(date +%T) $(free -m | awk 'NR==2{print "used",$3,"avail",$7}') qemu $(ps -eo rss,comm --sort=-rss | awk '/qemu/{print int($1/1024)"MB";exit}')"; done > "$ART/host-memory.txt" ) &
HOSTMON=$!
adb version | head -1
node "$ROOT/android/ci/real-app-test.mjs" 2>&1 | tee "$ART/run.log"
RC=${PIPESTATUS[0]}
kill $HOSTMON
sudo dmesg | tail -n 60 > "$ART/host-dmesg.txt" 2>/dev/null || true
timeout 20 adb devices | tee -a "$ART/host-memory.txt"
timeout 30 adb logcat -d -t 3000 > "$ART/logcat-tail.txt" 2>/dev/null || true
exit "$RC"
