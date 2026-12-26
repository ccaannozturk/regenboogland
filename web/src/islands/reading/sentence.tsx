import { useRef, useState } from 'preact/hooks';
import { audio } from '@/audio';
import { env, wait } from '@/core/env';
import { getProgress } from '@/core/progress';
import { makeOptions } from '@/core/variety';
import { content } from '@/core/content';
import type { GameDef, GameProps, ProgressView, Sentence } from '@/core/types';
import { GameFrame, PictureCard, useRound } from '@/ui';
import type { ChoiceOption, MakeCtx, RoundApi, RoundItem } from '@/ui';
import { groupOpen, line, norm, onResetCache, sayWord, wordClip } from './data';
import { Speaker, tapEl, useAuto, useLater } from './common';
import { playHighlighted, tokensOf } from './speech';
import './reading.css';

/** reading.sentence: read a sentence and pick the picture; later put the words in order. The whole sentence is read aloud after the answer. */
export type SQ =
  | { form: 'pick'; s: Sentence; options: ChoiceOption[] }
  | { form: 'order'; s: Sentence; tiles: { key: string; t: string }[] };

let sentCache: { key: string; list: Sentence[] } | null = null;
onResetCache(() => { sentCache = null; });
export function openSentences(p: ProgressView): Sentence[] {
  const key = (p.openAll ? 'all' : 'g' + p.openGroup);
  if (sentCache && sentCache.key === key) return sentCache.list;
  const list = content.sentences().filter((s) => groupOpen(p, s.group) && s.t && s.pic && (s.wrongPics || []).length >= 1);
  sentCache = { key, list };
  return list;
}
/** Every picture that appears in a sentence (as the right one or as a wrong one), for extra wrong options. */
function allPics(): string[] {
  const out: string[] = [];
  for (const s of content.sentences()) {
    if (s.pic && out.indexOf(s.pic) < 0) out.push(s.pic);
    for (const w of s.wrongPics || []) if (out.indexOf(w) < 0) out.push(w);
  }
  return out;
}

export function makeSentence(p: ProgressView, ctx: MakeCtx): RoundItem<SQ> {
  let all = openSentences(p);
  if (!all.length) all = content.sentences().filter((s) => s.pic && (s.wrongPics || []).length).slice(0, 20);
  const count = (s: Sentence): number => s.t.split(/\s+/).length;
  const order = ctx.level >= 3 && ctx.rng.chance(ctx.level >= 4 ? 0.65 : 0.8);
  let cands = all;
  if (order) { const c = all.filter((s) => count(s) >= 3 && count(s) <= (ctx.level >= 4 ? 8 : 6)); if (c.length >= 3) cands = c; }
  else if (ctx.level <= 1) { const c = all.filter((s) => count(s) <= 5); if (c.length >= 3) cands = c; }
  const focus = ctx.focus();
  let s: Sentence | undefined;
  if (focus && focus.indexOf('word:') === 0) s = cands.find((x) => x.pic === focus.slice(5));
  if (!s) {
    // every second question new sentences before due ones, on the others due before new
    const items = cands.map((x) => 'word:' + x.pic);
    const due = p.due(items, 'read');
    const un = p.unseen(items, 'read');
    const withIds = (ids: string[]): Sentence[] => ids.length ? cands.filter((x) => ids.indexOf('word:' + x.pic) >= 0) : [];
    const freshFirst = ctx.index % 2 === 1;
    let sub = freshFirst ? withIds(un) : withIds(due);
    if (!sub.length) sub = freshFirst ? withIds(due) : withIds(un);
    if (!sub.length) sub = cands;
    s = ctx.fresh(sub, order ? 'sentence.order' : 'sentence.pick', (x) => x.id);
  }
  const item = 'word:' + s.pic;
  if (order) {
    const toks = tokensOf(s.t);
    let tiles = toks.map((k, i) => ({ key: 't' + i, t: k.t }));
    // never offer the sentence already in the right order
    for (let tries = 0; tries < 6; tries++) {
      const sh = ctx.rng.shuffle(tiles);
      tiles = sh;
      if (sh.some((x, i) => x.t !== toks[i].t)) break;
    }
    return { item, skill: 'read', q: { form: 'order', s, tiles }, say: [line(ctx, 'reading.sentence.order')] };
  }
  const n = ctx.level <= 1 ? 2 : ctx.level === 2 ? 3 : 4;
  const pic = s.pic || '';
  // a picture whose name is (part of) a word in the sentence is not a wrong option
  const named = norm(s.t);
  const usable = (x: string): boolean => x !== pic && named.indexOf(x) < 0;
  let wrongs = ctx.rng.shuffle(s.wrongPics || []).filter(usable);
  if (wrongs.length < n - 1) {
    const extra = ctx.rng.shuffle(allPics()).filter((x) => usable(x) && wrongs.indexOf(x) < 0);
    wrongs = wrongs.concat(extra.slice(0, n - 1 - wrongs.length));
  }
  wrongs = wrongs.slice(0, n - 1);
  const opts = makeOptions(pic, wrongs, ctx.rng, (x) => x);
  return { item, skill: 'read', q: { form: 'pick', s, options: opts.map((o) => ({ key: o.key, right: o.right, pic: o.value })) }, say: [line(ctx, 'reading.sentence.ask')] };
}

/** The sentence with words that light up while it is read aloud, and that can be tapped to hear a single word. */
function SentenceText(p: { text: string; lit: number; onWord?: (w: string) => void; class?: string }) {
  const toks = tokensOf(p.text);
  return (
    <p class={'rd-sent rb-read ' + (p.class || '')} data-testid="sentence">
      {toks.map((k, i) => (
        <span key={i}>
          <button type="button" class={'rd-sw' + (p.lit === i ? ' is-lit' : '')} data-small-ok onClick={() => p.onWord && p.onWord(k.t)}>{k.t}</button>{' '}
        </span>
      ))}
    </p>
  );
}

function Order(p: { round: RoundApi<SQ>; q: Extract<SQ, { form: 'order' }> }) {
  const { round, q } = p;
  const toks = tokensOf(q.s.t);
  const [placed, setPlaced] = useState<string[]>([]);
  const [lit, setLit] = useState(-1);
  const { alive, later } = useLater();
  const need = toks[placed.length];
  const tap = (tile: { key: string; t: string }): void => {
    if (round.locked || placed.indexOf(tile.key) >= 0 || !need) return;
    if (tile.t === need.t) {
      void sayWord(tile.t);
      const np = placed.concat([tile.key]);
      setPlaced(np);
      audio.fx('pop');
      if (np.length === toks.length) {
        later(() => {
          void playHighlighted('s/' + q.s.id, q.s.t, (i) => setLit(i), () => !alive()).then(() => { if (alive()) round.answer(true); });
        }, 300);
      }
    } else {
      const clip = wordClip(tile.t);
      if (clip) round.answer(false, tile.key, clip);
      else { void sayWord(tile.t); round.answer(false, tile.key); }
    }
  };
  const glowKey = round.phase === 'reveal' && need ? (q.tiles.find((x) => placed.indexOf(x.key) < 0 && x.t === need.t) || { key: '' }).key : '';
  const auto = async (): Promise<void> => {
    for (let k = 0; k < toks.length; k++) {
      const tiles = Array.from(document.querySelectorAll('.rd-tile:not([disabled])'));
      const el = tiles.find((e) => e.textContent === toks[k].t);
      if (el) tapEl(el);
      await wait(env.fast ? 6 : 450);
    }
    await wait(env.fast ? 30 : 100);
  };
  useAuto(auto);
  return (
    <div class="rd-order">
      <div class="rd-order-slots">
        {toks.map((k, i) => {
          const tile = placed[i] ? q.tiles.find((x) => x.key === placed[i]) : undefined;
          return <span key={i} class={'rd-slot rb-read' + (tile ? ' is-full' : i === placed.length ? ' is-next' : '') + (lit === i ? ' is-lit' : '')}>{tile ? tile.t : ''}</span>;
        })}
      </div>
      <div class="rd-order-tiles">
        {q.tiles.map((t) => (
          <button key={t.key} type="button" class={'rd-tile rb-read' + (glowKey === t.key ? ' is-glow' : '') + (round.wrongKeys.indexOf(t.key) >= 0 && t.t !== (need && need.t) ? ' is-dim' : '')}
            data-answer={need && t.t === need.t ? 'right' : 'wrong'}
            disabled={placed.indexOf(t.key) >= 0} onClick={() => tap(t)}>{t.t}</button>
        ))}
      </div>
    </div>
  );
}

function Pick(p: { round: RoundApi<SQ>; q: Extract<SQ, { form: 'pick' }> }) {
  const { round, q } = p;
  const [lit, setLit] = useState(-1);
  const [done, setDone] = useState(false);
  const doneRef = useRef(false);
  const { alive } = useLater();
  const rk = q.options.find((o) => o.right);
  if (rk && round.rightKey !== rk.key) round.setRightKey(rk.key);
  const pick = (o: ChoiceOption): void => {
    if (round.locked || doneRef.current) return;
    if (!o.right) { round.answer(false, o.key); return; }
    // right: the whole sentence is read aloud first, then the round goes on
    doneRef.current = true;
    round.setRightKey(o.key);
    setDone(true);
    void playHighlighted('s/' + q.s.id, q.s.t, (i) => setLit(i), () => !alive()).then(() => { if (alive()) round.answer(true, o.key); });
  };
  return (
    <div class="rd-sentpick">
      <div class="rd-sent-top">
        <SentenceText text={q.s.t} lit={lit} onWord={(w) => { if (!doneRef.current) void sayWord(w); }} />
        <Speaker onTap={() => { if (!doneRef.current) void audio.play('s/' + q.s.id); }} label="Lees de zin voor" />
      </div>
      <div class="rb-choices cols-4 rd-sent-opts">
        {q.options.map((o) => {
          const wrong = round.wrongKeys.indexOf(o.key) >= 0 && !o.right;
          return <PictureCard key={o.key} pic={o.pic || ''} size={q.options.length > 3 ? 's' : 'm'} answer={o.right ? 'right' : 'wrong'}
            state={round.glowing(o.key) ? 'glow' : done && o.right ? 'right' : wrong ? 'dim' : 'idle'} onTap={() => pick(o)} />;
        })}
      </div>
    </div>
  );
}

function Sentences(props: GameProps) {
  const round = useRound<SQ>({
    gameId: 'reading.sentence', rounds: props.rounds, level: props.level, focusItems: props.focusItems, onDone: props.onDone, onExit: props.onExit,
    intro: ['v/reading.sentence.intro'],
    make: (ctx) => makeSentence(getProgress(), ctx),
  });
  const q = round.q;
  return (
    <GameFrame round={round as RoundApi<unknown>} title="Zinnen" theme="rb-bg-reading">
      {q.form === 'pick' ? <Pick key={round.index} round={round} q={q} /> : <Order key={round.index} round={round} q={q} />}
    </GameFrame>
  );
}

export const sentence: GameDef = {
  id: 'reading.sentence',
  island: 'reading',
  title: 'Zinnen lezen',
  icon: 'schrift',
  levels: 4,
  isOpen: (p) => openSentences(p).length >= 6,
  itemsFor: (p) => openSentences(p).map((s) => 'word:' + s.pic),
  Component: Sentences,
};
