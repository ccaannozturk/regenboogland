#!/usr/bin/env bash
# Runs inside reactivecircus/android-emulator-runner, after the APKs are built.
# Env: WM_SIZE (e.g. 1920x1200), WM_DENSITY (e.g. 240), RUN_UPDATE_TEST (1/0),
#      QA_N, QA_N1, QA_N1_CODE, QA_N1_NAME (when RUN_UPDATE_TEST=1).
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
ART="$ROOT/android/build/ci-artifacts"
PKG=io.github.ccaannozturk.regenboogland
mkdir -p "$ART"
FAILED=0
step() { echo; echo "===== $* ====="; }
fail() { echo "FAILED: $*"; FAILED=1; }
shot() { adb exec-out screencap -p > "$ART/$1.png" || true; }

adb wait-for-device
until [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = "1" ]; do sleep 2; done
adb shell input keyevent 82 || true
# Skip the one-time 'Viewing full screen' tutorial dialog; it would swallow taps and the back key.
adb shell settings put secure immersive_mode_confirmations confirmed || true
adb shell wm size "$WM_SIZE"
adb shell wm density "$WM_DENSITY"
adb shell wm size | tee "$ART/display.txt"
adb shell wm density | tee -a "$ART/display.txt"
adb shell getprop ro.build.version.sdk | tee -a "$ART/display.txt"
sleep 3
shot 00-home

step "instrumented tests (debug build, placeholder page)"
( cd "$ROOT/android" && ./gradlew connectedDebugAndroidTest -PwebPlaceholder=true --stacktrace ) || fail "connectedDebugAndroidTest"
cp -R "$ROOT/android/app/build/reports/androidTests" "$ART/androidTests" 2>/dev/null || true
cp -R "$ROOT/android/app/build/outputs/androidTest-results" "$ART/androidTest-results" 2>/dev/null || true

step "install and start (debug build)"
adb uninstall "$PKG" > /dev/null 2>&1 || true
adb install -r "$ROOT/android/app/build/outputs/apk/debug/app-debug.apk" || fail "install debug"
adb logcat -c
adb shell am start -n "$PKG/.MainActivity" > /dev/null || fail "start"
sleep 12
shot 01-started
adb shell pidof "$PKG" > /dev/null || fail "app process is not running"
WEBLOG="$(adb logcat -d -s RegenboogWeb:I)"
grep -q "STATE name=" <<< "$WEBLOG" || fail "page did not report STATE"
FULLLOG="$(adb logcat -d)"
if grep -q "FATAL EXCEPTION" <<< "$FULLLOG"; then fail "crash in logcat"; grep -A15 "FATAL EXCEPTION" <<< "$FULLLOG" | head -60; fi

step "landscape stays locked"
python3 "$ROOT/android/ci/ui.py" pngsize "$ART/01-started.png" || fail "start screenshot is not landscape"
IGNORE="$(adb shell wm get-ignore-orientation-request 2>&1 | tr -d '\r')"
echo "large-screen policy 'ignore orientation request': $IGNORE" | tee -a "$ART/display.txt"
# 1. The user locks the display to portrait. Large-screen policy may then letterbox the app instead of rotating the display,
#    but the app's own content must stay landscape either way.
adb shell wm user-rotation lock 1 || adb shell settings put system user_rotation 1
sleep 4
shot 02-user-rotation-portrait
python3 "$ROOT/android/ci/ui.py" app-landscape --package "$PKG" || fail "app content is not landscape when the user rotation is portrait"
# 2. Where the policy lets the app decide, its manifest lock must rotate the display to landscape.
adb shell wm set-ignore-orientation-request false || true
sleep 4
shot 02b-policy-off-portrait-lock
python3 "$ROOT/android/ci/ui.py" pngsize "$ART/02b-policy-off-portrait-lock.png" || fail "display did not rotate to landscape for the landscape-locked app (policy off)"
case "$IGNORE" in *true*) adb shell wm set-ignore-orientation-request true || true;; esac
adb shell wm user-rotation free || true
adb shell settings put system accelerometer_rotation 1 || true

step "back button and pause/resume reach the page"
adb shell input keyevent KEYCODE_BACK
sleep 2
adb shell input keyevent KEYCODE_HOME
sleep 2
adb shell am start -n "$PKG/.MainActivity" > /dev/null
sleep 3
adb logcat -d -s RegenboogWeb:I | grep -E "NATIVE" | grep -E '"type":"(back|pause|resume)"' | sort -u | tee "$ART/native-events.txt"
for t in back pause resume; do grep -q "\"type\":\"$t\"" "$ART/native-events.txt" || fail "no '$t' event reached the page"; done
shot 03-after-resume
adb logcat -d > "$ART/logcat-start.txt" || true

if [ "${RUN_UPDATE_TEST:-0}" = "1" ]; then
  step "update test"
  bash "$ROOT/android/ci/update-test.sh" "$QA_N" "$QA_N1" "$QA_N1_CODE" "$QA_N1_NAME" "$ART" || fail "update test"
  adb logcat -d > "$ART/logcat-update.txt" || true
fi

echo
if [ "$FAILED" = "1" ]; then echo "EMULATOR JOB FAILED"; exit 1; fi
echo "EMULATOR JOB OK"
