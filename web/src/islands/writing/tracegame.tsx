import { useRef } from 'preact/hooks';
import { audio } from '@/audio';
import { getProgress } from '@/core/progress';
import type { GameProps, ProgressView } from '@/core/types';
import type { MakeCtx, RoundItem } from '@/ui';
import { GameFrame, useRound } from '@/ui';
import { Board } from './board';
import type { BoardApi } from './board';
import { GalleryButton, saveToGallery, Speaker, useAuto } from './common';
import { layoutText } from './layout';

export interface TraceQ { keys: string[]; model: string; showModel: boolean; save: boolean }
export interface TraceSetup {
  gameId: string;
  title: string;
  intro?: string[];
  /** build one question */
  make(ctx: MakeCtx, p: ProgressView): RoundItem<TraceQ>;
}

/** Shared shell of the tracing games (letters, digits, name): one line of glyphs, rainbow ink, hand help, gallery. */
export function TraceGame(setup: TraceSetup, props: GameProps) {
  const p = getProgress();
  const api = useRef<BoardApi | null>(null);
  const round = useRound<TraceQ>({
    gameId: setup.gameId, rounds: props.rounds, level: props.level, focusItems: props.focusItems, onDone: props.onDone, onExit: props.onExit,
    intro: setup.intro, make: (ctx) => setup.make(ctx, p),
  });
  const q = round.q;
  const spec = layoutText(q.keys);
  const level = Math.min(4, Math.max(1, props.level));
  // after two misses the guide comes back in full
  useAuto(async () => { if (api.current) await api.current.solve(); });
  return (
    <GameFrame round={round} title={setup.title} theme="rb-bg-writing">
      <div class="wr-col">
        {q.showModel && level < 4 ? (
          <div class="wr-head">
            <div class="wr-model" data-testid="model">{q.model}</div>
            <Speaker onTap={() => round.replay()} />
          </div>
        ) : <div class="wr-head"><Speaker onTap={() => round.replay()} /></div>}
        <Board
          key={round.index}
          spec={spec}
          level={level}
          locked={round.locked}
          apiRef={(a) => { api.current = a; }}
          onMiss={() => { void audio.fx('nudge'); round.answer(false); }}
          onDone={() => {
            if (q.save) saveToGallery(q.keys.join(''), api.current);
            round.answer(true);
          }}
        />
        <GalleryButton />
      </div>
    </GameFrame>
  );
}
