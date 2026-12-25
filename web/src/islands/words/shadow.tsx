import { audio } from '@/audio';
import { wordItem } from '@/core/lexicon';
import { getProgress } from '@/core/progress';
import type { GameDef, GameProps, Word } from '@/core/types';
import { GameFrame, Pic, picUrl, useRound } from '@/ui';
import { zoomFocus } from './data/lexicon';
import { allWordItems, genShadow } from './gen';
import type { ShadowQ } from './gen';
import { articleSay } from './kit';
import './words.css';

/**
 * words.shadow: match silhouettes and zoomed-in details.
 * L1: see a shadow (CSS filter: brightness(0)), pick the matching picture (3 choices).
 * L2: see a picture, pick its matching shadow (4 choices).
 * L3: see a zoomed-in detail in a magnifying glass, pick the matching picture (4 choices).
 */
const ZOOM = 3;

function zoomBgStyle(pic: string): { backgroundImage: string; backgroundSize: string; backgroundPosition: string } {
  const [fx, fy] = zoomFocus(pic);
  const clamp = (v: number): number => Math.max(0, Math.min(100, v));
  const px = clamp((ZOOM * fx - 50) / (ZOOM - 1));
  const py = clamp((ZOOM * fy - 50) / (ZOOM - 1));
  return {
    backgroundImage: 'url("' + picUrl(pic) + '")',
    backgroundSize: ZOOM * 100 + '% ' + ZOOM * 100 + '%',
    backgroundPosition: px.toFixed(1) + '% ' + py.toFixed(1) + '%',
  };
}

function askLine(mode: ShadowQ['mode'], index: number): string[] {
  const n = (index % 2) + 1;
  if (mode === 'pickPic') return ['v/words.shadow.ask_pic' + n];
  if (mode === 'pickShadow') return ['v/words.shadow.ask_sh' + n];
  return ['v/words.shadow.ask_zoom' + n];
}

function Shadow(props: GameProps) {
  const prog = getProgress();
  const round = useRound<ShadowQ>({
    gameId: 'words.shadow',
    rounds: props.rounds,
    level: props.level,
    focusItems: props.focusItems,
    onDone: props.onDone,
    onExit: props.onExit,
    intro: ['v/words.shadow.intro'],
    make: (ctx) => {
      const q = genShadow(prog, ctx);
      return {
        item: wordItem(q.target),
        skill: 'mean',
        q,
        say: askLine(q.mode, ctx.index),
        rightKey: q.target.w,
      };
    },
  });

  const q = round.q;
  const revealed = round.phase === 'success';
  const showStageShadow = q.mode === 'pickPic' && !revealed;
  const showStageZoom = q.mode === 'zoom' && !revealed;

  const replayStage = (): void => {
    if (q.mode === 'pickShadow' || revealed) {
      void audio.playAll(articleSay(q.target));
    } else {
      round.replay();
    }
  };

  const pick = (key: string, right: boolean, word: Word): void => {
    if (round.locked) return;
    if (q.mode !== 'pickShadow' || right) {
      void audio.play('w/' + word.w);
    }
    round.answer(right, key);
  };

  const stageCls = 'wo-sh-stage'
    + (showStageShadow ? ' is-shadow' : '')
    + (showStageZoom ? ' is-zoom' : '');

  return (
    <GameFrame round={round} title="Schaduwspel" theme="rb-bg-words">
      <div class="wo-sh" data-testid="shadow-game">
        <button
          type="button"
          class={stageCls}
          style={showStageZoom ? zoomBgStyle(q.target.pic) : undefined}
          aria-label={q.mode === 'pickShadow' || revealed ? q.target.w : 'Nog een keer luisteren'}
          onClick={replayStage}
        >
          {showStageZoom ? (
            <span class="wo-sh-handle" aria-hidden="true" />
          ) : (
            <Pic id={q.target.pic} />
          )}
        </button>

        <div class="wo-sh-choices" role="group">
          {q.options.map((o) => {
            const isWrong = round.wrongKeys.indexOf(o.key) >= 0 && !o.right;
            const isGlow = round.glowing(o.key);
            const isDone = revealed && o.right;
            const showOptShadow = q.mode === 'pickShadow' && !isDone;
            const cls = 'wo-sh-opt'
              + (showOptShadow ? ' is-shadow' : '')
              + (isWrong ? ' is-dim' : '')
              + (isGlow ? ' is-glow' : '')
              + (isDone ? ' is-right' : '');
            return (
              <button
                type="button"
                key={o.key}
                class={cls}
                data-pic={o.value.pic}
                data-answer={o.right ? 'right' : 'wrong'}
                disabled={isWrong}
                aria-label={showOptShadow ? 'schaduw' : o.value.w}
                onClick={() => pick(o.key, o.right, o.value)}
              >
                <Pic id={o.value.pic} />
              </button>
            );
          })}
        </div>
      </div>
    </GameFrame>
  );
}

export const shadow: GameDef = {
  id: 'words.shadow',
  island: 'words',
  title: 'Schaduwspel',
  icon: 'uil',
  levels: 3,
  isOpen: () => allWordItems().length >= 8,
  itemsFor: () => allWordItems(),
  Component: Shadow,
};
