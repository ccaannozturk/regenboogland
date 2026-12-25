import { useRef, useState } from 'preact/hooks';
import { audio } from '@/audio';
import { wait } from '@/core/env';
import { wordItem } from '@/core/lexicon';
import { getProgress } from '@/core/progress';
import type { GameDef, GameProps, Word } from '@/core/types';
import { GameFrame, Pic, useRound } from '@/ui';
import type { RoundApi } from '@/ui';
import { allWordItems, genExplore } from './gen';
import type { ExploreQ } from './gen';
import { articleSay, useAuto, useLater } from './kit';
import './words.css';

/**
 * words.explore: per theme a scene with 6–8 pictures to tap (hears article + word), a hidden surprise to discover,
 * and ends with 3 quick finds right in the scene.
 */
const ITEM_POS: { x: number; y: number }[] = [
  { x: 0.8, y: 1.7 }, { x: 3.25, y: 1.55 }, { x: 5.7, y: 1.75 }, { x: 8.15, y: 1.55 },
  { x: 0.5, y: 4.15 }, { x: 2.95, y: 4.35 }, { x: 5.4, y: 4.1 }, { x: 7.85, y: 4.3 },
];
const SURP_POS: { x: number; y: number }[] = [
  { x: 10.65, y: 2.0 }, { x: 10.55, y: 4.65 }, { x: 10.8, y: 3.3 }, { x: 10.4, y: 5.9 },
];

function SurpriseSvg({ open, kind }: { open: boolean; kind: ExploreQ['surpriseKind'] }) {
  if (open) {
    return (
      <svg viewBox="0 0 24 24">
        <path d="M12 2.5l2.7 5.8 6.3.8-4.6 4.4 1.1 6.3L12 16.8l-5.5 3 1.1-6.3L3 9.1l6.3-.8z" fill="#ff5ca8" stroke="#fff" stroke-width="1.2" />
      </svg>
    );
  }
  if (kind === 'gift') {
    return (
      <svg viewBox="0 0 24 24">
        <rect x="4" y="10" width="16" height="10" rx="2" fill="#ff6fa8" />
        <rect x="3" y="7" width="18" height="4" rx="1.5" fill="#ff8fb8" />
        <rect x="10.5" y="7" width="3" height="13" fill="#ffd23f" />
        <path d="M12 7c-2-3-5-2-5 0h5zm0 0c2-3 5-2 5 0h-5z" fill="#ffd23f" />
      </svg>
    );
  }
  if (kind === 'egg') {
    return (
      <svg viewBox="0 0 24 24">
        <ellipse cx="12" cy="13" rx="7" ry="8.5" fill="#fff5d6" stroke="#ff9a3c" stroke-width="1.6" />
        <circle cx="9.5" cy="11" r="1.5" fill="#ff6fa8" />
        <circle cx="14.5" cy="14" r="1.8" fill="#35b8ff" />
        <circle cx="11" cy="17" r="1.3" fill="#3ed598" />
      </svg>
    );
  }
  if (kind === 'cloud') {
    return (
      <svg viewBox="0 0 24 24">
        <path d="M7 18h10a4 4 0 0 0 .8-7.9A5.5 5.5 0 0 0 7.2 9 3.8 3.8 0 0 0 7 18z" fill="#ffffff" stroke="#7ac7ff" stroke-width="1.4" />
        <circle cx="10" cy="13" r="1" fill="#3a2a6a" />
        <circle cx="14.5" cy="13" r="1" fill="#3a2a6a" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24">
      <circle cx="12" cy="14" r="6" fill="#3ed598" />
      <circle cx="7.5" cy="14" r="4.5" fill="#2cc487" />
      <circle cx="16.5" cy="14" r="4.5" fill="#2cc487" />
      <circle cx="12" cy="9.5" r="4.5" fill="#5de3ab" />
      <circle cx="10" cy="12" r="1.2" fill="#ffd23f" />
      <circle cx="14.5" cy="14.5" r="1.2" fill="#ff6fa8" />
    </svg>
  );
}

function ExploreBoard({ round, q }: { round: RoundApi<ExploreQ>; q: ExploreQ }) {
  const [stage, setStage] = useState<'look' | 'find'>('look');
  const [seen, setSeen] = useState<string[]>([]);
  const [surpOpen, setSurpOpen] = useState(false);
  const [findIdx, setFindIdx] = useState(0);
  const [wrongIds, setWrongIds] = useState<string[]>([]);
  const [misses, setMisses] = useState(0);
  const [bounceId, setBounceId] = useState<string | null>(null);
  const seenRef = useRef<string[]>([]);
  const surpRef = useRef(false);
  const stageRef = useRef<'look' | 'find'>('look');
  const findIdxRef = useRef(0);
  const busyRef = useRef(false);
  const doneRef = useRef(false);
  const roundRef = useRef(round);
  roundRef.current = round;
  const root = useRef<HTMLDivElement>(null);
  const { later } = useLater();

  const needSeen = Math.min(4, q.items.length);
  const findTarget: Word | undefined = q.finds[findIdx];

  const startFind = (): void => {
    if (stageRef.current === 'find' || !q.finds.length) return;
    stageRef.current = 'find';
    findIdxRef.current = 0;
    setStage('find');
    setFindIdx(0);
    setWrongIds([]);
    setMisses(0);
    const line = ['v/words.explore.find1'].concat(articleSay(q.finds[0]));
    round.cur.say = line;
    void audio.playAll(line);
  };

  const checkAutoAdvance = (): void => {
    if (stageRef.current === 'look' && seenRef.current.length >= q.items.length && surpRef.current) {
      later(startFind, 800);
    }
  };

  const tapLookItem = (w: Word): void => {
    if (round.locked) return;
    void audio.playAll(articleSay(w));
    setBounceId(w.w);
    later(() => setBounceId((b) => (b === w.w ? null : b)), 420);
    if (seenRef.current.indexOf(w.w) < 0) {
      seenRef.current = seenRef.current.concat(w.w);
      setSeen(seenRef.current);
      checkAutoAdvance();
    }
  };

  const tapSurprise = (): void => {
    if (round.locked) return;
    if (!surpRef.current) {
      surpRef.current = true;
      setSurpOpen(true);
      audio.fx('star');
      void audio.playAll(['v/words.explore.surprise' + ((q.surpriseIdx % 2) + 1)]);
      checkAutoAdvance();
    } else {
      audio.fx('pop');
    }
  };

  const tapFindItem = (w: Word): void => {
    const idx = findIdxRef.current;
    const target = q.finds[idx];
    if (round.locked || busyRef.current || doneRef.current || !target) return;
    if (w.w === target.w) {
      busyRef.current = true;
      audio.fx('pop');
      setBounceId(w.w);
      const next = idx + 1;
      if (next >= q.finds.length) {
        doneRef.current = true;
        round.answer(true);
      } else {
        later(() => {
          findIdxRef.current = next;
          setBounceId(null);
          setWrongIds([]);
          setMisses(0);
          setFindIdx(next);
          busyRef.current = false;
          const line = ['v/words.explore.find' + ((next % 3) + 1)].concat(articleSay(q.finds[next]));
          round.cur.say = line;
          void audio.playAll(line);
        }, 650);
      }
    } else {
      if (wrongIds.indexOf(w.w) < 0) setWrongIds((prev) => prev.concat(w.w));
      const m = misses + 1;
      setMisses(m);
      audio.fx('nudge');
      if (m === 1) {
        void audio.playAll(['v/coach.nudge'].concat(round.cur.say || articleSay(target)));
      } else if (m >= 2) {
        void audio.playAll(['v/coach.reveal']);
      }
    }
  };

  const isOver = (): boolean => {
    const r = roundRef.current;
    return doneRef.current || r.locked || r.phase === 'success' || r.phase === 'done';
  };

  useAuto(async () => {
    const host = root.current;
    if (!host || isOver()) return;
    const curStage = (): 'look' | 'find' => stageRef.current;
    if (curStage() === 'look') {
      const surp = host.querySelector('[data-surprise="1"]') as HTMLElement | null;
      if (surp && !surpRef.current) { surp.click(); await wait(20); }
      const els = Array.prototype.slice.call(host.querySelectorAll('[data-exp-item]')) as HTMLElement[];
      for (const el of els) {
        if (curStage() !== 'look' || !root.current) break;
        el.click();
        await wait(16);
      }
      const go = host.querySelector('[data-exp-go="1"]') as HTMLElement | null;
      if (curStage() === 'look' && go) { go.click(); await wait(20); }
      for (let i = 0; i < 60 && root.current && (curStage() !== 'find' || !host.querySelector('[data-answer="right"]')); i++) {
        await wait(12);
      }
    }
    for (let step = 0; step < 5; step++) {
      if (!root.current || isOver()) return;
      for (let i = 0; i < 80 && root.current && !doneRef.current && busyRef.current; i++) await wait(12);
      if (!root.current || doneRef.current) return;
      const prevIdx = host.getAttribute('data-find-idx');
      const right = host.querySelector('[data-answer="right"]') as HTMLElement | null;
      if (!right) break;
      right.click();
      await wait(20);
      for (let i = 0; i < 80 && root.current && !doneRef.current && (busyRef.current || host.getAttribute('data-find-idx') === prevIdx); i++) {
        await wait(12);
      }
    }
  });

  const canGo = seen.length >= needSeen && surpOpen;
  const sp = SURP_POS[q.surpriseIdx % SURP_POS.length];

  return (
    <div
      class={'wo-exp wo-sc-' + q.meta.scene}
      ref={root}
      data-testid="explore"
      data-stage={stage}
      data-find-idx={stage === 'find' ? findIdx : -1}
    >
      <div class="wo-exp-bar">
        <button
          type="button"
          class="wo-badge"
          aria-label={q.meta.label}
          onClick={() => void audio.play('v/words.theme.' + q.theme)}
        >
          <span class="wo-badge-icon"><Pic id={q.meta.icon} /></span>
          <span>{q.meta.label}</span>
        </button>

        {stage === 'find' ? (
          <div class="wo-exp-pips" aria-label="zoekopdrachten">
            {q.finds.map((f, i) => (
              <span key={f.w} class={'wo-exp-dot' + (i < findIdx ? ' is-on' : i === findIdx ? ' is-now' : '')} />
            ))}
          </div>
        ) : canGo ? (
          <button type="button" class="wo-exp-go" data-exp-go="1" onClick={startFind}>
            Zoek!
          </button>
        ) : (
          <div class="wo-exp-pips" aria-label="ontdekt">
            {q.items.slice(0, needSeen).map((w) => (
              <span key={w.w} class={'wo-exp-dot' + (seen.indexOf(w.w) >= 0 ? ' is-on' : '')} />
            ))}
            <span class={'wo-exp-dot' + (surpOpen ? ' is-on' : ' is-now')} />
          </div>
        )}
      </div>

      {q.items.map((w, i) => {
        const pos = ITEM_POS[i % ITEM_POS.length];
        const isSeen = seen.indexOf(w.w) >= 0;
        const isWrong = stage === 'find' && wrongIds.indexOf(w.w) >= 0;
        const isRight = stage === 'find' && !!findTarget && w.w === findTarget.w;
        const isGlow = stage === 'find' && misses >= 2 && isRight;
        const cls = 'wo-exp-item'
          + (stage === 'look' && isSeen ? ' is-seen' : '')
          + (bounceId === w.w ? ' is-bounce' : '')
          + (isWrong ? ' is-dim is-wobble' : '')
          + (isGlow ? ' is-glow' : '')
          + (stage === 'find' && bounceId === w.w && isRight ? ' is-right' : '');
        return (
          <button
            type="button"
            key={w.w}
            class={cls}
            data-exp-item={w.w}
            data-pic={w.pic}
            data-answer={stage === 'find' ? (isRight ? 'right' : 'wrong') : undefined}
            aria-label={w.w}
            disabled={isWrong}
            style={{
              left: 'calc(var(--u) * ' + pos.x + ')',
              top: 'calc(var(--u) * ' + pos.y + ')',
              animationDelay: (i * 15) + 'ms',
            }}
            onClick={() => (stage === 'look' ? tapLookItem(w) : tapFindItem(w))}
          >
            <Pic id={w.pic} />
            <span class="wo-exp-check" />
          </button>
        );
      })}

      <button
        type="button"
        data-surprise="1"
        aria-label="Verrassing"
        class={'wo-exp-surprise' + (surpOpen ? ' is-open' : '')}
        style={{
          left: 'calc(var(--u) * ' + sp.x + ')',
          top: 'calc(var(--u) * ' + sp.y + ')',
        }}
        onClick={tapSurprise}
      >
        <SurpriseSvg open={surpOpen} kind={q.surpriseKind} />
      </button>
    </div>
  );
}

function Explore(props: GameProps) {
  const prog = getProgress();
  const round = useRound<ExploreQ>({
    gameId: 'words.explore',
    rounds: props.rounds,
    level: props.level,
    focusItems: props.focusItems,
    onDone: props.onDone,
    onExit: props.onExit,
    intro: ['v/words.explore.intro'],
    make: (ctx) => {
      const q = genExplore(prog, ctx);
      return {
        item: wordItem(q.finds[0] || q.items[0]),
        skill: 'mean',
        q,
        say: ['v/words.theme.' + q.theme, 'v/words.explore.tap' + ((ctx.index % 2) + 1)],
      };
    },
  });
  return (
    <GameFrame round={round} title="Ontdekken" theme="rb-bg-words">
      <ExploreBoard round={round} q={round.q} />
    </GameFrame>
  );
}

export const explore: GameDef = {
  id: 'words.explore',
  island: 'words',
  title: 'Ontdekken',
  icon: 'bloem',
  levels: 3,
  isOpen: () => allWordItems().length >= 6,
  itemsFor: () => allWordItems().slice(0, 60),
  Component: Explore,
};
