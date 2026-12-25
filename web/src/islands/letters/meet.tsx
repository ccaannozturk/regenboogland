import { useRef, useState } from 'preact/hooks';
import { audio } from '@/audio';
import { wait } from '@/core/env';
import { getProgress } from '@/core/progress';
import { grItem } from '@/core/lexicon';
import type { GameDef, GameProps, ProgressView } from '@/core/types';
import { ChoiceGrid, GameFrame, PictureCard, useRound } from '@/ui';
import type { ChoiceOption, RoundApi } from '@/ui';
import { genMeet } from './gen';
import type { MeetQ } from './gen';
import { labelFor, useAuto, useLater } from './kit';
import './letters.css';

/**
 * letters.meet: a letter friend appears, says its sound; six pictures with that sound (fresh each time, any position the
 * language needs) are tapped to hear them; then the child finds the letter once. Level 2 hides look-alikes among the letters.
 */
const HUES = ['#ff8fb8', '#7ac7ff', '#ffc94d', '#8fe3a8', '#c3a3ff', '#ffa56b', '#6fe0d4', '#f48fe0'];
function hueOf(g: string): string { let h = 0; for (let i = 0; i < g.length; i++) h += g.charCodeAt(i) * (i + 3); return HUES[h % HUES.length]; }

export function LetterFriend(p: { g: string; small?: boolean; onTap?: () => void }) {
  const kind = (p.g.charCodeAt(0) + p.g.length) % 3;
  return (
    <button type="button" class={'lt-friend lt-friend-k' + kind + (p.small ? ' is-small' : '')} style={{ '--fc': hueOf(p.g) } as unknown as string} aria-label={'Letter ' + p.g} onClick={p.onTap}>
      <span class="lt-friend-bob">
        <span class="lt-friend-ears" />
        <span class="lt-friend-body">
          <span class="lt-friend-eyes"><span class="lt-friend-eye" /><span class="lt-friend-eye" /></span>
          <span class="lt-friend-mouth" />
          <span class="lt-friend-letter">{p.g}</span>
        </span>
        <span class="lt-friend-feet" />
      </span>
    </button>
  );
}

function MeetBoard(p: { round: RoundApi<MeetQ>; q: MeetQ; level: number; prog: ProgressView }) {
  const { round: r, q } = p;
  const need = Math.min(q.words.length, p.level >= 2 ? 4 : q.words.length);
  const [seen, setSeen] = useState<string[]>([]);
  const [stage, setStage] = useState<'look' | 'find'>(need === 0 ? 'find' : 'look');
  const seenRef = useRef<string[]>([]);
  const root = useRef<HTMLDivElement>(null);
  const { later } = useLater();

  const goFind = (): void => {
    const line = ['v/letters.meet.find' + (q.g.length % 2 + 1), 'ph/' + q.g];
    r.cur.say = line;
    setStage('find');
    void audio.playAll(line);
  };
  const tapWord = (id: string, say: string): void => {
    if (r.locked) return;
    void audio.play(say);
    if (seenRef.current.indexOf(id) >= 0) return;
    seenRef.current = seenRef.current.concat(id);
    setSeen(seenRef.current);
    if (seenRef.current.length >= need) later(goFind, 900);
  };
  const opts: ChoiceOption[] = q.tiles.map((t) => ({ key: t, right: t === q.g, text: t, say: 'ph/' + t }));

  useAuto(async () => {
    const host = root.current;
    if (!host) return;
    const pics = Array.prototype.slice.call(host.querySelectorAll('[data-meetpic] button')) as HTMLElement[];
    for (const el of pics) { el.click(); await wait(20); }
    for (let i = 0; i < 100 && !host.querySelector('[data-answer="right"]'); i++) await new Promise((res) => setTimeout(res, 10));
    const right = host.querySelector('[data-answer="right"]') as HTMLElement | null;
    if (right) right.click();
  });

  return (
    <div class={'lt-meet is-' + stage} ref={root} data-testid="meet">
      <div class="lt-meet-friend"><LetterFriend g={q.g} small={stage === 'find'} onTap={() => void audio.play('ph/' + q.g)} /></div>
      {stage === 'look' ? (
        <div class="lt-meet-pics">
          {q.words.map((w, i) => (
            <div key={w.w} data-meetpic={w.w} class={'lt-meet-pic' + (seen.indexOf(w.w) >= 0 ? ' is-seen' : '')} style={{ animationDelay: i * 30 + 'ms' }}>
              <PictureCard pic={w.pic} label={labelFor(p.prog, w)} size="s" onTap={() => tapWord(w.w, 'w/' + w.w)} class="lt-meet-card" />
              <span class="lt-meet-ring" />
            </div>
          ))}
        </div>
      ) : (
        <div class="lt-meet-find"><ChoiceGrid round={r as RoundApi<unknown>} options={opts} size="m" /></div>
      )}
    </div>
  );
}

function Meet(props: GameProps) {
  const prog = getProgress();
  const round = useRound<MeetQ>({
    gameId: 'letters.meet', rounds: props.rounds, level: props.level, focusItems: props.focusItems, onDone: props.onDone, onExit: props.onExit,
    intro: ['v/letters.meet.intro'],
    make: (ctx) => {
      const q = genMeet(prog, ctx);
      return { item: grItem(q.g), skill: 'hear', q, say: ['v/letters.meet.hello' + (ctx.index % 2 + 1), 'ph/' + q.g, q.words.length ? 'v/letters.meet.words' : 'v/letters.meet.find1'] };
    },
  });
  return (
    <GameFrame round={round} title="Nieuw lettervriendje" theme="rb-bg-letters">
      <MeetBoard round={round} q={round.q} level={props.level} prog={prog} />
    </GameFrame>
  );
}

export const meet: GameDef = {
  id: 'letters.meet', island: 'letters', title: 'Nieuw lettervriendje', icon: 'ster', levels: 2,
  isOpen: (p) => p.graphemes().length > 0,
  itemsFor: (p) => { const u = p.unseen(p.graphemes().map(grItem), 'hear'); return (u.length ? u : p.graphemes().map(grItem)); },
  Component: Meet,
};
