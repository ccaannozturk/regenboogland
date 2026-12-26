# Architecture and shared contract

Read `PLAN.md` first (device limits in section 2 and learning rules in section 3 are binding).

## Layout

```
web/                Vite + TypeScript (strict) + Preact. `npm run build` -> web/dist
  src/core/         types, store, mastery engine, curriculum, question/variety helpers, session composer, rng
  src/audio/        audio manager (clips, piano sampler, effects), recordings
  src/ui/           shared components, Sparky, celebration, tokens.css
  src/world/        map, daily trip, rewards, wardrobe, unicorns, garden, stickers
  src/parent/       gate, dashboard, settings, recording studio, backup, update screen
  src/islands/<island>/   index.ts exports `games: GameDef[]`; one file per game; own css file with prefixed classes
  src/native/       typed wrapper around the Android bridge, with a browser fallback
  public/assets/    img/<pic>.webp  audio/<id path>.mp3  piano/<note>.mp3  fonts/
  tests/            vitest unit tests, playwright e2e
content/            JSON only: curriculum, words, sentences, books, songs, voice-lines, rewards, strokes
android/            native shell (Gradle, Java)
tools/              Python/Node scripts: content lint, pictures, voice generation, audio manifest
.github/workflows/  ci.yml, release.yml
```

Islands: `letters`, `writing`, `reading`, `music`, `numbers`, `words`.
Island code imports only from `core`, `audio`, `ui`, `native` and `content`; never from another island. An island builder
edits only its own folder plus its own content files.

## Game contract

```ts
interface GameDef {
  id: string;                 // 'letters.balloons'
  island: IslandId;
  title: string;              // Dutch, short
  icon: string;               // picture id
  levels: number;             // 1..n, chosen by progress
  isOpen(p: ProgressView): boolean;
  itemsFor(p: ProgressView): string[];   // mastery item ids it can practise now, for the daily trip
  Component: FunctionComponent<GameProps>;
}
interface GameProps {
  level: number;
  focusItems?: string[];      // the daily trip asks for these
  rounds: number;             // number of items in this round
  onExit(): void;
  onDone(r: { stars: 1|2|3; items: ItemResult[] }): void;
}
interface ItemResult { item: string; skill: string; ok: boolean; hinted: boolean; ms: number }
```

A game wraps itself in the shared `<GameFrame>` (exit button, replay-instruction button, progress pips, Sparky), calls
`useRound()` for item flow (first miss, second miss, success, next, done), and reports each item through it. The frame
saves results. Games never write to the store directly.

Automation hook: every interactive answer element carries `data-answer="right"` or `data-answer="wrong"`; non-choice games
(tracing, rhythm, songs, blending) register `window.__autoplay` for the current item, which solves it the way a child would
(by dispatching real pointer events). E2E tests use only this.

## Mastery ids

`gr:<grapheme>` with skills `hear`, `see`; `glyph:lower:a`, `glyph:upper:A`, `glyph:digit:7` with skill `write`;
`word:<word>` with skills `read`, `spell`, `mean`; `phon:<rhyme|syllable|first|last>`; `book:<id>`; `note:<midi>`; `rhythm:<id>`;
`song:<id>`; `num:<kind>:<n>`.

## Audio ids (path under assets/audio, without .mp3)

- `ph/<grapheme>`: the pure sound. Never followed by "uh", except k c q p t b d: those have a very short one, because the bare tick was inaudible on a tablet (docs/VOICE.md).
- `w/<word>`: a word. `w/<word>_slow`: optional slow version.
- `s/<sentence id>`: sentences. `b/<book id>/<page>`: a book page.
- `v/<line id>`: coach and instruction lines from `content/voice-lines.json`.
- `n/<0..100>`: numbers. `l/<letter>`: letter names.

`audio.play(id)` returns a promise that resolves when the clip ends; order: parent recording, bundled clip, then Dutch
system speech through the native bridge (never for `ph/`). Each island adds the spoken lines it needs to
`content/voice-lines/<island>.json` as `{ "id": "letters.balloons.intro", "text": "..." }`; `tools/voice.py` makes the clips.
The name is spliced as separate clips, so lines must not contain the child's name except in the `name.*` set.

## Content shapes

```jsonc
// words.json
{ "w": "maan", "g": ["m","aa","n"], "syl": ["maan"], "pic": "maan", "art": "de", "theme": ["natuur"], "group": 2, "rhyme": "aan" }
// sentences.json
{ "id": "s001", "t": "De kat zit op de mat.", "group": 4, "pic": "kat", "wrongPics": ["hond","vis"] }
// books/<id>.json
{ "id": "...", "title": "...", "group": 3, "cover": "kat", "pages": [ { "t": "...", "pics": ["kat","mat"], "scene": "bos" } ],
  "questions": [ { "q": "...", "right": "kat", "wrong": ["hond","vis"] } ] }
// songs/<id>.json
{ "id": "...", "title": "...", "bpm": 90, "beats": 4, "level": 1, "key": "C", "source": "traditional",
  "notes": [ { "m": 60, "d": 1, "l": "Va-" } ] }
```
`group` = the lowest letter group (0 = Start) in which every grapheme is known. `w` is the spelling, `g` joined gives `w`.
`pic` is a file in `public/assets/img`. Sight words allowed everywhere: de, het, een, en, is, ik, in, op, van, zij, hij, wij, je.

## Native bridge (`window.RegenboogNative`, all strings are JSON)

`appInfo()`; `speak(text)`, `stopSpeak()`; `checkUpdate()`, `downloadUpdate()`, `installUpdate()`; `requestMic()`; `saveFile(name, base64)`,
`openFile()`; `keepAwake(bool)`; `haptic(ms)`. Results arrive as `window.dispatchEvent(new CustomEvent('native', {detail:{type, ...}}))`
with types `update` (`state`: none | available | downloading | ready | error, `progress`, `versionName`, `notes`), `mic`, `file`, `saved`, `back`,
`pause`, `resume`.

## Look

Storybook rainbow: warm sky, rounded shapes, soft shadows, big pictures. Fonts: Andika for anything she reads (its a and g look like
school letters), Fredoka for titles and buttons. Tokens in `ui/tokens.css`. Touch targets at least 72x72 CSS px in games.
