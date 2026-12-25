#!/usr/bin/env bash
# Local sanity check without an Android SDK: compiles the Java sources against the Robolectric
# android-all framework jar (Apache-2.0, from Maven Central) and the androidx jars, then runs the
# JVM unit tests. CI does the real build; this catches compile and logic errors early.
# Needs: JDK 17+, curl, python3. Downloads go to tools/.cache/jvm (git-ignored).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
command -v cygpath >/dev/null 2>&1 && ROOT="$(cygpath -m "$ROOT")"
CACHE="$ROOT/tools/.cache/jvm"
OUT="$ROOT/tools/.cache/jvm/out"
APP="$ROOT/android/app"
mkdir -p "$CACHE" "$OUT"

fetch() { # url file
  [ -f "$CACHE/$2" ] || curl -sSfL -o "$CACHE/$2" "$1"
}
aar_classes() { # name url
  if [ ! -f "$CACHE/$1.jar" ]; then
    curl -sSfL -o "$CACHE/$1.aar" "$2"
    python3 -I - "$CACHE/$1.aar" "$CACHE/$1.jar" <<'PY'
import sys, zipfile
z = zipfile.ZipFile(sys.argv[1])
open(sys.argv[2], 'wb').write(z.read('classes.jar'))
PY
  fi
}
G=https://dl.google.com/dl/android/maven2
M=https://repo1.maven.org/maven2
fetch $M/org/robolectric/android-all/16-robolectric-13921718/android-all-16-robolectric-13921718.jar android-all.jar
fetch $M/junit/junit/4.13.2/junit-4.13.2.jar junit.jar
fetch $M/org/hamcrest/hamcrest-core/1.3/hamcrest-core-1.3.jar hamcrest.jar
fetch $M/org/json/json/20250517/json-20250517.jar json.jar
fetch $G/androidx/annotation/annotation-jvm/1.9.1/annotation-jvm-1.9.1.jar annotation.jar 2>/dev/null || fetch $M/androidx/annotation/annotation-jvm/1.9.1/annotation-jvm-1.9.1.jar annotation.jar
aar_classes core $G/androidx/core/core/1.18.0/core-1.18.0.aar
aar_classes webkit $G/androidx/webkit/webkit/1.18.0/webkit-1.18.0.aar
aar_classes testcore $G/androidx/test/core/1.7.0/core-1.7.0.aar
aar_classes testjunit $G/androidx/test/ext/junit/1.3.0/junit-1.3.0.aar
aar_classes testrunner $G/androidx/test/runner/1.7.0/runner-1.7.0.aar
aar_classes testmonitor $G/androidx/test/monitor/1.8.0/monitor-1.8.0.aar

SEP=":"; case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) SEP=";";; esac
cp_of() { local r=""; for j in "$@"; do r="$r${r:+$SEP}$CACHE/$j.jar"; done; echo "$r"; }

# BuildConfig stand-in (AGP generates the real one)
mkdir -p "$OUT/gen/io/github/ccaannozturk/regenboogland"
cat > "$OUT/gen/io/github/ccaannozturk/regenboogland/BuildConfig.java" <<'JAVA'
package io.github.ccaannozturk.regenboogland;
public final class BuildConfig {
  public static final boolean DEBUG = true;
  public static final String APPLICATION_ID = "io.github.ccaannozturk.regenboogland";
  public static final int VERSION_CODE = 1;
  public static final String VERSION_NAME = "0.0.0";
  public static final String UPDATE_URL = "https://github.com/ccaannozturk/regenboogland/releases/latest/download/version.json";
  public static final boolean ALLOW_OVERRIDES = true;
}
JAVA

rm -rf "$OUT/main" "$OUT/test" "$OUT/android"; mkdir -p "$OUT/main" "$OUT/test" "$OUT/android"
echo "== compile main"
find "$APP/src/main/java" "$OUT/gen" -name '*.java' > "$OUT/main.txt"
javac -Xlint:all,-deprecation,-processing,-options,-classfile -Xmaxwarns 0 --release 17 -d "$OUT/main" \
  -cp "$(cp_of android-all core webkit annotation)" @"$OUT/main.txt" 2>&1 | grep -E "src.(main|test|androidTest).*(error|warning)|error:" || true
test -f "$OUT/main/io/github/ccaannozturk/regenboogland/MainActivity.class" || { echo "main compile FAILED"; exit 1; }
if grep -rl "com\.sun\." app/src/test app/src/androidTest; then echo "com.sun.* is not on the Android unit-test classpath"; exit 1; fi
echo "== compile unit tests"
find "$APP/src/test/java" -name '*.java' > "$OUT/test.txt"
javac -Xlint:all,-processing,-options --release 17 -d "$OUT/test" \
  -cp "$OUT/main$SEP$(cp_of junit hamcrest json android-all core webkit annotation)" @"$OUT/test.txt" 2>&1 | grep -E "src.(main|test|androidTest).*(error|warning)|error:" || true
test -f "$OUT/test/io/github/ccaannozturk/regenboogland/MiscTest.class" || { echo "test compile FAILED"; exit 1; }
echo "== compile instrumented tests (compile only)"
find "$APP/src/androidTest/java" -name '*.java' > "$OUT/android.txt"
javac -Xlint:all,-deprecation,-processing,-options --release 17 -d "$OUT/android" \
  -cp "$OUT/main$SEP$(cp_of junit hamcrest json android-all core webkit annotation testcore testjunit testrunner testmonitor)" @"$OUT/android.txt" 2>&1 | grep -E "src.(main|test|androidTest).*(error|warning)|error:" || true
test -f "$OUT/android/io/github/ccaannozturk/regenboogland/ShellTest.class" || { echo "androidTest compile FAILED"; exit 1; }
echo "== run unit tests"
CLASSES=$(cd "$OUT/test" && find . -name '*Test.class' | sed 's#^\./##;s#\.class$##;s#/#.#g')
# android-all is NOT on the run classpath: the tested classes must not need Android.
java -cp "$OUT/test$SEP$OUT/main$SEP$(cp_of junit hamcrest json)" org.junit.runner.JUnitCore ${CLASSES}  # word splitting intended
