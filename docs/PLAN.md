# Regenboogland: plan V1

A Dutch learning game for a child of about 5 to 7 (groep 2 to 4), made for one Android tablet.
It is installed as an APK, works offline, and updates itself from this repository's releases.

**This repository is public.** Never commit personal data (surname, school, photos, voice recordings, home paths),
keys, keystores or tokens. The child's first name is a setting (default "Mila").

## 1. What changed from the first plan

| First plan | V1 | Why |
|---|---|---|
| Web app on Firebase, APK "later" | APK first, all assets inside, no server | That is what the tablet needs; works in the car |
| Sounds recorded by a parent before the app is useful | A complete generated Dutch voice ships in the APK, every clip checked by speech recognition; parent recordings can replace any clip | Useful from the first minute |
| 42 words, emoji pictures | 600+ words with one consistent picture set | Emoji differ per Android version, some do not exist on old tablets |
| Islands ported one by one over 15 weeks | Six islands on one shared engine | Same rules, look and progress everywhere |
| Letter order assumed | Classroom order in groups ("kernen"), selectable | Mila only gets words made from sounds she has met |
| Speech recognition, cloud sync, accounts | Not in V1 | Privacy, and neither is needed to learn |

## 2. Target device

Mila's Samsung tablet runs **Android 16 with One UI 8**. The exact model is not known, so the design covers 8.7 inch
(about 1006x601 CSS px) and 10 to 11 inch (about 1280x800) screens.
- targetSdk 35 on purpose (with 36, Android 16 ignores the landscape lock on large screens). minSdk 24.
- Samsung's Auto Blocker stops installs from outside the store: the update screen must explain this.
- WebView is current, but the baseline stays **Chrome 80**, so the game also runs on older family tablets.
- CSS that must NOT be used: `:has`, container queries, `inset`, `aspect-ratio`, `dvh`, nesting, `color-mix`, `gap` in
  flexbox (use margins or grid). JS: Vite target `chrome80`; no `structuredClone`, `Array.at`, `replaceAll`.
- Landscape. CSS viewport is about 960x600 to 1280x800; design for 960x600 upwards. No scrolling inside exercises.
- Keep DOM small, animate only `transform` and `opacity`, no `backdrop-filter`, no large blurs.

## 3. Learning rules (apply to every game)

1. **Ear first.** Every instruction is spoken by itself. A replay button is always in the same place.
2. **Only known sounds.** Reading and spelling use only words whose graphemes are unlocked.
3. **Mistakes help.** First miss: gentle nudge and the sound again. Second miss: the right answer glows and she taps it.
   Every item ends in success. No lives, no countdowns, no lost stars.
4. **Variety.** A question is built from: item x exercise form x distractor strategy x scene. The same word must not
   come back in the same form within a session; distractors are chosen from sound-alikes, look-alikes, same theme, or
   random depending on level. Every grapheme has at least 12 pictured words where Dutch allows it.
5. **Short rounds.** 5 to 8 items, about 2 minutes, then a small celebration.
6. **Spaced repetition.** Leitner boxes 0 to 5, due again after: same session, same session, 1, 3, 7, 21 days.
   Right without hint: +1. Right with hint: stays. Wrong: down 2, not below 1. "Known" = box 4 and right on two days.
7. **Letter sounds, not names** ("mmm", not "em"). Lowercase before uppercase.

### Letter groups (default order)
- Start: i k m s
- 1: p aa r e v
- 2: n t ee b oo
- 3: d oe z ij h
- 4: w o a u j
- 5: eu ie l ou uu
- 6: g au ui f ei
- 7: ch ng nk sch
- 8: c q x y, and long words

Group Start is open at the beginning. The next group opens when 75% of the current graphemes reach box 2 (twice right
without help), or when a parent opens it. A parent can also open everything.

## 4. The six islands

**Letterbos (letters)**: letter introduction with ten or more example words; sound hunt; balloon pop; letter memory;
sort pictures by first sound into baskets; find the letter inside a word; big and small letter pairs.

**Schrijfstrand (writing)**: magic paths (lines, waves, loops, zigzags); letter tracing with start dot, stroke order and
direction, on four support levels (thick guide, thin guide, dots only, empty line); uppercase; digits; her name and family
words; "write the sound you hear"; word building with letter tiles; gallery of her best letters.

**Leesberg (reading)**: rhyme pairs; clap the syllables; first / last sound; slide-to-blend; read and pick the picture;
hear and pick the word; missing letter; sentence builder; 40+ little books with word-by-word read-along, tap any word,
and picture questions.

**Muziekmeer (music)**: high/low and loud/soft; note catcher on the staff (five levels, treble, bass, sharps and flats);
listen and echo; rhythm tapping; songbook of 20 or more public-domain songs with "listen", "wait for me" and "play along";
free play with recording; optional real piano through the microphone or USB MIDI.

**Telkasteel (numbers)**: count things; flash dots; number and quantity; number line; more / fewer; split numbers;
plus and minus with things to 10, then 20; clock (whole and half hours); euro coins.

**Woordentuin (words)**: themes (animals, food, body, clothes, home, nature, vehicles, play, feelings and more): explore
and hear; listen and pick from 2 to 6 pictures; memory; odd one out; opposites; de or het; "I spy" by first sound.

## 5. The world around it

- **Map** of Regenboogland as home screen, with six islands and Sparky the unicorn.
- **Dagreis (daily trip)**: 5 to 7 stops picked by the engine: easy start, something new, reviews, writing, reading,
  music or numbers, reward. Ends when the time set by the parent is over, never in the middle of an item.
- **Rainbow**: seven colours, each restored by progress (not by playing time alone).
- **Rewards**: stars (to spend), gems (milestones). 40+ outfits and accessories for Sparky, 24 collectable unicorns to
  name, a garden to decorate, a sticker album with letter friends. Nothing earned is ever taken away. No loot boxes, no
  streak pressure.
- **Seasons**: small decorations around Sinterklaas, Christmas, King's Day, and her birthday if a parent enters it.

## 6. Parent corner (hold 3 seconds, then a sum)

Progress per island and per letter with trouble items; time played; settings (name, session length, letter order and
opening groups, note names, music and voice volume, reduced motion, left-handed); record your own voice for any sound,
word or cheer; backup to and restore from a file; **app update**; credits.

## 7. App shell and updates

- Small native Android app (Java, no framework) with a full-screen WebView that serves the bundled files through
  `WebViewAssetLoader` (`https://appassets.androidplatform.net`). No other origin is ever loaded.
- Internet is used only for the update check, by native code, and only to this repository's releases.
- Update flow: once a day and on request, read `version.json` from the latest release; if its `versionCode` is higher, show
  a dot on the parent gear. In the parent corner: download with progress, check SHA-256, open the Android installer.
  Progress stays, because the package name and signing key are the same.
- Microphone permission is asked only when a parent turns on recording or real-piano mode.
- Releases are built and signed by GitHub Actions on a `v*` tag. The keystore lives in repository secrets with a copy
  kept by the owner outside the repository.

## 8. Sources and licences

| What | Source | Licence |
|---|---|---|
| Pictures | Microsoft Fluent Emoji (3D) | MIT |
| Voice | Piper `nl_NL-pim-medium` (OHF voice datasets) | CC0 dataset; clips generated offline |
| Piano | Salamander Grand Piano (Alexander Holm) | CC BY 3.0 |
| Fonts | Andika, Fredoka, Nunito | OFL |
| Sound effects | synthesised in the app or Kenney | own / CC0 |
| Songs | traditional and classical, public domain | public domain |

GCompris and similar projects were used as inspiration for activity types only: their code is (A)GPL, so none is copied.
`docs/CREDITS.md` is generated with the full list and shown in the app.

## 9. Done means

- Every game can be opened, played to the end by an automated player, and records progress.
- Every audio id used anywhere exists; every picture id exists; every reading item is decodable at its level.
- No console errors, no requests to other origins, no elements outside the screen at 960x600 and 1280x800.
- The signed APK installs and starts on an Android 16 tablet emulator (and on Android 11); an older version updates to a newer one with
  progress intact.

## 10. After V1

More books and songs every month through updates; printable worksheets; joined-up writing; a second profile; groep 4 maths;
optional sync between devices.
