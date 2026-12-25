import { audio } from '@/audio';
import { content } from '@/core/content';
import { getProgress } from '@/core/progress';
import { makeOptions } from '@/core/variety';
import type { GameDef, GameProps, ProgressView } from '@/core/types';
import { GameFrame, useRound } from '@/ui';
import type { MakeCtx, RoundApi, RoundItem } from '@/ui';
import { chooseWord, line, onResetCache, openView, pickText, readableV, textWords } from './data';
import type { RW } from './data';
import './reading.css';

/** reading.flash: sight words and known words drift by on clouds; catch the one you hear. */
export interface FQ2 { w: RW; clouds: { key: string; w: RW; right: boolean }[] }

let sightCache: RW[] | null = null;
const cloudCache = new Map<string, RW[]>();
onResetCache(() => { sightCache = null; cloudCache.clear(); });

export function sightWords(): RW[] {
  if (!sightCache) { const s = new Set(content.curriculum().sight || []); sightCache = textWords().filter((w) => s.has(w.w)); }
  return sightCache;
}
/** words that may sit on a cloud: sight words always, other words when their letters are open and the spelling is regular */
export function cloudWords(p: ProgressView): RW[] {
  const v = openView(p);
  const key = p.openAll ? 'all' : Array.from(v.open).join(',');
  const hit = cloudCache.get(key);
  if (hit) return hit;
  const seen = new Set<string>();
  const out = textWords().filter((w) => {
    if (seen.has(w.w) || w.w.length > 8 || /[ -]/.test(w.w)) return false;
    if (!(v.sight.has(w.w) || (w.sight && !w.irr && w.g.every((g) => v.open.has(g))) || readableV(v, w))) return false;
    seen.add(w.w);
    return true;
  });
  if (cloudCache.size >= 24) cloudCache.clear();
  cloudCache.set(key, out);
  return out;
}

export function makeFlash(p: ProgressView, ctx: MakeCtx): RoundItem<FQ2> {
  const sight = sightWords();
  const all = cloudWords(p);
  const targets = ctx.level <= 1 ? sight : ctx.level === 2 ? sight.concat(all.filter((w) => !w.sight)) : all;
  const w = chooseWord(ctx, p, targets.length ? targets : all, 'flash.word', 'read');
  const n = ctx.level <= 1 ? 3 : ctx.level === 2 ? 4 : 5;
  const pool = ctx.level <= 1 ? sight : all;
  const strat = ctx.level <= 1 ? 'random' : ctx.level === 2 ? ctx.rng.pick(['random', 'look'] as const) : 'look';
  const wrong = pickText(w, pool, n - 1, strat, ctx.rng, (c) => c.w.length <= 8);
  const opts = makeOptions(w, wrong, ctx.rng, (x) => x.w);
  return {
    item: 'word:' + w.w, skill: 'read',
    q: { w, clouds: opts.map((o) => ({ key: o.key, w: o.value, right: o.right })) },
    say: [line(ctx, 'reading.flash.ask'), 'w/' + w.w],
  };
}

function CloudArt() {
  return (
    <svg viewBox="0 0 240 140" class="rd-cloud-art" aria-hidden="true" preserveAspectRatio="none">
      <path d="M52 118c-26 0-42-14-42-32s14-31 34-33c2-22 20-38 44-38 19 0 34 9 42 24 5-3 11-5 18-5 22 0 38 17 38 37v1c20 2 34 14 34 29 0 17-17 27-38 27z" fill="#fff" />
      <path d="M52 118c-26 0-42-14-42-32 0-5 2-10 5-14 6 24 30 36 58 36h104c20 0 30-8 34-17 5 28-14 27-36 27z" fill="#dfe9ff" opacity=".8" />
    </svg>
  );
}

function Flash(props: GameProps) {
  const round = useRound<FQ2>({
    gameId: 'reading.flash', rounds: props.rounds, level: props.level, focusItems: props.focusItems, onDone: props.onDone, onExit: props.onExit,
    intro: ['v/reading.flash.intro'],
    make: (ctx) => makeFlash(getProgress(), ctx),
  });
  const q = round.q;
  const rk = q.clouds.find((c) => c.right);
  if (rk && round.rightKey !== rk.key) round.setRightKey(rk.key);
  return (
    <GameFrame round={round as RoundApi<unknown>} title="Wolkenvangen" theme="rb-bg-reading">
      <div class={'rd-sky n-' + q.clouds.length}>
        {q.clouds.map((c, i) => {
          const wrong = round.wrongKeys.indexOf(c.key) >= 0 && !c.right;
          const state = round.glowing(c.key) ? 'glow' : round.phase === 'success' && c.right ? 'pop' : wrong ? 'dim' : 'idle';
          return (
            <button key={c.key} type="button" class={'rd-cloud is-' + state + ' d' + (i % 4)} data-answer={c.right ? 'right' : 'wrong'} disabled={state === 'dim'}
              onClick={() => { if (round.locked) return; round.answer(c.right, c.key); if (c.right) void audio.play('w/' + c.w.w); }}>
              <CloudArt />
              <span class="rd-cloud-word rb-read" style={{ fontSize: 'calc(var(--u) * ' + (c.w.w.length <= 3 ? 1.05 : c.w.w.length <= 5 ? 0.9 : c.w.w.length <= 6 ? 0.78 : 0.64) + ')' }}>{c.w.w}</span>
              {state === 'pop' ? <span class="rd-sparks"><i /><i /><i /><i /><i /><i /></span> : null}
            </button>
          );
        })}
      </div>
    </GameFrame>
  );
}

export const flash: GameDef = {
  id: 'reading.flash',
  island: 'reading',
  title: 'Wolkenvangen',
  icon: 'wolk',
  levels: 3,
  isOpen: () => true,
  itemsFor: (p) => cloudWords(p).map((w) => 'word:' + w.w),
  Component: Flash,
};
