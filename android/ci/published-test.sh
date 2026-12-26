#!/usr/bin/env bash
# Smoke test of the REAL signed, published APKs on an Android 16 emulator.
# Uses only adb + uiautomator dump (via published-ui.py): no DevTools, no update_url override.
#
# Env (set by .github/workflows/published.yml):
#   FROM_APK, TO_APK      downloaded signed release APKs
#   FROM_NAME, FROM_CODE  versionName / versionCode of FROM_APK
#   TO_NAME, TO_CODE      versionName / versionCode of TO_APK
#   WM_SIZE, WM_DENSITY   e.g. 1280x800, 160
#   ART                   optional artifact dir (default android/build/ci-artifacts-published)
set -uo pipefail

PKG="io.github.ccaannozturk.regenboogland"
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
UI="$HERE/published-ui.py"
ART="${ART:-$ROOT/android/build/ci-artifacts-published}"
SHOTS="$ART/shots"
DUMPS="$ART/dumps"
WM_SIZE="${WM_SIZE:-1280x800}"
WM_DENSITY="${WM_DENSITY:-160}"
W="${WM_SIZE%x*}"
H="${WM_SIZE#*x}"
FAILS=0
HOSTMON=""
LOGCAT_PID=""

mkdir -p "$ART" "$SHOTS" "$DUMPS"
TMP_XML="$DUMPS/_current.xml"

ts() { date -u +%H:%M:%S; }
log() { echo "$(ts) $*"; }
shot() {
  local name="$1"
  adb exec-out screencap -p > "$SHOTS/${name}.png" 2>/dev/null || true
}
save_fail_state() {
  local name
  name="$(echo "$1" | tr -c 'A-Za-z0-9._-' '_')"
  shot "fail-${name}"
  if [ -s "$TMP_XML" ]; then
    cp "$TMP_XML" "$DUMPS/fail-${name}.xml" 2>/dev/null || true
  fi
  python3 "$UI" dump --out "$DUMPS/fail-${name}-final.xml" --attempts 2 >/dev/null 2>&1 || true
}
pass() {
  log "PASS $1${2:+ - $2}"
}
fail() {
  FAILS=$((FAILS + 1))
  log "FAIL $1${2:+ - $2}"
  save_fail_state "$1"
}
ui_text() {
  [ -s "$TMP_XML" ] && python3 "$UI" text --xml "$TMP_XML" 2>/dev/null || echo "(no ui dump)"
}
dump_ui() {
  local attempts="${1:-3}"
  python3 "$UI" dump --out "$TMP_XML" --attempts "$attempts"
}
tap() {
  adb shell input tap "$1" "$2" >/dev/null
}
fallback_xy() {
  python3 "$UI" fallback-pos --name "$1" --width "$W" --height "$H"
}
installed_version() {
  local out name code
  out="$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r')"
  name="$(sed -nE 's/^[[:space:]]*versionName=([^[:space:]]+).*/\1/p' <<< "$out" | head -1)"
  code="$(sed -nE 's/^[[:space:]]*versionCode=([0-9]+).*/\1/p' <<< "$out" | head -1)"
  echo "${name:-?} ${code:-?}"
}
wait_for_text() { # needle timeout_s [attempts_per_dump]
  local needle="$1" timeout="$2" attempts="${3:-2}"
  local end=$((SECONDS + timeout))
  local saw_dump=0
  while [ "$SECONDS" -lt "$end" ]; do
    if dump_ui "$attempts" >/dev/null 2>&1; then
      saw_dump=1
      if python3 "$UI" contains --xml "$TMP_XML" --text "$needle" >/dev/null 2>&1; then
        return 0
      fi
    fi
    sleep 2
  done
  if [ "$saw_dump" -eq 0 ]; then
    return 2 # uiautomator dump never succeeded (likely continuous animation)
  fi
  return 1
}
wait_for_exact_and_tap() { # label timeout_s [scroll_after_s]
  local label="$1" timeout="$2" scroll_after="${3:-8}"
  local start=$SECONDS end=$((SECONDS + timeout))
  local scrolls=0
  while [ "$SECONDS" -lt "$end" ]; do
    if dump_ui 2 >/dev/null 2>&1; then
      local found
      if found="$(python3 "$UI" find --xml "$TMP_XML" --text "$label" --exact 2>/dev/null)"; then
        local x y
        read -r x y _ <<< "$found"
        log "tapping '$label' at $x,$y"
        tap "$x" "$y"
        return 0
      fi
      if [ "$scroll_after" -gt 0 ] && [ $((SECONDS - start)) -ge "$scroll_after" ] && [ "$scrolls" -lt 4 ]; then
        scrolls=$((scrolls + 1))
        if [ "$scrolls" -le 2 ]; then
          log "scrolling update panel down to look for '$label' ($scrolls/4)"
          adb shell input swipe $((W * 60 / 100)) $((H * 78 / 100)) $((W * 60 / 100)) $((H * 32 / 100)) 400 >/dev/null 2>&1 || true
        else
          log "scrolling update panel up to look for '$label' ($scrolls/4)"
          adb shell input swipe $((W * 60 / 100)) $((H * 32 / 100)) $((W * 60 / 100)) $((H * 78 / 100)) 400 >/dev/null 2>&1 || true
        fi
        sleep 1
        continue
      fi
    fi
    sleep 2
  done
  return 1
}

cleanup() {
  if [ -n "$LOGCAT_PID" ]; then
    kill "$LOGCAT_PID" 2>/dev/null || true
    wait "$LOGCAT_PID" 2>/dev/null || true
  fi
  if [ -n "$HOSTMON" ]; then
    kill "$HOSTMON" 2>/dev/null || true
  fi
  sudo dmesg | tail -n 60 > "$ART/host-dmesg.txt" 2>/dev/null || true
  timeout 20 adb devices >> "$ART/host-memory.txt" 2>/dev/null || true
  timeout 30 adb logcat -d -t 3000 > "$ART/logcat-tail.txt" 2>/dev/null || true
}
trap cleanup EXIT

# Validate inputs
for v in FROM_APK TO_APK FROM_NAME FROM_CODE TO_NAME TO_CODE; do
  if [ -z "${!v:-}" ]; then
    log "FAIL env.$v - required environment variable is empty"
    exit 1
  fi
done
log "Published release test: $FROM_NAME ($FROM_CODE) -> $TO_NAME ($TO_CODE), display ${WM_SIZE} @ ${WM_DENSITY}"

# Host memory monitor (matches real-app-test.sh)
( while sleep 5; do
    echo "$(date +%T) $(free -m | awk 'NR==2{print "used",$3,"avail",$7}') qemu $(ps -eo rss,comm --sort=-rss | awk '/qemu/{print int($1/1024)"MB";exit}')"
  done > "$ART/host-memory.txt" ) &
HOSTMON=$!

# Prepare emulator
adb version | head -1
adb wait-for-device
BOOT_END=$((SECONDS + 300))
while [ "$SECONDS" -lt "$BOOT_END" ]; do
  if [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ]; then
    break
  fi
  sleep 2
done
if [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" != "1" ]; then
  fail "emulator.boot" "sys.boot_completed did not reach 1 within 300s"
  exit 1
fi
pass "emulator.boot" "sdk $(adb shell getprop ro.build.version.sdk | tr -d '\r'), $(adb shell getprop ro.product.model | tr -d '\r')"

# Disable all three Android animation scales before dumping UI.
adb shell settings put global window_animation_scale 0
adb shell settings put global transition_animation_scale 0
adb shell settings put global animator_duration_scale 0
adb shell input keyevent 82 >/dev/null 2>&1 || true
adb shell settings put secure immersive_mode_confirmations confirmed >/dev/null 2>&1 || true
adb shell wm size "$WM_SIZE"
adb shell wm density "$WM_DENSITY"
log "Display: $(adb shell wm size | tr '\r\n' ' ') $(adb shell wm density | tr '\r\n' ' ')"

adb logcat -G 16M >/dev/null 2>&1 || true
adb logcat -c >/dev/null 2>&1 || true
adb logcat -v threadtime > "$ART/logcat-full.txt" 2>/dev/null &
LOGCAT_PID=$!

# =====================================================================
# 1. Uninstall & install the "from" APK as Chrome would (adb install)
# =====================================================================
adb uninstall "$PKG" >/dev/null 2>&1 || true
INST_OUT="$(adb install "$FROM_APK" 2>&1)"
INST_RC=$?
if [ "$INST_RC" -eq 0 ] && grep -q "Success" <<< "$INST_OUT"; then
  pass "install.from" "$FROM_NAME ($FROM_CODE)"
else
  fail "install.from" "$(tr '\r\n' ' ' <<< "$INST_OUT")"
  exit 1
fi
adb shell appops set "$PKG" REQUEST_INSTALL_PACKAGES allow || true

read -r GOT_NAME GOT_CODE <<< "$(installed_version)"
if [ "$GOT_NAME" = "$FROM_NAME" ] && [ "$GOT_CODE" = "$FROM_CODE" ]; then
  pass "version.from" "versionName=$GOT_NAME versionCode=$GOT_CODE"
else
  fail "version.from" "got versionName=$GOT_NAME versionCode=$GOT_CODE, expected $FROM_NAME $FROM_CODE"
  exit 1
fi

# =====================================================================
# 2. Start app, welcome screen ("Ik ben Mila!"), tap it, wait for map
# =====================================================================
START_OUT="$(adb shell am start -W -n "$PKG/.MainActivity" 2>&1)"
log "am start: $(grep -E 'Status:|TotalTime:|WaitTime:|Error' <<< "$START_OUT" | tr '\r\n' ' ' || true)"
sleep 2

WELCOME_FALLBACK=0
wait_for_text "Ik ben Mila!" 60 2
W_RC=$?
if [ "$W_RC" -eq 0 ]; then
  pass "welcome.shown" "found 'Ik ben Mila!' in ui dump"
  cp "$TMP_XML" "$DUMPS/01-welcome.xml" 2>/dev/null || true
  shot "01-welcome"
  FOUND="$(python3 "$UI" find --xml "$TMP_XML" --text "Ik ben Mila!" 2>/dev/null || true)"
  if [ -n "$FOUND" ]; then
    read -r WX WY _ <<< "$FOUND"
    log "tapping 'Ik ben Mila!' at $WX,$WY"
    tap "$WX" "$WY"
  else
    read -r WX WY <<< "$(fallback_xy welcome)"
    log "WARNING: text found but bounds missing; tapping welcome fallback at $WX,$WY"
    tap "$WX" "$WY"
  fi
elif [ "$W_RC" -eq 2 ]; then
  WELCOME_FALLBACK=1
  shot "01-welcome-dump-failed"
  read -r WX WY <<< "$(fallback_xy welcome)"
  log "WARNING: uiautomator dump kept failing on welcome screen (likely Sparky CSS animation); using fallback position $WX,$WY"
  tap "$WX" "$WY"
else
  fail "welcome.shown" "timeout waiting for 'Ik ben Mila!'; ui=$(ui_text)"
  exit 1
fi

# WelcomeScreen plays short voice clips before navigating to the map; wait generously.
MAP_FALLBACK=0
wait_for_text "Letterbos" 60 2
M_RC=$?
if [ "$M_RC" -eq 0 ]; then
  pass "map.shown" "found 'Letterbos' in ui dump"
  cp "$TMP_XML" "$DUMPS/02-map.xml" 2>/dev/null || true
  shot "02-map"
elif [ "$M_RC" -eq 2 ]; then
  MAP_FALLBACK=1
  shot "02-map-dump-failed"
  log "WARNING: uiautomator dump kept failing on map screen (likely continuous CSS animations); will confirm map by opening parent gate"
  # Give welcome audio + transition time to finish before tapping gear fallback.
  sleep 10
else
  fail "map.shown" "timeout waiting for 'Letterbos'; ui=$(ui_text)"
  exit 1
fi

# Helper: open parent gate (handles both ui dump and animated-map fallback)
open_parent_gate() { # [force_fallback]
  local force_fallback="${1:-$MAP_FALLBACK}"
  local try
  for try in 1 2 3; do
    local gx gy
    if [ "$force_fallback" -eq 0 ] && dump_ui 2 >/dev/null 2>&1; then
      local gfound
      if gfound="$(python3 "$UI" find --xml "$TMP_XML" --text "Ouders" --exact 2>/dev/null)"; then
        read -r gx gy _ <<< "$gfound"
        log "tapping gear ('Ouders') at $gx,$gy (try $try)"
      else
        read -r gx gy <<< "$(fallback_xy gear)"
        log "WARNING: 'Ouders' not found in dump; tapping gear fallback $gx,$gy (try $try)"
      fi
    else
      read -r gx gy <<< "$(fallback_xy gear)"
      log "WARNING: using gear fallback position $gx,$gy (try $try)"
    fi
    tap "$gx" "$gy"
    if wait_for_text "Houd de knop" 15 3; then
      return 0
    fi
    log "parent gate did not appear yet after try $try; waiting and retrying"
    sleep 4
  done
  return 1
}

# If dump kept failing on welcome/map and we are NOT upgrading, confirm we really landed on the map.
if [ "$TO_CODE" -le "$FROM_CODE" ] && [ "$MAP_FALLBACK" -eq 1 ]; then
  if open_parent_gate; then
    if [ "$WELCOME_FALLBACK" -eq 1 ]; then
      pass "welcome.shown" "verified indirectly (welcome tap led to map -> parent gate)"
    fi
    pass "map.shown" "verified indirectly (gear fallback opened parent gate)"
    cp "$TMP_XML" "$DUMPS/02b-gate-proof.xml" 2>/dev/null || true
    shot "02b-gate-proof"
    adb shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
    sleep 1
  else
    fail "map.shown" "dump kept failing AND gear fallback did not open parent gate; ui=$(ui_text)"
  fi
fi

# =====================================================================
# 3. In-app update flow (only when TO_CODE > FROM_CODE)
# =====================================================================
run_update_flow() {
  log "Starting in-app update flow: $FROM_NAME ($FROM_CODE) -> $TO_NAME ($TO_CODE)"

  if ! open_parent_gate; then
    fail "parent.gate.open" "parent gate did not open after tapping gear; ui=$(ui_text)"
    return 1
  fi
  if [ "$WELCOME_FALLBACK" -eq 1 ]; then
    pass "welcome.shown" "verified indirectly (welcome tap led to map -> parent gate)"
  fi
  if [ "$MAP_FALLBACK" -eq 1 ]; then
    pass "map.shown" "verified indirectly (gear fallback opened parent gate)"
  fi
  pass "parent.gate.open" "gate hold screen visible"
  cp "$TMP_XML" "$DUMPS/03-gate-hold.xml" 2>/dev/null || true
  shot "03-gate-hold"

  # Hold the button 3.6 s (Gate.tsx HOLD_MS = 3000).
  local hfound hx hy sum=""
  local hold_try
  for hold_try in 1 2; do
    hfound="$(python3 "$UI" find --xml "$TMP_XML" --text "Ingedrukt houden" 2>/dev/null || true)"
    if [ -z "$hfound" ]; then
      hfound="$(python3 "$UI" find --xml "$TMP_XML" --text "Ouders" --exact 2>/dev/null || true)"
    fi
    if [ -n "$hfound" ]; then
      read -r hx hy _ <<< "$hfound"
    else
      read -r hx hy <<< "$(fallback_xy hold)"
      log "WARNING: hold button bounds missing; using fallback $hx,$hy"
    fi
    log "holding parent gate button at $hx,$hy for 3600 ms (try $hold_try)"
    adb shell input swipe "$hx" "$hy" "$hx" "$hy" 3600 >/dev/null
    local sum_end=$((SECONDS + 12))
    while [ "$SECONDS" -lt "$sum_end" ]; do
      if dump_ui 2 >/dev/null 2>&1; then
        sum="$(python3 "$UI" sum --xml "$TMP_XML" 2>/dev/null || true)"
        if [ -n "$sum" ]; then
          break 2
        fi
      fi
      sleep 1
    done
    log "gate sum did not appear after hold try $hold_try; retrying"
  done
  if [ -z "$sum" ]; then
    fail "parent.gate.sum" "sum prompt did not appear after holding; ui=$(ui_text)"
    return 1
  fi
  pass "parent.gate.sum" "read sum answer = $sum"
  cp "$TMP_XML" "$DUMPS/04-gate-sum.xml" 2>/dev/null || true
  shot "04-gate-sum"

  # Type each digit on the on-screen keypad.
  local i ch dfound dx dy
  for ((i = 0; i < ${#sum}; i++)); do
    ch="${sum:i:1}"
    dfound="$(python3 "$UI" find --xml "$TMP_XML" --text "$ch" --exact 2>/dev/null || true)"
    if [ -z "$dfound" ]; then
      fail "parent.gate.keypad" "keypad digit '$ch' not found; ui=$(ui_text)"
      return 1
    fi
    read -r dx dy _ <<< "$dfound"
    log "tapping keypad digit '$ch' at $dx,$dy"
    tap "$dx" "$dy"
    sleep 0.3
  done

  if ! wait_for_text "Ouderhoek" 20 3; then
    fail "parent.open" "parent screen ('Ouderhoek') did not open after entering sum; ui=$(ui_text)"
    return 1
  fi
  pass "parent.open" "Ouderhoek visible"
  cp "$TMP_XML" "$DUMPS/05-parent.xml" 2>/dev/null || true
  shot "05-parent"

  # Open the "Update" tab.
  if ! wait_for_exact_and_tap "Update" 20 0; then
    fail "update.tab" "could not find 'Update' tab; ui=$(ui_text)"
    return 1
  fi
  if ! wait_for_text "App-versie" 20 3; then
    fail "update.tab" "'App-versie' heading did not appear; ui=$(ui_text)"
    return 1
  fi
  pass "update.tab" "Update tab visible"
  cp "$TMP_XML" "$DUMPS/06-update-tab.xml" 2>/dev/null || true
  shot "06-update-tab"

  # Tap "Nu controleren".
  if ! wait_for_exact_and_tap "Nu controleren" 20 8; then
    fail "update.check" "could not tap 'Nu controleren'; ui=$(ui_text)"
    return 1
  fi
  sleep 2

  # Wait for the available version (or already-cached ready state).
  local state="" check_end=$((SECONDS + 60))
  while [ "$SECONDS" -lt "$check_end" ]; do
    if dump_ui 2 >/dev/null 2>&1; then
      if python3 "$UI" contains --xml "$TMP_XML" --text "Meldingscode:" >/dev/null 2>&1; then
        fail "update.available" "updater reported error: $(ui_text)"
        return 1
      fi
      if python3 "$UI" contains --xml "$TMP_XML" --text "Er is een nieuwe versie" >/dev/null 2>&1 \
        && python3 "$UI" contains --xml "$TMP_XML" --text "$TO_NAME" >/dev/null 2>&1; then
        state="available"
        break
      fi
      if python3 "$UI" contains --xml "$TMP_XML" --text "is klaar" >/dev/null 2>&1 \
        && python3 "$UI" contains --xml "$TMP_XML" --text "$TO_NAME" >/dev/null 2>&1; then
        state="ready"
        break
      fi
    fi
    sleep 2
  done
  if [ -z "$state" ]; then
    fail "update.available" "timeout waiting for version $TO_NAME; ui=$(ui_text)"
    return 1
  fi
  pass "update.available" "state=$state version=$TO_NAME"
  cp "$TMP_XML" "$DUMPS/07-update-available.xml" 2>/dev/null || true
  shot "07-update-available"

  # Download if not already ready.
  if [ "$state" = "available" ]; then
    if ! wait_for_exact_and_tap "Downloaden" 20 6; then
      fail "update.download" "could not find 'Downloaden' button; ui=$(ui_text)"
      return 1
    fi
    pass "update.download.start" "tapped 'Downloaden'"
    local dl_end=$((SECONDS + 300))
    local ready=0
    while [ "$SECONDS" -lt "$dl_end" ]; do
      if dump_ui 2 >/dev/null 2>&1; then
        if python3 "$UI" contains --xml "$TMP_XML" --text "Meldingscode:" >/dev/null 2>&1; then
          fail "update.ready" "download/verify error: $(ui_text)"
          return 1
        fi
        if python3 "$UI" contains --xml "$TMP_XML" --text "is klaar" >/dev/null 2>&1; then
          ready=1
          break
        fi
      fi
      sleep 3
    done
    if [ "$ready" -ne 1 ]; then
      fail "update.ready" "timeout (300s) waiting for download to finish; ui=$(ui_text)"
      return 1
    fi
  fi
  pass "update.ready" "update $TO_NAME downloaded and verified"
  cp "$TMP_XML" "$DUMPS/08-update-ready.xml" 2>/dev/null || true
  shot "08-update-ready"

  # Ensure "install unknown apps" is allowed, then tap "Installeren".
  adb shell appops set "$PKG" REQUEST_INSTALL_PACKAGES allow || true
  if ! wait_for_exact_and_tap "Installeren" 20 6; then
    fail "update.install.tap" "could not find 'Installeren' button; ui=$(ui_text)"
    return 1
  fi
  log "tapped 'Installeren'; watching Android install dialogs and versionCode"

  local inst_end=$((SECONDS + 240))
  local taps=0
  local installed=0
  while [ "$SECONDS" -lt "$inst_end" ]; do
    read -r cur_name cur_code <<< "$(installed_version)"
    if [ "$cur_code" = "$TO_CODE" ]; then
      installed=1
      break
    fi
    if dump_ui 2 >/dev/null 2>&1; then
      local btn
      if btn="$(python3 "$UI" dialog-button --xml "$TMP_XML" 2>/dev/null)"; then
        local bx by blabel
        read -r bx by blabel <<< "$btn"
        shot "install-dialog-${taps}"
        cp "$TMP_XML" "$DUMPS/install-dialog-${taps}.xml" 2>/dev/null || true
        log "tapping system dialog button '$blabel' at $bx,$by"
        tap "$bx" "$by"
        taps=$((taps + 1))
        sleep 4
        continue
      fi
      if python3 "$UI" contains --xml "$TMP_XML" --text "Meldingscode:" >/dev/null 2>&1; then
        fail "update.install" "installer error reported by app: $(ui_text)"
        return 1
      fi
    fi
    sleep 2
  done
  if [ "$installed" -ne 1 ]; then
    read -r cur_name cur_code <<< "$(installed_version)"
    fail "update.install" "timeout (240s); installed versionName=$cur_name versionCode=$cur_code, wanted $TO_NAME $TO_CODE"
    return 1
  fi
  sleep 3
  read -r cur_name cur_code <<< "$(installed_version)"
  if [ "$cur_name" = "$TO_NAME" ] && [ "$cur_code" = "$TO_CODE" ]; then
    pass "version.to" "versionName=$cur_name versionCode=$cur_code"
  else
    fail "version.to" "got versionName=$cur_name versionCode=$cur_code, expected $TO_NAME $TO_CODE"
    return 1
  fi
  shot "09-after-install"

  # Start the updated app; map must show directly (progress kept: no welcome screen).
  START2_OUT="$(adb shell am start -W -n "$PKG/.MainActivity" 2>&1)"
  log "am start (updated): $(grep -E 'Status:|TotalTime:|WaitTime:|Error' <<< "$START2_OUT" | tr '\r\n' ' ' || true)"
  sleep 2

  local post_end=$((SECONDS + 60))
  local saw_post_dump=0
  local post_ok=0
  while [ "$SECONDS" -lt "$post_end" ]; do
    if dump_ui 2 >/dev/null 2>&1; then
      saw_post_dump=1
      if python3 "$UI" contains --xml "$TMP_XML" --text "Ik ben Mila!" >/dev/null 2>&1 \
        || python3 "$UI" contains --xml "$TMP_XML" --text "Welkom in Regenboogland" >/dev/null 2>&1; then
        fail "update.progress-kept" "welcome screen appeared after update (progress lost); ui=$(ui_text)"
        return 1
      fi
      if python3 "$UI" contains --xml "$TMP_XML" --text "Letterbos" >/dev/null 2>&1; then
        post_ok=1
        break
      fi
    fi
    sleep 2
  done
  if [ "$post_ok" -eq 1 ]; then
    pass "update.progress-kept" "map ('Letterbos') shown directly after update, no welcome screen"
    cp "$TMP_XML" "$DUMPS/10-updated-map.xml" 2>/dev/null || true
    shot "10-updated-map"
  elif [ "$saw_post_dump" -eq 0 ]; then
    log "WARNING: uiautomator dump kept failing on updated map screen; verifying via gear fallback -> parent gate"
    shot "10-updated-map-dump-failed"
    if open_parent_gate 1; then
      if python3 "$UI" contains --xml "$TMP_XML" --text "Ik ben Mila!" >/dev/null 2>&1; then
        fail "update.progress-kept" "welcome screen shown after update"
        return 1
      fi
      pass "update.progress-kept" "verified indirectly (gear fallback opened parent gate directly, no welcome screen)"
      cp "$TMP_XML" "$DUMPS/10-updated-gate-proof.xml" 2>/dev/null || true
      shot "10-updated-gate-proof"
    else
      fail "update.progress-kept" "dump kept failing AND gear fallback did not open parent gate; ui=$(ui_text)"
      return 1
    fi
  else
    fail "update.progress-kept" "timeout waiting for 'Letterbos' after update; ui=$(ui_text)"
    return 1
  fi
  return 0
}

if [ "$TO_CODE" -gt "$FROM_CODE" ]; then
  run_update_flow || true
else
  log "Skipping update step: target ($TO_NAME / $TO_CODE) is not newer than installed ($FROM_NAME / $FROM_CODE)."
fi

# =====================================================================
# 4. Logcat check: FATAL EXCEPTION / ANR of the package
# =====================================================================
if [ -n "$LOGCAT_PID" ]; then
  kill "$LOGCAT_PID" 2>/dev/null || true
  wait "$LOGCAT_PID" 2>/dev/null || true
  LOGCAT_PID=""
fi
sleep 0.5
if [ -s "$ART/logcat-full.txt" ]; then
  LC_OUT="$(python3 "$UI" logcat-check --file "$ART/logcat-full.txt" --package "$PKG" 2>&1)"
  LC_RC=$?
  log "logcat: $LC_OUT"
  if [ "$LC_RC" -eq 0 ]; then
    pass "logcat.clean" "$LC_OUT"
  else
    fail "logcat.clean" "$LC_OUT"
  fi
else
  fail "logcat.clean" "logcat-full.txt is missing or empty"
fi

if [ "$FAILS" -eq 0 ]; then
  log "PUBLISHED RELEASE TEST PASSED"
  exit 0
fi
log "PUBLISHED RELEASE TEST FAILED ($FAILS failure(s))"
exit 1
