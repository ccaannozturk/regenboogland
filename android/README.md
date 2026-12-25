# Android shell

Java, no framework: one full-screen WebView that serves `web/dist` from the APK assets
(`https://appassets.androidplatform.net/`), plus a native bridge and a self-updater. Read `docs/ARCHITECTURE.md`
(native bridge) and `docs/RELEASE.md` (releases, key, installing).

## Build

CI builds everything (`.github/workflows/ci.yml`). Locally you need an Android SDK:

```
cd android
./gradlew assembleDebug -PversionName=1.0.0 -PversionCode=10000      # debug APK
./gradlew testDebugUnitTest lintDebug
```

- `-PwebPlaceholder=true` bundles `app/placeholder-web/` instead of `web/dist` (used by the emulator tests; the
  placeholder is plain ES5 so it also runs in an old WebView).
- `-PrequireWeb=true` fails the build when `web/dist/index.html` is missing (release does this).
- Signing comes from the environment only: `RELEASE_KEYSTORE_FILE`, `RELEASE_KEYSTORE_PASSWORD`, `RELEASE_KEY_ALIAS`,
  `RELEASE_KEY_PASSWORD`. Without them the release APK is unsigned. `ci/make-ci-key.sh` makes a throwaway key.
- Build types: `debug`, `release`, and `qa` (release plus the test hooks; CI uses it for the update test; never published).
- `ci/local-check.sh` compiles all Java (main, unit tests, instrumented tests) against the Robolectric `android-all` jar
  and runs the JVM unit tests, without an SDK.
- `icon/make_icon.py` regenerates the launcher icon vectors (original artwork).

## Bridge (`window.RegenboogNative`)

Every method returns a JSON string. Slow results arrive as `window` event `native` (`event.detail.type`):

| Method | Result / events |
|---|---|
| `appInfo()` | `{native, packageName, versionName, versionCode, sdk, model, webview, ttsReady, ttsAvailable, ttsOffline, micGranted, canInstall, debug}` |
| `speak(text)` | `{ok, id, available, reason?}`; events `{type:'speak', state:'start'\|'done'\|'error', id}`. Offline Dutch voice only; `ok:false` when there is none (use bundled clips) |
| `stopSpeak()`, `keepAwake(bool)`, `haptic(ms)`, `requestMic()` | `{ok}`; `requestMic` later sends `{type:'mic', granted}` |
| `checkUpdate()`, `downloadUpdate()`, `installUpdate()` | current state; events `{type:'update', state:'none'\|'available'\|'downloading'\|'ready'\|'error', progress, versionName, versionCode, notes, size, currentVersionName, currentVersionCode, canInstall, message?, code?, needsPermission?}`. `message` is a Dutch sentence for the parent; `code` is machine readable (`network`, `hash`, `signature`, `install_blocked`, `install_aborted`, `install_permission`, ...) |
| `saveFile(name, base64)` | `{ok}`; event `{type:'saved', ok, name, where?, error?}` |
| `openFile()` | `{ok}`; event `{type:'file', ok, name?, data?(base64), error?}` (max 48 MB) |

Also `{type:'back'}`, `{type:'pause'}`, `{type:'resume'}`. A `<input type=file>` in the page opens the system file picker too.

Debug/QA builds only (`BuildConfig.ALLOW_OVERRIDES`): `adb shell am start -n io.github.ccaannozturk.regenboogland/.MainActivity
--es update_url http://10.0.2.2:8123/version.json --ez auto_update true`, and page console output goes to logcat tag `RegenboogWeb`.
