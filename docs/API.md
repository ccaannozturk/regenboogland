# Island builder guide (web API)

Everything a game needs is in four folders: `@/core`, `@/audio`, `@/ui`, `@/native` (`@` = `web/src`) plus `@content/...` for JSON.
Island code never imports from another island. The reference game is `web/src/islands/letters/soundhunt.tsx`: read it first (about 90 lines).
Binding rules: `docs/PLAN.md` section 2 and 3 (Chrome 80, no forbidden CSS, learning rules). Contract: `docs/ARCHITECTURE.md`.

## 1. What you write

One file per game in `web/src/islands/<island>/`, one css file for the island with **prefixed classes** (`lt-` letters, `wr-` writing,
`rd-` reading, `mu-` music, `nu-` numbers, `wo-` words), and `index.ts`:

```ts
import type { GameDef } from '@/core/types';
import { soundhunt } from './soundhunt';          // keep it in letters
export const games: GameDef[] = [soundhunt];
```
`islands/registry.ts` already imports the six `index.ts` files. Nothing else to wire. Import your css in the game file (`import './letters.css'`).

### GameDef and GameProps (exactly as in ARCHITECTURE.md)
```ts
interface GameDef { id; island; title; icon; levels; isOpen(p: ProgressView): boolean; itemsFor(p): string[]; Component }
interface GameProps { level; focusItems?; rounds; onExit(); onDone(r: { stars; items }) }
```
`icon` is a picture id (a file in `public/assets/img`). `itemsFor(p)` lists mastery item ids the game can practise now (the daily trip uses
it for "new" and "review" stops): return `[]` if nothing; never throw.

## 2. The game skeleton

```tsx
function MyGame(props: GameProps) {
  const p = getProgress();                       // live view on progress
  const round = useRound<Q>({
    gameId: 'letters.mygame', rounds: props.rounds, level: props.level, focusItems: props.focusItems,
    onDone: props.onDone, onExit: props.onExit,
    intro: ['v/letters.mygame.intro'],           // optional, spoken before the first question
    make: (ctx) => ({ item: 'gr:m', skill: 'hear', q: { ...your data... }, say: ['v/letters.mygame.ask', 'ph/m'] }),
  });
  return (
    <GameFrame round={round} title="Mijn spel" theme="rb-bg-letters">
      ...your question UI, e.g. <ChoiceGrid round={round} options={round.q.options} />
    </GameFrame>
  );
}
```
`make` is called once per question, in order. Build the question there (random choices included, using `ctx.rng`). Do not call `Math.random()`.

## 3. Hooks and helpers

### `useRound<Q>(opts): RoundApi<Q>` (`@/ui`)
Item flow (rule 3): ask -> first miss: soft sound, "luister nog eens", the instruction plays again (phase `nudge`, then `ask`) -> second miss:
the right answer glows and must be tapped (phase `reveal`) -> right: cheer, next item. Every item ends in success. No lives, no timers.
Result per item (mastery): first try = `ok`; second try = `ok + hinted`; revealed = `!ok + hinted`.
The frame saves everything when the last item is done (mastery, stars, level, time, stickers, rainbow). **Games never write to the store.**

`opts`: `gameId, rounds, level, focusItems?, onDone, onExit?, make(ctx), intro?`.
`ctx` (MakeCtx): `rng`, `level`, `index`, `total`, `taken` (earlier questions), `focus(i?)` (the item the daily trip asked for at this index, or undefined),
`fresh(candidates, form, id)` (see Variety).
Return of `make`: `{ item, skill, q, say?, rightKey? }`:
- `item`/`skill`: mastery ids (`gr:m`/`hear`, `word:kat`/`read` ...). One item per question.
- `q`: your own data for rendering.
- `say`: audio ids spoken at the start and by the replay button: instruction first, then the sound/word. Rule 1: ear first. Without `say` nothing is spoken.
- `rightKey`: key of the right answer (only needed for custom answer elements; `ChoiceGrid` sets it for you).

`RoundApi`: `index total cur q phase misses wrongKeys results summary locked glowing(key) answer(ok, key?) replay() exit() mood`.
- `phase`: `'ask' | 'nudge' | 'reveal' | 'success' | 'done'`.
- `answer(ok, key?)`: report one attempt for a **custom** interaction (tracing, dragging, rhythm...). Returns `'success' | 'nudge' | 'reveal' | 'ignored'`.
  Call `answer(true)` when the child got it right, `answer(false)` when not. Ignored while `locked` (animations running).
- `glowing(key)`: true for the right option in phase `reveal`; style it with the class `is-glow`.
- `locked`: ignore taps when true.

### `<GameFrame round title? theme? noReplay?>` (`@/ui`)
Exit button top-left (hardware back does the same), progress stars, replay-instruction button top-right (always there), Sparky bottom-left,
end-of-round celebration with stars and a "Verder" button that calls `onDone`. Themes: `rb-bg-letters|writing|reading|music|numbers|words`.
The content area is `left/right 1.6u, top 1.5u, bottom .25u`, a flex column centred. **No scrolling.** Keep interactive things out of the header (1.5u)
and of the bottom-left corner (Sparky, 1.6u).

### `<ChoiceGrid round options size? showLabels? colour? onPick?>`
2..6 options, pictures (`pic`) or text tiles (`text`). Option: `{ key, right, pic?, text?, say? }`. It judges taps through the round, dims wrong ones,
makes the right one glow after the second miss, and sets `data-answer="right|wrong"` (the automatic player uses it). `say` is an audio id played on tap
(e.g. `w/kat`). Sizes are chosen from the count: 2 -> xl, 3 -> l, 4 -> m, 5-6 -> s (two rows). Pictures with labels need `showLabels`.

### Other components (`@/ui`)
`BigButton {kind: primary|secondary|green|pink|ghost|round, size: s|m|l, label (aria, required for icon-only), onClick, testid}` ·
`PictureCard {pic, label?, onTap, answer?, state: idle|glow|dim|right|wrong, size}` · `Tile {text|children, onTap, answer?, state, size, colour}` ·
`Pic {id}` (a picture; a soft "?" and an entry in `window.__missingAssets` when the file is missing) · `ProgressPips` · `Dialog {title, onClose}` ·
`Celebration {variant?: 10 kinds | 'random', big?, onEnd?}` (canvas, honours reduced motion) · `Sparky {mood: idle|happy|think|cheer|sleep, outfit?, colour?}`.
Every answer element you make yourself must carry `data-answer="right|wrong"` and be at least `var(--touch)` (72 px at 960x600).

### Core (`@/core`)
- `getProgress(): ProgressView` (`@/core/progress`): `graphemes()`, `isGraphemeOpen(g)`, `canUseWord(w)`, `openGroup`, `box(item, skill)`, `bestBox(item)`,
  `seen(item, skill?)`, `isKnown(item, skill?)`, `due(items, skill?)` (overdue first), `unseen(items, skill?)`, `levelOf(gameId)`, `plays(gameId)`, `stars`, `name`, `openAll`.
- `content` (`@/core/content`): `words() sentences() books() songs() voiceLines() curriculum() word(w) file('strokes.json')`. All safe when a file is missing (empty arrays).
- Lexicon (`@/core/lexicon`): `usableWords(p)` (only words whose graphemes are open: rule 2), `wordsStartingWith(g,p)`, `wordsContaining`, `wordsEndingWith`, `wordsFor(g,p)`,
  `wordsOfTheme(t)`, `themes()`, `wordItem(w)` = `'word:'+w`, `grItem(g)` = `'gr:'+g`.
- Variety (`@/core/variety`), rule 4:
  - `pickFresh(cands, form, id, rng)`: a candidate not used in this *form* this session (least used wins when all were). Use `ctx.fresh` inside `make`.
  - `pickDistractors(target: Word, pool, n, strategy, rng, {exclude?, filter?})`: strategies `sound | look | theme | random`; falls back sensibly; never returns a word with the
    same picture, the same word, or the same sound as the target or another pick (ei/ij, au/ou, ch/g, c/k/q).
  - `pickGraphemeDistractors(target, pool, n, strategy, rng, hearTask)`: for letter tasks; `look` uses the look-alike pairs (b/d, p/q, m/n ...).
  - `strategyForLevel(level, rng)`, `makeOptions(right, wrongs, rng, key)` (shuffled `{key, value, right}`), `nonRepeating(items, rng)`, `soundKey(g)`, `soundAlike(a,b)`, `conflicts(w1,w2)`.
- `rng()` shared seedable rng; `makeRng(seed)` for your own. Methods `next int range pick shuffle chance`.
- `wait(ms)` from `@/core/env`: use it instead of `setTimeout` in game flow (it shrinks to 12 ms in test mode).
- Types: `Word Sentence Book Song GameDef GameProps ItemResult ProgressView ...` in `@/core/types`.

### Audio (`@/audio`)
```ts
import { audio } from '@/audio';
audio.play('w/kat')                    // Promise, resolves when it ends or is stopped; never rejects
audio.playAll(['v/x.ask', 'ph/m', '@name'])   // one after the other; '@name' = the child's name (recorded or spoken)
audio.stop(); audio.prefetch(['w/kat']); audio.fx('pop'|'success'|'nudge'|'fanfare'|'star'|'tap'|'whoosh'|'page')
```
Priority: parent recording -> bundled `assets/audio/<id>.mp3` -> Dutch system speech (never for `ph/`). A new `play` cancels the previous one, so a tap
always wins. Audio stops by itself when a game closes. Missing clips are listed in `window.__missingAudio`.
Piano (`@/audio/piano`): `piano.preload()` when a music game opens, `const n = piano.noteOn(midi, velocity)` in the touch handler (sampled Salamander piano,
pitch-shifted, a soft synth tone while samples load), `n.stop()`, `piano.playNote(midi, seconds)`, `piano.noteName(midi, 'abc'|'doremi')`, `piano.release()` on leaving.

#### Adding voice lines
Add `{ "id": "letters.mygame.ask", "text": "Welk plaatje past hier bij?" }` to `content/voice-lines/<island>.json`; speak it with id `v/letters.mygame.ask`.
Lines must not contain the child's name (use `'@name'` in a `playAll`). `tools/voice.py` makes the mp3. Until it exists the line is spoken by system speech.
Core lines `v/coach.nudge|reveal|cheer1-6|done|listen` exist already (content/voice-lines/core.json).

### Native (`@/native/bridge`)
`appInfo() speak() haptic(ms) keepAwake(bool) requestMic() saveFile() openFile() onNative(type, fn) pushBack(fn)`. Games rarely need it. Hardware back is handled by the frame.

## 4. CSS rules
- Chrome 80: no `gap` in flexbox (use margins or grid), no `inset`, `aspect-ratio`, `:has`, container queries, `dvh`, nesting, `color-mix`.
- Sizes in `calc(var(--u) * n)`; `--u` is min(width/16, height/10) (60 px at 960x600, 80 px at 1280x800). Touch target `var(--touch)` = 1.2u = 72 px at 960x600.
- Animate only `transform` and `opacity`. No `backdrop-filter`, no big blurs. Keep the DOM small (a few dozen nodes per question).
- Text a child reads: `font-family: var(--f-read)` (Andika). Titles and buttons: `var(--f-title)` (Fredoka). Colours: tokens in `ui/tokens.css`
  (`--purple --pink --yellow --green --blue --orange --ink`), cards white with a soft lower edge: use `.rb-card`, `.rb-tile`, `.rb-btn`.
- Prefix every class of your island (see above). Never style `.rb-*` classes from the island css.
- Everything must fit 960x600 up to 1280x800 without scrolling (also 1006x601).

## 5. Test one game on its own
```
http://localhost:5173/?game=letters.soundhunt&level=1&open=all&seed=1          dev server (npm run dev)
&fast=1      silent, tiny waits (what the e2e tests use)       &mute=1   silent only
&rounds=3    items in the round       &open=all  every letter group open       &seed=N  repeatable questions
```
`npm test` runs unit tests. `npm run e2e` walks every registered game at every level at 960x600 and 1280x800.
One island, about a minute: `npm run e2e -- --grep letters` (add `--grep "letters.*960"` for one size). `E2E_ROUNDS=6` for longer rounds.

The player clicks the first `[data-answer="right"]`; at level 1 it first does a deliberate wrong tap twice to check nudge and glow.
**Games that are not choice-based** (tracing, rhythm, songs, blending, dragging) must register `window.__autoplay = async () => {...}` for the current
question (and remove it on unmount): it solves the question the way a child would, by dispatching real pointer events, and ends with the round's
`answer(true)`. The harness calls it repeatedly until the round is done.

It fails on: console errors, page errors, requests to other origins, failed requests, missing audio (`window.__missingAudio`) or pictures
(`window.__missingAssets`), elements outside the screen, touch targets under 72 px (mark exceptions with `data-small-ok`), a round that does not finish,
progress that is not saved. Until all pictures/audio exist the harness replaces missing files by stand-ins; set `E2E_STRICT=1` to make missing files fail.
