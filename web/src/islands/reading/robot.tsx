import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/audio';
import { env, wait } from '@/core/env';
import { getProgress } from '@/core/progress';
import { makeOptions, pickDistractors } from '@/core/variety';
import type { GameDef, GameProps, ProgressView } from '@/core/types';
import { ChoiceGrid, GameFrame, PictureCard, useRound } from '@/ui';
import type { ChoiceOption, MakeCtx, RoundApi, RoundItem } from '@/ui';
import { altClash, chooseWord, line, onResetCache, pictured, related } from './data';
import type { RW } from './data';
import './reading.css';

/** reading.robot: the robot says a word in sounds (no letters at all), the child picks the picture. Later: how many sounds? */
export type OQ =
  | { form: 'pick'; w: RW; options: ChoiceOption[]; ask: string }
  | { form: 'count'; w: RW; options: ChoiceOption[]; ask: string };

const NOCOUNT = ['nk', 'sch', 'x', 'c', 'q', 'y'];
let robotCache: RW[] | null = null;
onResetCache(() => { robotCache = null; });
/** words a robot can sound out cleanly: one syllable, regular, no double letters, no odd graphemes */
export function robotWords(): RW[] {
  if (!robotCache) {
    robotCache = pictured().filter((w) => !w.irr && w.syl.length === 1 && w.g.length >= 2 && w.g.length <= 6 && !w.g.some((g) => NOCOUNT.indexOf(g) >= 0) && w.g.every((g, i) => i === 0 || g !== w.g[i - 1]));
  }
  return robotCache;
}

export function makeRobot(p: ProgressView, ctx: MakeCtx): RoundItem<OQ> {
  const all = robotWords();
  const maxLen = ctx.level <= 1 ? 4 : ctx.level === 2 ? 5 : 6;
  let pool = all.filter((w) => w.g.length <= maxLen);
  if (ctx.level <= 1) pool = pool.filter((w) => w.g.length >= 3 || pool.length < 6);
  if (pool.length < 4) pool = all;
  const count = ctx.level >= 3 && ctx.rng.chance(0.45);
  const w = chooseWord(ctx, p, pool, count ? 'robot.count' : 'robot.pick', 'hear');
  const item = 'phon:blend';
  if (count) {
    const n = w.g.length;
    const nums = [n];
    for (const d of ctx.rng.shuffle([-1, 1, 2, -2])) { const m = n + d; if (m >= 2 && m <= 7 && nums.length < 3) nums.push(m); }
    const opts = makeOptions(n, nums.slice(1), ctx.rng, (x) => String(x));
    return { item, skill: 'hear', q: { form: 'count', w, ask: line(ctx, 'reading.robot.count'), options: opts.map((o) => ({ key: o.key, right: o.right, text: String(o.value), say: 'n/' + o.value })) }, say: [] };
  }
  const n = ctx.level <= 1 ? 3 : 4;
  const strat = ctx.level <= 1 ? 'random' : 'sound';
  const wrong = pickDistractors(w, pictured(), n - 1, strat, ctx.rng, { filter: (c) => !altClash(w, c) && !related(c.w, w.w) });
  const opts = makeOptions(w, wrong, ctx.rng, (x) => x.w);
  return { item, skill: 'hear', q: { form: 'pick', w, ask: line(ctx, 'reading.robot.ask'), options: opts.map((o) => ({ key: o.key, right: o.right, pic: o.value.pic, say: 'w/' + o.value.w })) }, say: [] };
}

function RobotArt(p: { n: number; lamp: number; talking: boolean }) {
  const lamps = [];
  const w = 120 / Math.max(p.n, 1);
  for (let i = 0; i < p.n; i++) lamps.push(<circle key={i} cx={40 + w * i + w / 2} cy="150" r={Math.min(9, w / 2 - 2)} class={'rd-lamp' + (p.lamp === i ? ' is-on' : p.lamp > i ? ' is-past' : '')} />);
  return (
    <svg viewBox="0 0 200 230" class={'rd-robot' + (p.talking ? ' is-talk' : '')} aria-hidden="true">
      <ellipse cx="100" cy="222" rx="64" ry="8" fill="#5238d6" opacity=".15" />
      <g class="rd-robot-ant"><path d="M100 30V12" stroke="#5238d6" stroke-width="5" stroke-linecap="round" /><circle cx="100" cy="10" r="8" fill="#ff6fa8" class="rd-ant-ball" /></g>
      <rect x="44" y="30" width="112" height="78" rx="22" fill="#cfe9ff" stroke="#35b8ff" stroke-width="5" />
      <circle cx="76" cy="62" r="14" fill="#fff" stroke="#35b8ff" stroke-width="4" /><circle cx="124" cy="62" r="14" fill="#fff" stroke="#35b8ff" stroke-width="4" />
      <circle cx="76" cy="62" r="6" fill="#3a2a6a" class="rd-robot-eye" /><circle cx="124" cy="62" r="6" fill="#3a2a6a" class="rd-robot-eye" />
      <rect x="76" y="86" width="48" height="12" rx="6" fill="#3a2a6a" class="rd-robot-mouth" />
      <rect x="30" y="116" width="140" height="82" rx="20" fill="#9fd4ff" stroke="#35b8ff" stroke-width="5" />
      <rect x="40" y="130" width="120" height="40" rx="12" fill="#3a2a6a" />
      {lamps}
      <rect x="14" y="128" width="16" height="48" rx="8" fill="#35b8ff" /><rect x="170" y="128" width="16" height="48" rx="8" fill="#35b8ff" />
      <rect x="56" y="198" width="22" height="20" rx="8" fill="#5238d6" /><rect x="122" y="198" width="22" height="20" rx="8" fill="#5238d6" />
    </svg>
  );
}

function RobotBoard(p: { round: RoundApi<OQ>; q: OQ; first: boolean }) {
  const { round, q } = p;
  const sounds = q.w.g;
  const [lamp, setLamp] = useState(-1);
  const run = useRef(0);
  const alive = useRef(true);
  const phaseRef = useRef(round.phase);
  phaseRef.current = round.phase;
  const say = async (withAsk: boolean): Promise<void> => {
    const my = ++run.current;
    const stop = (): boolean => !alive.current || my !== run.current || phaseRef.current === 'success' || phaseRef.current === 'done';
    if (withAsk) {
      const ids = p.first ? ['v/reading.robot.intro', q.ask] : [q.ask];
      if (q.form === 'count') ids.push('w/' + q.w.w);
      await audio.playAll(ids);
      if (stop()) return;
    }
    if (q.form === 'count') { return; }
    await wait(env.fast ? 2 : 250);
    for (let i = 0; i < sounds.length; i++) {
      if (stop()) return;
      setLamp(i);
      await audio.play('ph/' + sounds[i]);
      if (stop()) return;
      if (!env.fast) await wait(140);
    }
    if (!stop()) setLamp(-1);
  };
  const sayRef = useRef(say);
  sayRef.current = say;
  useEffect(() => { alive.current = true; void sayRef.current(true); return () => { alive.current = false; run.current++; }; }, []);
  useEffect(() => {
    if (round.phase === 'success' || round.phase === 'done') { run.current++; setLamp(-1); }
  }, [round.phase]);
  // after a miss the coach speaks first, then the robot repeats
  const m = useRef(round.misses);
  useEffect(() => {
    if (round.misses > m.current) { void wait(env.fast ? 2 : 2500).then(() => { if (alive.current && phaseRef.current !== 'success' && phaseRef.current !== 'done') void sayRef.current(true); }); }
    m.current = round.misses;
  }, [round.misses]);
  const robotTap = (): void => {
    if (phaseRef.current === 'success' || phaseRef.current === 'done') return;
    void sayRef.current(false);
    if (q.form === 'count') void audio.play('w/' + q.w.w);
  };
  return (
    <div class="rd-robot-game">
      <button type="button" class="rd-robot-btn" aria-label="Robot" data-testid="robot" onClick={robotTap}>
        <RobotArt n={sounds.length} lamp={lamp} talking={lamp >= 0} />
      </button>
      <div class="rd-robot-main">
        {q.form === 'count' ? <div class="rd-target"><PictureCard pic={q.w.pic} size="m" onTap={() => { void audio.play('w/' + q.w.w); }} /></div> : null}
        <ChoiceGrid round={round as RoundApi<unknown>} options={q.options} colour="blue" size="m" />
      </div>
    </div>
  );
}

function Robot(props: GameProps) {
  const round = useRound<OQ>({
    gameId: 'reading.robot', rounds: props.rounds, level: props.level, focusItems: props.focusItems, onDone: props.onDone, onExit: props.onExit,
    make: (ctx) => makeRobot(getProgress(), ctx),
  });
  // the replay button repeats the whole thing, robot included
  const frameRound = { ...round, replay: () => { const b = document.querySelector('[data-testid="robot"]') as HTMLElement | null; if (b) b.click(); } } as RoundApi<unknown>;
  return (
    <GameFrame round={frameRound} title="Robot" theme="rb-bg-reading">
      <RobotBoard round={round} q={round.q} first={round.index === 0} />
    </GameFrame>
  );
}

export const robot: GameDef = {
  id: 'reading.robot',
  island: 'reading',
  title: 'Robot',
  icon: 'robot',
  levels: 3,
  isOpen: () => true,
  itemsFor: () => ['phon:blend'],
  Component: Robot,
};
