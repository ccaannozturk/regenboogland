import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';
import { pushBack } from '@/native/bridge';
import { useStore } from '@/core/store';
import { Celebration } from './Celebration';
import { ProgressPips } from './ProgressPips';
import { Sparky } from './Sparky';
import type { Mood } from './Sparky';
import type { RoundApi } from './useRound';

export interface GameFrameProps {
  round: RoundApi<unknown>;
  /** short Dutch title shown softly at the top */
  title?: string;
  /** extra theme class for the background, e.g. 'rb-bg-letters' */
  theme?: string;
  children?: ComponentChildren;
  /** hide the replay button (games with nothing to replay) */
  noReplay?: boolean;
}

/**
 * Wrap every game in this. It gives: exit button (top left), progress pips, replay-instruction button (always top right),
 * Sparky who reacts, saving at the end, the end-of-round celebration with stars. Put your game in the content area.
 * Keep interactive things out of the bottom-left corner (Sparky) and the 1.4u header.
 */
export function GameFrame(p: GameFrameProps) {
  const r = p.round;
  const d = useStore();
  useEffect(() => pushBack(() => r.exit()), []);
  const mood: Mood = r.phase === 'done' ? 'cheer' : r.phase === 'success' ? 'cheer' : r.phase === 'nudge' || r.phase === 'reveal' ? 'think' : (r.mood as Mood);
  const stars = r.summary ? r.summary.stars : 0;
  return (
    <div class={'rb-frame ' + (p.theme || '') + (d.settings.leftHanded ? ' is-lefty' : '')} data-testid="game-frame" data-phase={r.phase} data-index={r.index} data-total={r.total}
      data-misses={r.misses} data-locked={r.locked ? '1' : '0'}>
      <div class="rb-frame-top">
        <button type="button" class="rb-icon-btn rb-exit" aria-label="Stoppen" data-testid="exit" onClick={() => r.exit()}>
          <svg viewBox="0 0 24 24"><path d="M14.5 5.5 8 12l6.5 6.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" /></svg>
        </button>
        <div class="rb-frame-mid">
          <ProgressPips total={r.total} done={r.results} index={r.index} />
          {p.title ? <div class="rb-frame-title">{p.title}</div> : null}
        </div>
        {p.noReplay ? <div class="rb-icon-btn rb-ghost" /> : (
          <button type="button" class="rb-icon-btn rb-replay" aria-label="Nog een keer luisteren" data-testid="replay" onClick={() => r.replay()}>
            <svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" /><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>
          </button>
        )}
      </div>
      <div class="rb-frame-body" key={r.index}>{p.children}</div>
      <div class={'rb-frame-sparky mood-' + mood}><Sparky mood={mood} /></div>
      {r.phase === 'done' ? (
        <div class="rb-done" data-testid="round-done">
          <Celebration big />
          <div class="rb-done-card">
            <div class="rb-done-sparky"><Sparky mood="cheer" /></div>
            <div class="rb-done-title">Gelukt!</div>
            <div class="rb-done-stars" aria-label={stars + ' sterren'}>
              {[1, 2, 3].map((n) => (
                <svg key={n} viewBox="0 0 24 24" class={'rb-done-star' + (n <= stars ? ' is-on' : '')} style={{ animationDelay: n * 220 + 'ms' }}><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z" /></svg>
              ))}
            </div>
            {r.summary && r.summary.levelUp ? <div class="rb-done-note">Je mag naar een nieuw level!</div> : null}
            <button type="button" class="rb-btn rb-btn-green rb-btn-l" data-testid="continue" onClick={() => r.finish()}><span class="rb-btn-in">Verder</span></button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
