#!/usr/bin/env bash
# End-to-end test of the in-app updater on a running emulator.
#   update-test.sh <apk version N> <apk version N+1> <version code N+1> <version name N+1> <artifact dir>
# Both APKs are 'qa' builds signed with the same CI key. Flow:
#   1. install N, let the test page write progress into localStorage and IndexedDB
#   2. serve a version.json with a WRONG hash: the updater must refuse (code "hash")
#   3. serve the right one: the app checks, downloads, verifies, opens the system install dialog;
#      this script taps it (uiautomator); the system replaces the app
#   4. start the app again: new version number, same progress
# The 'install unknown apps' switch is pre-granted with appops; that screen is not driven here.
set -euo pipefail
PKG=io.github.ccaannozturk.regenboogland
APK_N="$1"; APK_N1="$2"; CODE_N1="$3"; NAME_N1="$4"; ART="$5"
HERE="$(cd "$(dirname "$0")" && pwd)"
PORT=8123
SERVE="$(mktemp -d)"
mkdir -p "$ART" "$SERVE/good" "$SERVE/bad"
shot() { adb exec-out screencap -p > "$ART/$1.png" || true; }
state_line() { adb logcat -d -s RegenboogWeb:I | grep -E "STATE name=" | tail -1 || true; }
wait_for_log() { # regex timeout_s
  local end=$((SECONDS + $2))
  while [ $SECONDS -lt $end ]; do
    local log; log="$(adb logcat -d -s RegenboogWeb:I)"
    if grep -Eq "$1" <<< "$log"; then return 0; fi
    sleep 2
  done
  return 1
}
field() { echo "$1" | sed -E "s/.* $2=([^ ]*).*/\1/"; }

# --- server files ---
cp "$APK_N1" "$SERVE/good/Regenboogland-update.apk"
cp "$APK_N1" "$SERVE/bad/Regenboogland-update.apk"
SIZE=$(stat -c %s "$APK_N1")
SHA=$(sha256sum "$APK_N1" | cut -d' ' -f1)
BADSHA=$(printf '%064d' 0)
cat > "$SERVE/good/version.json" <<JSON
{"versionCode":$CODE_N1,"versionName":"$NAME_N1","sha256":"$SHA","size":$SIZE,"apk":"http://10.0.2.2:$PORT/good/Regenboogland-update.apk","notes":["Test update"]}
JSON
cat > "$SERVE/bad/version.json" <<JSON
{"versionCode":$CODE_N1,"versionName":"$NAME_N1","sha256":"$BADSHA","size":$SIZE,"apk":"http://10.0.2.2:$PORT/bad/Regenboogland-update.apk","notes":["Test update"]}
JSON
python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$SERVE" > "$ART/update-server.log" 2>&1 &
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null || true' EXIT
sleep 1
curl -fsS "http://127.0.0.1:$PORT/good/version.json" > /dev/null

# --- 1. install N and write progress ---
adb uninstall "$PKG" > /dev/null 2>&1 || true
adb install -r "$APK_N" > /dev/null
adb shell appops set "$PKG" REQUEST_INSTALL_PACKAGES allow || true
adb logcat -c
adb shell am start -n "$PKG/.MainActivity" --es update_url "http://10.0.2.2:$PORT/bad/version.json" --ez auto_update true > /dev/null
wait_for_log "STATE name=" 60 || { shot update-01-no-state; echo "page never reported STATE"; exit 1; }
LINE1="$(state_line)"
echo "before: $LINE1"
SEED="$(field "$LINE1" ls)"
[ "$(field "$LINE1" idb)" = "$SEED" ] && [[ "$SEED" == seed-* ]] || { echo "progress was not written (ls/idb differ)"; exit 1; }
shot update-01-before

# --- 2. wrong hash must be refused ---
wait_for_log '"code":"hash"' 120 || { shot update-02-no-hash-error; adb logcat -d -s RegenboogWeb:I | tail -30; echo "updater did not refuse the wrong hash"; exit 1; }
echo "wrong hash refused: ok"
shot update-02-hash-refused
LOG_A="$(adb logcat -d -s RegenboogWeb:I)"
if grep -q '"state":"ready"' <<< "$LOG_A"; then echo "bad update reached ready"; exit 1; fi

# --- 3. right hash: download, verify, install ---
adb shell am force-stop "$PKG"
adb logcat -c
adb shell am start -n "$PKG/.MainActivity" --es update_url "http://10.0.2.2:$PORT/good/version.json" --ez auto_update true > /dev/null
wait_for_log "STATE name=" 60
wait_for_log '"state":"ready"' 150 || { shot update-03-not-ready; adb logcat -d -s RegenboogWeb:I | tail -30; echo "update never became ready"; exit 1; }
echo "downloaded and verified: ok"
shot update-03-ready
python3 "$HERE/ui.py" click-install --package "$PKG" --version-code "$CODE_N1" --timeout 240 --shots "$ART" \
  || { echo "system install did not finish"; exit 1; }
echo "installed by the system: ok"
sleep 3

# --- 4. start the new version; progress must be intact ---
adb logcat -c
adb shell am start -n "$PKG/.MainActivity" > /dev/null
wait_for_log "STATE name=" 60 || { shot update-04-no-state; echo "new version did not start"; exit 1; }
LINE2="$(state_line)"
echo "after: $LINE2"
shot update-04-after
[ "$(field "$LINE2" name)" = "$NAME_N1" ] || { echo "version name did not change"; exit 1; }
[ "$(field "$LINE2" code)" = "$CODE_N1" ] || { echo "version code did not change"; exit 1; }
[ "$(field "$LINE2" ls)" = "$SEED" ] || { echo "localStorage progress lost"; exit 1; }
[ "$(field "$LINE2" idb)" = "$SEED" ] || { echo "IndexedDB progress lost"; exit 1; }
echo "UPDATE TEST PASSED: $NAME_N1 running, progress '$SEED' kept"
