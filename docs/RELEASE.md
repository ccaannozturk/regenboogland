# Releasing and installing Regenboogland

## 1. How to release (English)

1. Add a section for the new version to `docs/CHANGELOG.md`. The heading must be `## 1.2.3` (or `## [1.2.3]`, optionally
   with a date). Its text becomes the GitHub release notes and the "what is new" text in the app. A release without notes fails.
2. Make sure CI is green on `main` (web tests, e2e, Android build and lint, emulator tests including the update test).
3. Tag the commit on `main` and push the tag:
   ```
   git tag v1.2.3
   git push origin v1.2.3
   ```
4. The workflow `Release` (`.github/workflows/release.yml`) then:
   - takes `versionName` from the tag and derives `versionCode = major*10000 + minor*100 + patch` (1.2.3 gives 10203;
     minor and patch must stay below 100). The code always goes up when the version goes up, which Android requires;
   - runs the web and Android unit tests and lint, builds `web/dist`, builds the release APK;
   - signs it with the release key (schemes v1, v2 and v3), verifies the signature with `apksigner`, and checks package
     name, version and `minSdk 24` with `aapt2`;
   - creates the GitHub release with `Regenboogland-1.2.3.apk` and `version.json`
     (`{versionCode, versionName, sha256, size, apk, notes}`), then checks that
     `https://github.com/ccaannozturk/regenboogland/releases/latest/download/version.json` serves it.
5. The tablet finds the update by itself (parent corner, "App-update"), see section 3.

A tag that is not `vMAJOR.MINOR.PATCH`, a tag that is not on `main`, missing secrets or missing notes stop the release
before anything is published. Tags pushed to forks never run it (the job only runs in `ccaannozturk/regenboogland`).

## 2. The signing key

Android only installs an update when it is signed with the same key as the installed app. **If the key is lost, the
tablet cannot be updated any more: the app must be uninstalled first, which deletes the progress.** So keep a copy.

- One-time creation (on any PC with a JDK; never inside the repository):
  ```
  keytool -genkeypair -v -keystore regenboogland-release.jks -storetype PKCS12 -alias regenboogland \
          -keyalg RSA -keysize 4096 -validity 10000
  ```
  Write down the store password, key alias and key password.
- Keep `regenboogland-release.jks` and the passwords in at least two places outside the repository (password manager plus
  an offline copy). The repository is public: never commit the file, the passwords or the base64 text.
- GitHub repository secrets (Settings, Secrets and variables, Actions):
  | Secret | Content |
  |---|---|
  | `ANDROID_KEYSTORE_BASE64` | the `.jks` file as one base64 line (`base64 -w0 regenboogland-release.jks`) |
  | `ANDROID_KEYSTORE_PASSWORD` | store password |
  | `ANDROID_KEY_ALIAS` | `regenboogland` |
  | `ANDROID_KEY_PASSWORD` | key password |
- The secrets are only used in the `Release` job of release tags. CI on pull requests signs with a throwaway key made on
  the fly. Advice: protect `v*` tags in Settings, Rules, so only the owner can create them.
- The updater refuses any APK whose package name, version or signing certificate differs from the installed app, so a
  wrong key can never replace the app with something else.

## 3. Installing on the tablet (English)

First install (once):
1. On the tablet, open the browser and go to `https://github.com/ccaannozturk/regenboogland/releases/latest`. Download
   `Regenboogland-<version>.apk`.
2. Open the download. Android asks to allow installing apps from this source (the browser): switch it on, go back, tap Install.
3. **Samsung (One UI 8): Auto Blocker.** If installing is refused or the switch is greyed out: Settings, Security and
   privacy, Auto Blocker, turn it **off**, install, and turn it **on** again afterwards.
4. Open Regenboogland. If it says it needs a newer WebView, open the Play Store (or Galaxy Store), search "Android System
   WebView" and update it (Chrome 80 or newer is needed).

Updating: parent corner (hold the gear for 3 seconds, solve the sum), "App-update": check, Download, Install. Android shows
its own confirmation screen; tap Update. Progress, settings and recordings are kept (same package name and key).
- First time only: Android asks "Allow Regenboogland to install apps": switch it on and press the back arrow; the
  installation continues by itself.
- If it says the installation is blocked or stopped: turn Auto Blocker off (see above), try again, turn it back on.
- Everything is downloaded only from this repository's GitHub releases and checked (size, SHA-256, same app, same key)
  before Android is asked to install it.

## 1. Uitbrengen (Nederlands)

1. Zet een kopje voor de nieuwe versie in `docs/CHANGELOG.md`: `## 1.2.3`. De tekst eronder is de release-tekst en
   het "wat is nieuw" in de app. Zonder tekst stopt de release.
2. Controleer dat CI op `main` groen is.
3. Maak de tag en push hem: `git tag v1.2.3` en `git push origin v1.2.3`.
4. GitHub bouwt, test, ondertekent en publiceert de release met `Regenboogland-1.2.3.apk` en `version.json`.
   `versionCode` = hoofd*10000 + midden*100 + laatste (1.2.3 wordt 10203).

## 2. De sleutel (Nederlands)

Een update werkt alleen als hij met dezelfde sleutel is ondertekend als de geinstalleerde app. **Is de sleutel kwijt,
dan moet de app van de tablet af voor een nieuwe versie, en is de voortgang weg.** Bewaar de `.jks`-file en de
wachtwoorden dus op minstens twee plekken buiten de repository (die is openbaar). De vier GitHub-secrets staan in het
Engelse deel hierboven.

## 3. Installeren op de tablet (Nederlands)

Eerste keer:
1. Open op de tablet de browser, ga naar `https://github.com/ccaannozturk/regenboogland/releases/latest` en download
   `Regenboogland-<versie>.apk`.
2. Open het bestand. Android vraagt of de browser apps mag installeren: zet dat aan, ga terug en tik op Installeren.
3. **Samsung (One UI 8): Auto Blocker.** Wordt installeren geweigerd, of is de schakelaar grijs? Ga naar Instellingen,
   Beveiliging en privacy, Auto Blocker en zet hem **uit**. Installeer, en zet hem daarna weer **aan**.
4. Zegt de app dat er een nieuwere WebView nodig is? Werk "Android System WebView" bij in de Play Store of Galaxy Store.

Bijwerken: oudergedeelte (3 seconden op het tandwiel houden en de som maken), "App-update": Controleer, Download,
Installeer. Android laat zelf een bevestigingsscherm zien: tik op Bijwerken. Voortgang en instellingen blijven bewaard.
- De eerste keer vraagt Android of Regenboogland apps mag installeren: zet dat aan en tik op de terugpijl; de
  installatie gaat dan vanzelf verder.
- Staat er dat de installatie is geblokkeerd of gestopt? Zet Auto Blocker uit, probeer opnieuw, en zet hem weer aan.

## 4. If something fails in CI (for the maintainer)

- `Release` fails at "Decode the signing key": a secret is missing or empty.
- `Release` fails at "Release notes": no `## <version>` section in `docs/CHANGELOG.md`.
- Emulator job fails: open the `emulator-*` artifact: screenshots, `logcat-*.txt`, instrumented test report and
  `update-server.log`. The update test prints each phase (wrong hash refused, download verified, installed, progress kept).
- Gradle, AGP and action versions are pinned in `android/build.gradle`, `android/gradle/wrapper/gradle-wrapper.properties`
  and the workflows (actions are pinned to commit hashes with the version in a comment). Update them together and watch CI.
