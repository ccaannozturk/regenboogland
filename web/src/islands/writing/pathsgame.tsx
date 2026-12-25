import { useRef } from 'preact/hooks';
import { audio } from '@/audio';
import { GameFrame, useRound } from '@/ui';
import type { GameDef, GameProps } from '@/core/types';
import { Board } from './board';
import type { BoardApi } from './board';
import { Speaker, line, useAuto } from './common';
import { layoutPath } from './layout';
import { kindsForLevel, KINDS, makePath, THEMES } from './paths';
import type { PathPick } from './paths';

const itemOf = (k: string): string => 'path:' + k;

function Paths(props: GameProps) {
  const api = useRef<BoardApi | null>(null);
  const round = useRound<PathPick>({
    gameId: 'writing.paths', rounds: props.rounds, level: props.level, focusItems: props.focusItems, onDone: props.onDone, onExit: props.onExit,
    make: (ctx) => {
      const kinds = kindsForLevel(Math.min(4, ctx.level + 1));
      const f = ctx.focus();
      let kind = f && f.indexOf('path:') === 0 ? kinds.filter((k) => itemOf(k.id) === f)[0] : undefined;
      if (!kind) kind = ctx.fresh(kinds, 'paths.kind', (k) => k.id);
      const theme = ctx.fresh(THEMES, 'paths.theme', (t) => t.id);
      const q = makePath(kind, theme, ctx.rng);
      return { item: itemOf(kind.id), skill: 'write', q, say: [line('writing.paths.ask', 3, ctx.rng)] };
    },
  });
  const q = round.q;
  const spec = layoutPath([{ p: q.pts }]);
  const a = q.pts[0], b = q.pts[q.pts.length - 1];
  useAuto(async () => { if (api.current) await api.current.solve(); });
  return (
    <GameFrame round={round} title="Toverpaden" theme="rb-bg-writing">
      <div class="wr-col">
        <div class="wr-head"><Speaker onTap={() => round.replay()} /></div>
        <Board
          key={round.index}
          spec={spec}
          level={Math.min(4, props.level)}
          tolScale={0.5}
          locked={round.locked}
          decor={[{ pic: q.theme.from, at: [Math.max(13, a[0] - 20), a[1]], size: 24 }, { pic: q.theme.to, at: [Math.min(187, b[0] + 20), b[1]], size: 24 }]}
          apiRef={(x) => { api.current = x; }}
          onMiss={() => { void audio.fx('nudge'); round.answer(false); }}
          onDone={() => { void audio.play('w/' + q.theme.to); round.answer(true); }}
        />
      </div>
    </GameFrame>
  );
}

export const paths: GameDef = {
  id: 'writing.paths',
  island: 'writing',
  title: 'Toverpaden',
  icon: 'regenboog',
  levels: 4,
  isOpen: () => true,
  itemsFor: () => KINDS.map((k) => itemOf(k.id)),
  Component: Paths,
};
