# Mila's Eenhoorn Academie — Review, Improvement Plan & Roadmap

Author: Claude (review + architecture), 2 Dec 2026. Executor: AGY (via `delegate.ps1`).
Owner / final calls: Can.

This document is the single source of truth for turning the current prototype into a full
learning app that Mila uses on her Android tablet, hosted on Firebase, installed as a home-screen
app. Every phase below has goals, tasks, acceptance criteria and notes for the AGY worker.
AGY: read sections 0–4 completely before starting any phase.

---

## 0. TL;DR

The prototype is a promising start: four islands (Letters, Schrijven, Lezen, Piano), a cute unicorn
coach (Sparky), stars and a wardrobe, adaptive item picking and a real SVG staff. But it is a
**demo, not a learning tool yet**:

1. **The sounds are wrong.** Letter sounds are produced by speaking strings like `"buh"`, `"ggg"`,
   `"sggg"` through the browser's text-to-speech. A Dutch TTS voice reads these as nonsense words.
   For a phonics app this is the #1 defect: the child learns wrong sounds.
2. **It assumes a reader.** All instructions are written text in a speech bubble. A child learning
   to read cannot read them. Everything must be audio-first and icon-first.
3. **It cannot run on the tablet yet.** No PWA manifest, no service worker, no icons, external
   Google Fonts, designed for `file://`. It needs hosting (Firebase) + install-to-home-screen.
4. **There is no learning path.** Islands are free-play menus. No curriculum order, no mastery
   levels, no spaced repetition, no daily session, no notion of "what should Mila do today".
5. **Content is tiny.** 42 words, 12 one-line stories, 6 song fragments, 6 wardrobe items
   (all buyable with 60 stars, i.e. in one or two afternoons).
6. **Writing practice accepts scribbles.** Tracing is scored on proximity only — no start point,
   stroke order or direction — so it does not teach letter formation.
7. **Several bugs and content errors** (list in §2.3).

The plan: (Phase 0) ship a fixed-up version of the current app to the tablet within days, then
(Phases 1–10) rebuild it into a structured, offline-first, audio-first learning world with a real
curriculum engine, recorded sounds, stroke-order handwriting, decodable books, a real piano
companion (listens to a real piano through the microphone), a story-driven reward world, a parent
dashboard with cloud sync, and later maths and vocabulary islands.

---

## 1. Assumptions & decisions Can needs to confirm

AGY: where a decision is open, use the **default** and carry on; do not block.

| # | Question | Default used in this plan |
|---|----------|---------------------------|
| D1 | Mila's age / school group | 5–6 years, groep 2 → groep 3. Content spans groep 1 (pre-reading) to groep 4 (AVI E3/M4). |
| D2 | Reading method at her school (Veilig Leren Lezen, Lijn 3, …) | Letter order is **configurable** in `content/curriculum.json`; default order follows the common VLL-style "kern" sequence (start i, k, m, aa, r, s, v, ee, …). Can asks the teacher and the parent panel can switch the order. |
| D3 | Handwriting style at school (blokschrift / verbonden schrift; Pennenstreken, Klinkers, …) | Start with unconnected primary script ("blokschrift" with ascender/descender lines) — already implemented; add connected-script set in Phase 4 as a parent setting. |
| D4 | Tablet model + Android version | Mid-range Android 12+, Chrome current, 10–11" screen, landscape. Must run at 60 fps on a ~€200 tablet. |
| D5 | Who records the letter sounds | A parent records ~60 short clips once with the built-in Recording Studio (Phase 2). Until then, generated neural-TTS audio for words/sentences, and phoneme clips are marked "missing" and fall back to "letter + keyword" ("mmm… maan" style is NOT produced by TTS; fallback says the keyword only). |
| D6 | UI languages | Dutch for Mila. English only in the parent panel (move the NL/EN toggle out of the child header). Optional third "home language" for coach voice lines (e.g. what grandparents speak) as a Phase 10 item. |
| D7 | Firebase project | New, separate project (e.g. `mila-academy`), Spark (free) plan. Not the Elderly Support project. Can creates it and runs `firebase login` — AGY does not create accounts or deploy. |
| D8 | Cloud sync | Optional. App is fully **local-first** (IndexedDB). Sync to Firestore is added in Phase 9 and only after a parent signs in. |
| D9 | Child's microphone use (speech recognition, piano listening) | Off by default; parent enables per feature in the parent panel. Piano pitch detection runs on-device. Speech recognition via Chrome sends audio to Google — show that clearly before enabling. |
| D10 | Screen-time limit | Default session 15 minutes, gentle wind-down ("Sparky wordt moe…"). Parent-configurable 5–45 min. |

---

## 2. Review of the current prototype

### 2.1 What exists (inventory)

```
Unicorn/
  index.html            shell: header (Sparky, island tabs, stars, wardrobe, NL/EN, mute, settings)
  css/styles.css        1358 lines, storybook look, 2 breakpoints (900px, 640px)
  js/state.js           localStorage state, stars, mastery {right, wrong}, weighted random picker
  js/i18n.js            NL/EN strings
  js/audio.js           WebAudio synth piano, chimes, Web Speech TTS, Web MIDI input
  js/dutch-data.js      26 letters, 12 digraphs, stroke paths a–z/A–Z, 42 words, 12 stories
  js/sparky.js          SVG unicorn + 6 accessories + 7 stickers
  js/module-letters.js  Explore, Sound quiz, Upper/lower match
  js/module-writing.js  Canvas tracing with demo animation; word builder (3 tiers)
  js/module-reading.js  Blend (hakken & plakken), read & pick picture, mini stories
  js/module-piano.js    Staff SVG, note catcher (5 levels), ear training, 6 songs, free play, MIDI
  legacy-3d-unicorn.html  older 3D game (136 KB) — reusable idea for the world map
```

**Also in this folder, unrelated and private:** `Can Player/`, `Elderly Captains/` (WhatsApp
exports), `Elderly Support/` (incl. a Google service-account key JSON), `Market/` (receipts).
**These must never be deployed.** This is the main reason the app moves to its own subfolder
with its own hosting root (Phase 0). Firebase Hosting must point at a build folder, never at
`Unicorn/` or `.`.

### 2.2 Strengths to keep

- Warm visual identity (sky, clouds, Sparky, rainbow ink) and a friendly coach character.
- Dutch-first content with digraphs (aa, oe, ui, ij …) — the right focus for Dutch phonics.
- Tracing uses proper school writing lines (sky / grass / earth) and an animated demo.
- Real notation: treble, bass and grand staff, ledger lines, solfège/letter naming, middle-C marker,
  colour help, Web MIDI keyboard support.
- An adaptive picker (more errors → item comes back more often) — the seed of a real engine.
- Pointer Events used for drawing (works for finger and stylus).
- Clean module pattern with `render / cleanup / getReplayAudioFn` — easy to port.

### 2.3 Defects (bugs, content errors, design problems)

Severity: **S1** = harms learning or blocks tablet use; **S2** = clearly wrong / annoying; **S3** = polish.

| ID | Sev | Where | Problem | Fix |
|----|-----|-------|---------|-----|
| B1 | S1 | `dutch-data.js` `ttsSound`, `PHONEME_TTS`; all modules | Phonemes produced by TTS from fake spellings (`buh`, `kuh`, `ggg`, `sggg`, `nng`). Dutch voices pronounce these as words. Children learn wrong sounds; blending ("hakken & plakken") becomes meaningless. | Recorded/curated phoneme audio clips (Phase 2). TTS only for whole words and sentences, ideally pre-generated neural audio files. |
| B2 | S1 | whole UI | Instructions are text-only; target user can't read. Speech bubble only spoken when tapping 🔊. | Audio-first: every screen auto-plays its instruction once; every instruction has an icon/animation; replay via Sparky tap. |
| B3 | S1 | `index.html` | No manifest, service worker, icons, offline cache; Google Fonts from CDN; built for `file://`. Not installable on Android. | Phase 0 PWA. |
| B4 | S1 | `module-writing.js evaluateTracing` | Scoring only checks that points are near the path. No start-dot check, stroke order, direction, or per-stroke completion. Scribbling over the letter passes. | Ordered, per-stroke checkpoint validation (Phase 4); short-term tighten (Phase 0). |
| B5 | S2 | `dutch-data.js` letters | Keyword/sound mismatches: `a` sound `'aa'` (long) vs `PHONEME_TTS.a = 'ah'` and keyword `appel` (short a); `e` keyword `eend` (that is the long **ee**); `u` keyword `uil` (that is **ui**); `o` keyword `olifant` (long o in open syllable). `eu` keyword `neus` duplicates `n`. `c` keyword `citroen` gives an s-sound without explanation. `q/x/y` English-ish words. | Rewrite keyword list with a Dutch phonics check (see §5.2): e.g. a → `kat`/`appel`, e → `bed`/`elf`, i → `vis`/`inkt`, o → `bos`/`os`, u → `bus`; mark q/x/y/c as "later" letters with two-sound notes. |
| B6 | S2 | `dutch-data.js` digraphs | Missing **ei** (ei/ij is a core Dutch distinction), **ng**, **nk**, **sch**, and later clusters (aai, ooi, oei, eeuw, ieuw, uw). `ch` uses sound `ggg`. | Full Dutch grapheme inventory (§5.2). |
| B7 | S2 | `module-piano.js SONGS` | "In de maneschijn" melody is wrong (it is the "Au clair de la lune" tune: C C C D E – D – C E D D C). "Slaap kindje slaap" needs verification. All songs are only the first phrase. | Verify every melody against a public-domain score; add full songs (Phase 7). |
| B8 | S2 | `sparky.js STICKERS` | Star stickers check the **current** star balance; buying an accessory lowers the balance and removes earned stickers. | Achievements are permanent events; track `lifetimeStars` separately from spendable stars. |
| B9 | S2 | `module-writing.js` | Writing mastery key is `currentChar.toLowerCase()`: tracing `A` and `a` are recorded as the same item. | Key `writing:upper:A` / `writing:lower:a`. |
| B10 | S2 | `app.js` | Parent panel (incl. "reset all progress") opens with one tap — no parent gate. Language toggle and settings sit in the child's header. | Parent gate (press-and-hold 3 s + simple sum, e.g. "7 + 5"); move NL/EN into parent panel. |
| B11 | S2 | `audio.js initWebMidi` | `requestMIDIAccess()` runs at page load. Current Chrome shows a MIDI permission prompt → a permission dialog pops up for a 5-year-old on first launch. | Request MIDI only after a parent/explicit tap on "Sluit piano aan" in the piano island. |
| B12 | S2 | Rewards | 6 accessories cost 60 stars total; after that, stars are worthless. No long-term motivation; no reason to come back tomorrow. | Reward world (Phase 8). |
| B13 | S2 | Data | localStorage only, one profile, no backup/export, can be evicted by Chrome. | IndexedDB + `navigator.storage.persist()` + export/import + optional cloud sync. |
| B14 | S2 | Emoji as pictures | Emoji rendering differs per Android version; newer ones (🪽 wings, Emoji 15) show as empty boxes on older Android. Mixed styles. | Bundle one consistent illustration set (Phase 1/5). |
| B15 | S3 | Piano level 5 | Labelled "Beide & Kruisen" (sharps) but includes B♭. | Label "Kruisen & Mollen" or teach accidentals as a separate level. |
| B16 | S3 | Tracing canvas | User strokes stored in pixels; an orientation change mid-letter shifts the mapping. | Store strokes in normalized coordinates; re-render on resize. |
| B17 | S3 | Code structure | Global `MilaApp` namespace, HTML by string concatenation, modules know about each other via globals, no tests. Fine for a prototype; will not scale to 10× content. | Phase 1 architecture. |
| B18 | S3 | `confirm()` dialogs, `user-scalable=no` | Native confirm looks out of place; ok for kid app but needs a parent-styled dialog. | Custom dialog. |
| B19 | S3 | Voice rate | TTS rate settings compare floats for active state; fine, but rates apply to English coach too inconsistently (`speakCoach` hardcodes 0.98). | Central audio settings. |

### 2.4 Pedagogical review

- **Phonological awareness is skipped.** Before letters, Dutch groep 1–2 trains rhyme (rijmen),
  syllable clapping (lettergrepen klappen), first sound (beginklank), auditory synthesis
  ("m-aa-n → maan") and analysis ("maan → m-aa-n"). Only synthesis exists, and with broken audio.
- **No curriculum order.** Letters are shown A–Z. Dutch reading methods introduce sounds in a
  fixed order with words built only from known sounds ("decodable"). The app must only ask Mila to
  read words whose letters she has already learned.
- **Letter names vs letter sounds.** Early on, children learn *sounds* (mmm), not names (em).
  Names should come later (and the alphabet song).
- **Upper case too early.** Lowercase first; uppercase later, starting with the first letter of
  her name and of names in the family.
- **Writing needs pre-writing.** Large motor patterns (lines, waves, loops, zigzags — "schrijfdans")
  come before letter tracing. Then: watch → trace with guide → trace with fading guide → copy
  from model → write from memory → write a heard word.
- **Reading needs texts.** Stories are single sentences with a 1-of-3 picture choice. Needed:
  levelled decodable mini-books (AVI Start → M3 → E3 → M4) with read-along highlighting,
  sight-word ("woordbeeld") practice, and comprehension questions.
- **Piano needs rhythm and real-instrument transfer.** Note naming alone is not playing music.
  Add pulse/rhythm, note values, hand position, and a mode where Mila plays a real piano and the
  tablet listens.
- **Motivation should be intrinsic + gentle.** No punishing streak resets, no loss of rewards,
  no timers that stress. Celebrate effort; mistakes trigger help, not penalty (current gentle
  hint/wiggle is good — keep it).
- **Spaced repetition is missing.** The weighted random picker is a start; replace with a real
  mastery model (§5.1).

---

## 3. Target product vision

**"Regenboogland"** — Sparky's rainbow has lost its colours. Every skill Mila practises restores a
piece of the land. A 10–15-minute **Dagelijkse Reis** (daily journey) automatically mixes the
right exercises from every island, so Mila never has to choose from menus (she still can, via the
map). Parents see exactly what she knows, what is next, and can print worksheets of the letters
she struggles with.

Design principles (AGY: apply to every screen):

1. **Audio-first, text-second.** Every instruction is spoken automatically; written text is a
   bonus, and in reading exercises it is the exercise.
2. **One thing per screen.** Big targets (min 64 × 64 dp, 96 dp preferred), max 3–4 choices for
   young levels, no scrolling inside exercises.
3. **Errorless where possible.** First mistake → gentle hint; second → show/say the answer and let
   her do it with the answer highlighted; always end an item on success.
4. **Short loops.** An exercise round = 5–8 items, ~2 minutes, then a small celebration.
5. **Offline first.** Works on a plane. No network needed after install.
6. **Private by design.** No ads, no analytics SDKs, no third-party trackers, no child accounts.
   Data stays on the tablet unless a parent turns on sync.
7. **Parent in control.** Everything that changes behaviour, spends time, or uses the mic is behind
   the parent gate.
8. **Fast on cheap tablets.** < 2 s cold start from home-screen, 60 fps animations, total download
   < 40 MB including audio (audio lazy-loaded per island).

---

## 4. Target architecture

### 4.1 Folder layout (new, inside `C:\Users\coz\Desktop\Master\Unicorn\`)

```
Unicorn/
  MILA-ACADEMY-PLAN.md          (this file)
  mila-academy/                 <-- the ONLY project folder; its own git repo
    quickwin/                   Phase 0: current vanilla app, fixed + PWA, deployable as-is
    app/                        Phase 1+: Vite + TypeScript + Preact source
      src/
        core/                   engine: curriculum, mastery/SRS, session composer, events
        audio/                  audio manager (clips, sprite sheets, TTS fallback, piano sampler)
        ink/                    handwriting: stroke model, validator, $P recognizer
        music/                  staff renderer, pitch detection, rhythm engine
        islands/                letters/ writing/ reading/ piano/ (later: numbers/ words/)
        world/                  map, story, rewards, Sparky avatar, collection
        parent/                 gate, dashboard, settings, recording studio, worksheets
        storage/                IndexedDB repo, migrations, export/import, sync adapter
        ui/                     shared components (BigButton, ChoiceGrid, Celebration, …)
      public/                   icons, manifest assets, fonts (self-hosted), static audio
      tests/                    vitest unit tests + playwright e2e (tablet emulation)
      dist/                     build output = Firebase Hosting root (git-ignored)
    content/                    ALL learning content as JSON (no content in code)
      curriculum.json           letter order, skill graph, unlock rules
      graphemes.json            Dutch grapheme inventory + keywords + audio ids
      words.json                word bank (word, graphemes, syllables, level, image id, audio id)
      books/*.json              decodable mini-books
      songs/*.json              songs (notes, durations, lyrics, hands, level)
      strokes/*.json            stroke definitions per glyph and script style
      rewards.json              world pieces, unicorns, accessories, stickers
      voice-lines.json          every coach line (id, nl text, en text, audio id)
    audio-src/                  raw recordings (wav) + generated TTS (not deployed)
    art-src/                    source illustrations (not deployed)
    tools/                      python -I scripts: content lint, audio manifest, image pipeline
    docs/                       SETUP.md, TABLET.md, CONTENT-GUIDE.md, STATUS.md, CHANGELOG.md
    firebase.json / .firebaserc / firestore.rules
    CLAUDE.md                   project rules for AGY/Claude (short; points to this plan)
```

The current root files (`index.html`, `css/`, `js/`) stay where they are until Phase 0 is
verified on the tablet; then they are copied to `98 Archive\_To delete` per Master conventions
(never deleted by AGY).

### 4.2 Stack decision

- **Vite + TypeScript + Preact** (Preact ≈ 4 KB; components keep 30+ screens manageable; TS
  catches content/engine errors). No UI framework CSS; hand-written CSS with design tokens.
- **IndexedDB** via `idb` (tiny wrapper) for progress, recordings, settings.
- **vite-plugin-pwa** (Workbox) for service worker, precache of shell, runtime cache of audio/art.
- **Firebase**: Hosting (all phases), Auth + Firestore (Phase 9 sync only). No Cloud Functions,
  no Cloud Storage needed (Storage requires the paid Blaze plan for new projects — avoid).
- **Testing**: vitest (engine, validators, content), Playwright (Chromium, Android tablet viewport
  1280×800 & 800×1280, touch emulation), Lighthouse PWA audit in CI.
- **No backend logic, no ads, no analytics SDK.**

### 4.3 Core data model (IndexedDB, mirrored to Firestore in Phase 9)

```ts
Profile        { id, name: 'Mila', avatar, birthYear?, createdAt, settings: Settings }
Settings       { letterOrder: 'vll'|'custom', script: 'block'|'connected', notation: 'solfege'|'letters'|'both',
                 sessionMinutes, voiceRate, uiLang, micFeatures: {pitch:boolean, speech:boolean},
                 coachVoice: 'recorded'|'generated'|'tts', parentPinHint? }
ItemState      { profileId, itemId /* e.g. 'gr:aa', 'word:maan', 'glyph:lower:a', 'note:treble:64' */,
                 skill /* 'recognize-sound'|'read'|'write'|'name-note'|... */,
                 box: 0..5 /* Leitner box */, ease, dueAt, lastSeenAt, right, wrong, streak,
                 masteredAt?, history: [{t, ok, ms, hintLevel}] (capped 20) }
SessionLog     { id, profileId, startedAt, endedAt, items: [...], starsEarned, islandMinutes }
Wallet         { profileId, stars /* spendable */, lifetimeStars, gems /* rare, from milestones */ }
Collection     { profileId, unlockedWorldPieces[], unicorns[], accessories[], stickers[] /* permanent */ }
Recording      { id /* audio id */, blob, createdAt, by: 'parent'|'family' }
```

Schema versioned with migrations; Phase 0 data (`mila_unicorn_academy_v1` localStorage) is
imported once on first run of the new app.

### 4.4 Audio architecture

Priority order when the app needs to play audio id `X`:
1. Parent/family **recording** of `X` in IndexedDB (the most personal, the best for phonemes).
2. **Pre-generated neural TTS clip** shipped as a file (`/audio/nl/<id>.mp3`, ~24 kbps mono Opus/MP3).
3. **Live Web Speech** `nl-NL` (fallback for words/sentences only — never for isolated phonemes).
4. Nothing → visual-only hint + log "missing audio X" (shown in parent panel → Recording Studio list).

`tools/build_audio_manifest.py` scans `content/*.json` for every audio id and reports missing
files. Generated clips are produced once with a high-quality Dutch neural voice (Google Cloud
Text-to-Speech nl-NL neural/Chirp voices, or Gemini TTS) using a script that Can runs with his
own key; outputs are committed to `audio-src/generated` and copied to `app/public/audio`.
Phonemes are never generated — they come from recordings (a pre-made ~60-item recording script is
part of Phase 2).

Piano sound: replace the oscillator synth with a **sampled piano** (Salamander Grand, CC-BY,
every 3rd semitone, pitch-shifted, ~3 MB, lazy-loaded) with the synth as fallback.

---

## 5. Learning design (the engine everything plugs into)

### 5.1 Mastery model and spaced repetition

Each (item, skill) pair has a **Leitner box** 0–5:

| Box | Meaning | Next due after correct |
|-----|---------|------------------------|
| 0 | new (introduced, not practised) | same session |
| 1 | learning | same session (later) |
| 2 | practising | 1 day |
| 3 | almost | 3 days |
| 4 | known | 7 days |
| 5 | mastered | 21 days |

- Correct without hint → box +1. Correct with hint → stay. Wrong → box = max(1, box − 2).
- **Mastered** = box ≥ 4 and ≥ 2 correct on different days. Parent dashboard shows these states.
- An item unlocks dependent items when it reaches box 3 (configurable in `curriculum.json`).
- Response time is logged; slow-but-correct counts as correct with hint for promotion purposes
  only at boxes ≥ 3 (fluency matters later).

### 5.2 Dutch grapheme inventory & default order

Inventory (all with keyword, picture, recorded sound, mouth tip for parents):
- Short vowels: a, e, i, o, u
- Long vowels: aa, ee, oo, uu
- Diphthongs/others: oe, ie, eu, ui, ei, ij, ou, au
- Consonants: m, s, r, v, k, p, t, n, b, d, l, j, w, h, z, f, g, ch
- Clusters/later: ng, nk, sch, schr, -ig (as /əx/), -lijk, aai, ooi, oei, eeuw, ieuw, uw
- Rare/later with notes: c (k/s), q, x, y

Default introduction order (configurable — **Can to confirm with school**), VLL-style:
`i k m aa r s v ee p e` → `n t oo b d l a o u j` → `ie oe z h ij w eu ou uu g ui ei au f ch`
→ `ng nk sch` → long words, open/closed syllables (`ma-nen`, `bo-men`), -tje, -ig, -lijk.

Keyword rules (AGY must follow): keyword starts with (or prominently contains) the exact sound;
pictureable; no other new grapheme hides inside for early items; avoid words whose first letter is
pronounced differently (citroen for c, uil for u, eend for e).

### 5.3 Skill graph (simplified)

```
Phonological awareness ──► Sound–letter link ──► Blend CVC ──► Read words ──► Read sentences ──► Books AVI
  rhyme, syllables,          hear sound → pick        (only known          (decodable,      (comprehension,
  first sound                letter; see letter →     graphemes)           sight words)      read-along)
                             say/choose sound
                                   │
Pre-writing patterns ──► Trace glyph (guided) ──► Trace (faded) ──► Copy ──► Write from memory ──► Spell heard word
                                                                                (recognizer)          (tiles → ink)
Piano: pulse & high/low ──► keys & middle C ──► note names on keyboard ──► staff C-G ──► staff C-C ──► rhythm reading
       ──► songs (one hand) ──► bass clef ──► hands together ──► real-piano mode (pitch detection)
```

### 5.4 Session composer (Dagelijkse Reis)

Input: due items per skill, unlocked new items, parent session length, island balance settings.
Output: a path of 5–8 "stops" on the map, each a 1–3 minute round:
1. Warm-up (a known, easy item — guaranteed success)
2. New item introduction (max 1 new grapheme per day, max 2 new words per round)
3. Review of due items (60 % of time)
4. Writing stop
5. Reading stop (only decodable with known graphemes)
6. Music stop
7. Reward stop (world piece restored, Sparky celebration)
Rules: interleave islands, never two hard rounds in a row, end on a win, stop at time limit after
the current round (never mid-item).

---

## 6. Roadmap

Sizes: **S** ≤ 1 AGY run, **M** 2–4 runs, **L** 5+ runs (split into a plan.json).
Flags: `-Edit` for all build steps; `-Crucial` only where noted (data migration, sync rules).
Every phase ends with: tests green, `python -I tools/check_*.py` green, STATUS.md updated,
CHANGELOG entry, and a manual tablet test by Can (checklist in each phase).

### Phase 0 — Quick win: current app on the tablet this week (S–M)

Goal: Mila plays the existing app from a home-screen icon, offline, with the worst problems fixed.

Tasks:
- 0.1 Create `mila-academy/` (git init) and copy `index.html`, `css/`, `js/` into
  `mila-academy/quickwin/`. Do not modify originals at the Unicorn root.
- 0.2 PWA: `manifest.webmanifest` (name "Mila's Eenhoorn Academie", short_name "Eenhoorn",
  `display: fullscreen`, `orientation: landscape`, theme/background colours, icons 192/512 +
  maskable, generated from Sparky SVG), `sw.js` cache-first precache of all files with a version
  constant, registration in `index.html`, `navigator.storage.persist()` request.
- 0.3 Self-host fonts (Andika, Fredoka, Nunito — all OFL; woff2 subsets latin) in `quickwin/fonts/`.
- 0.4 Fix B5 keyword list, B6 add `ei` (keyword `ei` 🥚) and `ng`/`nk`/`sch` entries, B8 permanent
  stickers via `lifetimeStars`, B9 writing keys, B11 MIDI on explicit tap, B15 label, B7 correct
  "In de maneschijn" melody.
- 0.5 B1 stop-gap: remove TTS phoneme strings. Where a phoneme was spoken, speak the **keyword**
  instead (`"m van maan"`), and in Hakken & Plakken speak each grapheme as the keyword-free letter
  only for long vowels/digraphs that TTS pronounces correctly in isolation (aa, ee, oo, uu, oe, ie,
  ui, eu, ij, ou) — consonants show a pulsing tile without audio until Phase 2 recordings exist.
- 0.6 B2 stop-gap: auto-speak the Sparky prompt whenever it changes (respect mute).
- 0.7 B10 parent gate: press-and-hold ⚙️ 3 s, then a sum question; move NL/EN toggle into the panel.
- 0.8 B4 stop-gap: require the first touch of each stroke within 0.12 of that stroke's start point,
  and coverage per stroke ≥ 70 % (not total).
- 0.9 `firebase.json` with `"public": "quickwin"`, strict ignore list, cache headers
  (`no-cache` for html/sw/manifest, `max-age=31536000, immutable` for fonts/icons).
- 0.10 `docs/TABLET.md`: install + kiosk guide (§8).

Acceptance:
- Lighthouse (mobile) PWA installable ✔, works offline after first load (airplane-mode test),
  no console errors, no external network requests.
- `firebase deploy --only hosting` (run by Can) serves only `quickwin/` content — verify by
  requesting `/Market/` and `/Elderly%20Support/` → 404.
- On the tablet: home-screen icon opens fullscreen landscape, all four islands work by touch.

### Phase 1 — New foundation (L)

Goal: the rebuilt app at feature parity with Phase 0, on the new architecture.

Tasks:
- 1.1 Scaffold `app/` (Vite, TS strict, Preact, vitest, Playwright, ESLint/Prettier, vite-plugin-pwa).
- 1.2 Move all content to `content/*.json` with JSON Schemas; `tools/content_lint.py` validates:
  graphemes of every word concatenate to the word; every image/audio id resolves; no word uses a
  grapheme introduced after its level; unique ids; Dutch spelling via a word whitelist.
- 1.3 Storage layer (IndexedDB, migrations, import of v1 localStorage, export/import JSON file).
- 1.4 Audio manager (§4.4) with priority chain and audio sprite support; unlock on first touch.
- 1.5 UI kit: BigButton, ChoiceGrid (2–4), Tile, Celebration (canvas confetti, reduced-motion
  aware), SparkyCoach (speaks + animates), ProgressPips, ParentGate, Dialog.
- 1.6 Port the four islands 1:1 (behaviour of Phase 0) onto the new kit.
- 1.7 Design tokens + responsive layout for 1280×800 / 1340×800 / 1920×1200 landscape and portrait
  fallback ("draai je tablet" overlay in portrait for exercises that need width).
- 1.8 Error boundary + local error log visible in parent panel (no remote telemetry).
- 1.9 GitHub repo (private) + Action: lint, test, build, Lighthouse CI; deploy to a Firebase
  **preview channel** on PRs, live on `main` (secret created by Can, same pattern as Elderly Support).

Acceptance: e2e tests cover each island's happy path; bundle (JS) < 200 KB gzip excluding audio;
cold start < 2 s on a mid-range tablet; Phase 0 progress imported correctly.

### Phase 2 — Real sounds (M) — highest learning impact

- 2.1 **Recording Studio** (parent panel): list of required clips grouped (phonemes, letter names,
  keywords, coach lines), tap-to-record with 3-2-1 countdown, auto-trim silence, normalize volume,
  playback, re-record, progress bar "43/60 opgenomen". Stored in IndexedDB; export as zip so clips
  can be committed to `audio-src/recorded` and shipped to the other devices.
- 2.2 Recording script `docs/RECORDING-SCRIPT.md`: for each phoneme, how to say it (short, no
  trailing "uh": /m/ = "mmm", /p/ = short whispered "p"), example word.
- 2.3 `tools/gen_tts.py` (run by Can with his API key): reads `voice-lines.json` + `words.json` +
  books, generates nl-NL neural clips, names by id, skips existing. Voice chosen once by Can
  from 3–4 samples.
- 2.4 Audio sprites per island to reduce requests; lazy-load per island; precache after first use.
- 2.5 Replace every remaining TTS call with audio ids; Web Speech only as final fallback.
- 2.6 Family voices: let oma/opa/papa record story books or encouragement lines ("Goed zo, Mila!"),
  played randomly in celebrations (parent toggle).

Acceptance: `tools/build_audio_manifest.py` reports 0 missing for groep-2/3 content; a blind check
by Can of 20 random phoneme/word clips all correct.

### Phase 3 — Learning engine & Dagelijkse Reis (L)

- 3.1 Implement §5.1 mastery model with unit tests (promotion/demotion/due dates/edge cases,
  time-zone-safe "day" logic).
- 3.2 Curriculum graph from `curriculum.json`; unlock rules; letter order switchable.
- 3.3 Session composer §5.4 with deterministic seeding (testable), time budget, island balance.
- 3.4 Placement check (first launch / parent-triggered): short playful probe (which sounds does she
  know already?) to skip what she knows.
- 3.5 Multiple profiles (sibling-ready), avatar picker on start.
- 3.6 Session end ritual: Sparky yawns, recap of 3 things learned (with audio), "tot morgen!".
- 3.7 Free-play mode remains reachable from the map (only unlocked content).

Acceptance: simulated 30-day run (script with a fake learner model) shows new items introduced
steadily, reviews spaced, no item starved; tests ≥ 90 % coverage on `core/`.

### Phase 4 — Schrijven 2.0 (L)

- 4.1 Stroke model in `content/strokes/` with ordered strokes, start points, direction, and
  per-style variants (block, connected). Lowercase, uppercase, digits 0–9.
- 4.2 Validator: per stroke, ordered checkpoint progression (must pass checkpoints in order within
  tolerance), start-zone check, direction check, completion ≥ 80 %, out-of-path tolerance by level.
  Live feedback: rainbow ink turns sparkly on-path, gentle wobble off-path; arrows + numbered
  start dots; ghost hand demo.
- 4.3 Scaffold ladder per glyph: watch → trace thick guide → trace thin guide → trace dots only →
  copy next to model → write on empty lines from audio prompt.
- 4.4 Free-writing recognizer: $P point-cloud recognizer trained from the stroke model plus
  Mila's own accepted samples; used in "write the letter you hear" and "write the word" (dictee).
- 4.5 Pre-writing "Schrijfdans": big patterns (lines, arcs, waves, loops, zigzag, spirals) as
  magic-path games (guide a butterfly along the path).
- 4.6 Stylus support: pressure → line width, palm rejection (`pointerType === 'pen'` takes
  precedence; ignore large-contact touches while a pen is active).
- 4.7 Name & family words: write `Mila`, `mama`, `papa`, plus parent-added names.
- 4.8 Writing gallery: best attempt per letter saved as small PNG; parents can see progress over
  time ("toen en nu").
- 4.9 Printable worksheets (parent panel): generate an A4 PDF of tracing lines for her 6 weakest
  glyphs (client-side, e.g. jsPDF), so practice continues on paper.

Acceptance: scribble test set (synthetic) rejected 100 %; correct-form test set accepted ≥ 95 %;
wrong-direction strokes rejected at levels ≥ 2.

### Phase 5 — Lezen 2.0 (L)

- 5.1 Phonological awareness games (groep 1–2): rhyme pairs (rijmen), syllable clapping with
  drum taps, first-sound hunt, sound counting, synthesis/analysis with recorded phonemes.
- 5.2 Blend 2.0: slide-to-blend (finger drags under the graphemes; sounds stretch and merge),
  CVC → CVVC → CCVC → CVCC → two-syllable words.
- 5.3 Word bank to ≥ 600 decodable words tagged by grapheme level; ≥ 60 high-frequency sight
  words (de, het, een, is, en, ik, op, …) with "flash" practice.
- 5.4 **Decodable mini-books**: 40+ books, 4–12 pages each, generated per level from known
  graphemes only (content_lint enforces), read-along with word highlighting, tap-any-word to hear,
  Mila reads → then hears it, 1–3 comprehension questions (picture answers). Levels mapped to
  AVI Start / M3 / E3 / M4.
- 5.5 Sentence builder (drag words into order, hear the sentence).
- 5.6 Optional "Lees voor aan Sparky" (D9): speech recognition checks whole words; generous
  matching; never blocks progress; parent opt-in with clear notice. Stretch: on-device Dutch model
  (Vosk/WebAssembly) to avoid sending audio off-device.
- 5.7 Consistent illustrations for all words and books (B14): one storybook style, generated with
  an image model under a fixed style prompt and character sheet for Sparky + Mila-avatar, reviewed
  by Can, exported as WebP 512 px (~20 KB each). `tools/image_pipeline.py` resizes/compresses.

Acceptance: every book passes the decodability lint for its level; 10-book read-through by Can.

### Phase 6 — Letters 2.0 (M)

- 6.1 Letter introduction ritual per grapheme: mouth animation, sound, keyword picture, a
  "letter friend" character card for the collection.
- 6.2 Games: sound hunt (hear → pick), letter pop (balloons with letters float up, pop the one
  you hear), memory (letter ↔ picture), sort by first sound into baskets, upper/lower match later.
- 6.3 Letter names + alphabet song after all sounds are known (separate skill).
- 6.4 Letter of the week poster for the fridge (printable).

### Phase 7 — Piano 2.0 (L)

- 7.1 Sampled piano (§4.4) and correct key range per level; large keys (min 56 dp wide) with
  multi-touch chords.
- 7.2 Pre-staff: high/low, loud/soft, finding groups of 2 and 3 black keys, finding all Do's.
- 7.3 Note Catcher arcade: notes slide in on the staff, tap the right key before they reach Sparky
  (speed adapts; no fail state, missed notes just come back).
- 7.4 Rhythm: pulse tapping with a metronome, ta / ti-ti / ta-a / rust, call-and-response
  clapping, then reading rhythm notation. Use AudioContext time for scoring (±80 ms at start).
- 7.5 Songbook: full versions of 20+ Dutch children's songs and simple classics (verify every
  melody; public domain only), right hand → left hand → together, tempo slider, wait-mode
  (song waits until the right key is pressed), falling-notes view and real sheet view.
- 7.6 **Real-piano mode**: tablet microphone listens to a real piano/keyboard; on-device pitch
  detection (YIN/McLeod, e.g. `pitchy`), monophonic, ±30 cents tolerance, noise gate,
  calibration screen. Works with all piano games. Mic permission only after parent enables (D9).
- 7.7 Web MIDI (USB-OTG keyboards work in Android Chrome) as an alternative input, requested on tap.
- 7.8 Composition toy: Mila records a little melody, it appears on a staff, Sparky plays it back;
  saved to her gallery.

Acceptance: pitch detection unit tests on recorded samples (C3–C6) ≥ 95 % correct; latency from
key press to sound < 50 ms on the tablet.

### Phase 8 — World, story & rewards (L)

- 8.1 **Regenboogland map** (home screen): islands as places on a map (Letterbos, Schrijfstrand,
  Leesberg, Muziekmeer, later Telkasteel); the daily journey is a dotted path; Sparky walks it.
  Can reuse ideas/assets from `legacy-3d-unicorn.html`, but implement in 2D SVG/Canvas for
  performance unless the 3D runs at 60 fps on the tablet.
- 8.2 Story arc: 7 rainbow colours = 7 chapters, each restored by completing a curriculum stage;
  short animated cut-scenes (10–20 s) with narration.
- 8.3 Economy: stars (spendable, every round), gems (milestones only), never lost. Items:
  Sparky outfits (30+), stable with collectible unicorns (each unlocked by mastering a set of
  letters; Mila names them), a castle/garden she decorates (drag-and-drop stickers), letter-friend
  cards album. Price curve designed so something is always 1–2 sessions away.
- 8.4 Celebrations varied (20+ animations, family voice lines), with reduced-motion setting.
- 8.5 Seasonal touches (Sinterklaas, Kerst, Koningsdag, verjaardag Mila — birthday surprise).
- 8.6 No dark patterns: no countdown pressure, no loot boxes, no "you lost your streak".

### Phase 9 — Parent hub & cloud sync (M, `-Crucial` for rules + migration)

- 9.1 Parent dashboard: today/this week minutes, items mastered per island (traffic lights:
  nieuw / oefenen / bijna / beheerst), trouble items with suggested home activities, writing
  gallery, session timeline, next items in the curriculum.
- 9.2 Settings: session length, quiet hours, letter order, script style, notation, mic features,
  difficulty overrides, content on/off per island, profile management, export/import backup.
- 9.3 Firebase Auth (Google sign-in by parent, behind the parent gate) + Firestore sync of
  profiles/item states/sessions/collection (not recordings by default — optional, chunked ≤ 900 KB
  docs). Offline persistence on; last-writer-wins per item with history merge.
- 9.4 `firestore.rules`: only `families/{uid}/**` readable/writable by that uid; deny all else;
  rules unit tests with the emulator (pattern exists in Elderly Support `tests/firestore-rules.test.js`).
- 9.5 Parent view on the phone: same app, `/ouder` route, read-only dashboard after sign-in.
- 9.6 Weekly summary card in the app (no emails).

### Phase 10 — Expansion islands & platform (L, pick per priority)

- 10.1 **Telkasteel (Rekenen)**: counting, number recognition and writing 0–20 (uses ink engine),
  subitizing (dot patterns), more/less, splitsen (number bonds), adding/subtracting within 10/20,
  clock (hele en halve uren), money with euro coins.
- 10.2 **Woordenwereld**: vocabulary themes (body, family, colours, animals, food, seasons) with
  pictures and audio; opposites; categories.
- 10.3 Home language option (D6) for coach lines and a "same word in X" vocabulary mode.
- 10.4 Native wrapper (optional): Trusted Web Activity APK via Bubblewrap (Can already sideloads
  APKs for Can Player) for a true app icon, kiosk-friendlier behaviour, and Play-Store-free install.
- 10.5 Teacher/grandparent share: read-only progress link (signed, expiring) — only if asked.

### Phase 11 — Quality bar (continuous, gate before each live deploy)

- Accessibility: contrast AA, focus order, `prefers-reduced-motion`, colour-blind-safe note colours
  (shape/position cues in addition to colour), left-handed mode for writing (mirrored model hand).
- Performance budgets enforced in CI (bundle size, Lighthouse perf ≥ 90 on mobile).
- Content QA checklist per release (spelling, audio, picture match, decodability).
- Real-device test matrix: the tablet (Chrome), one older Android (8–10), one phone portrait.
- Privacy check: no network calls except Firebase (when sync on) and own hosting; CSP header
  in `firebase.json` (`default-src 'self'`; Firebase domains only when sync on).

---

## 7. Hosting & deployment (Firebase)

One-time, **done by Can** (account and billing actions are his):
1. Firebase console → Add project `mila-academy` (Spark plan; disable Google Analytics).
2. `firebase login` on the PC (CLI 15.35 is already installed).
3. In `mila-academy/`: `firebase use --add` → select project; AGY prepares `firebase.json`.
4. Deploy: `firebase deploy --only hosting` → app live at `https://mila-academy.web.app`.
5. Optional later: custom domain; GitHub Action as in Elderly Support (`firebase init hosting:github`).

`firebase.json` principles: `public` = `quickwin` (Phase 0) then `app/dist` (Phase 1+); SPA
rewrite to `/index.html`; headers: `Cache-Control: no-cache` for `index.html`, `sw.js`,
`manifest.webmanifest`; `immutable` for hashed assets/audio/fonts; CSP + `Permissions-Policy:
microphone=(self), midi=(self)`.

Release flow: PR → preview channel URL (test on the tablet in a browser tab) → merge → live.
The service worker updates silently between sessions; it never reloads during a child session.

---

## 8. Tablet setup guide (to put in `docs/TABLET.md`)

1. Open Chrome on the tablet → `https://mila-academy.web.app`.
2. Chrome menu ⋮ → **Install app** (or "Add to Home screen") → icon "Eenhoorn" appears.
3. Open once while online so everything downloads; then test in airplane mode.
4. Android Settings → Google → Text-to-speech → Google engine → install **Dutch (Nederland)**
   voice data (fallback voice).
5. Lock her in: Settings → Security → **App pinning / Screen pinning** on; open the app → recent
   apps → pin. (Or Google Family Link for time limits and app approval.)
6. Settings → Display → screen timeout 5–10 min; the app also uses the Screen Wake Lock API during
   exercises.
7. Sound: media volume ~60 %; consider child-safe headphones.
8. Backups: parent panel → Export (monthly) until cloud sync (Phase 9) is on.

---

## 9. Working agreement for AGY

- Work only inside `C:\Users\coz\Desktop\Master\Unicorn\mila-academy\` (and read this plan).
  Never touch `Can Player/`, `Elderly Captains/`, `Elderly Support/`, `Market/`, or the original
  root `index.html`/`css/`/`js/` (read-only reference).
- Never deploy, never create Firebase projects/accounts, never commit secrets or API keys.
  Scripts that need keys read them from environment variables Can sets.
- One phase = one branch/PR; small steps via `delegate.ps1 -PlanFile`. Each step's brief names
  exact files and the acceptance check.
- All content in `content/*.json`; no hard-coded Dutch words in components (except UI chrome via
  `voice-lines.json`/i18n).
- Every new exercise type needs: audio-first instruction, hint ladder (hint → show answer → guided
  success), mastery logging via the engine API, a vitest unit test and a Playwright happy path.
- Copyright: only public-domain songs (traditional Dutch children's songs, classical themes);
  fonts OFL; samples CC-BY with attribution in `docs/CREDITS.md`; generated art reviewed by Can.
- Update `docs/STATUS.md` at the end of each step: what's done, what's next, open questions.
- If something in this plan is wrong or impossible, write it in `docs/STATUS.md` under
  "Questions for Can" and continue with the safest default.

---

## 10. Suggested timeline

| Week | Deliverable |
|------|-------------|
| 1 | Phase 0 live on the tablet. Can: Firebase project, install on tablet, ask school D2/D3. |
| 2–3 | Phase 1 foundation + parity. |
| 3–4 | Phase 2 sounds (Can records ~60 clips, ~30 min) + Phase 3 engine. |
| 5–7 | Phase 4 writing + Phase 6 letters. |
| 7–10 | Phase 5 reading (books + art pipeline). |
| 10–12 | Phase 7 piano. |
| 12–14 | Phase 8 world & rewards; Phase 9 parent hub & sync. |
| 15+ | Phase 10 expansions, ongoing content drops (new books/songs monthly). |

Usage note: Phases 1, 3, 4, 5, 7, 8 are large; run them as `-PlanFile` plans with small steps
(< 15 min each). Ordinary steps: default tier (Hydrogen builds, Neon reviews). `-Crucial` only for
the v1→v2 data migration (1.3) and Firestore rules/sync (9.3–9.4).

---

## 11. Phase 0 kickoff

Ready-made plan for the first phase: `mila-academy-kickoff/phase0.plan.json` with step briefs
in the same folder. Run it (in the background, logged) with:

```
powershell -ExecutionPolicy Bypass -File C:\Users\coz\.claude\delegate.ps1 -PlanFile "C:\Users\coz\Desktop\Master\Unicorn\mila-academy-kickoff\phase0.plan.json" *> "C:\Users\coz\Desktop\Master\Unicorn\mila-academy-kickoff\run.log"
```
