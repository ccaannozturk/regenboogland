import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { audio } from '../src/audio';
import { setEnv } from '../src/core/env';
import { useRound } from '../src/ui/useRound';
import type { RoundApi } from '../src/ui/useRound';
import { useAfterAsk } from '../src/islands/music/common';
import { freshWorld } from './helpers';

interface Deferred {
  ids: string[];
  resolve(): void;
  promise: Promise<void>;
}

function makeDeferred(ids: string[]): Deferred {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => { resolve = r; });
  return { ids, resolve, promise };
}

async function flush(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe('useRound + useAfterAsk speech coordination', () => {
  let host: HTMLDivElement;
  let calls: Deferred[];
  let stops: number;
  let origPlayAll: typeof audio.playAll;
  let origPlay: typeof audio.play;
  let origStop: typeof audio.stop;
  let origFx: typeof audio.fx;

  beforeEach(async () => {
    await freshWorld(false);
    setEnv({ fast: true, mute: true });
    host = document.createElement('div');
    document.body.appendChild(host);
    calls = [];
    stops = 0;
    origPlayAll = audio.playAll;
    origPlay = audio.play;
    origStop = audio.stop;
    origFx = audio.fx;
    audio.fx = () => undefined;
    audio.stop = () => {
      stops++;
      for (const c of calls) c.resolve();
    };
    audio.playAll = (ids: string[]) => {
      audio.stop();
      const d = makeDeferred(ids.slice());
      calls.push(d);
      return d.promise;
    };
    audio.play = (id: string) => audio.playAll([id]);
  });

  afterEach(() => {
    render(null, host);
    host.remove();
    audio.playAll = origPlayAll;
    audio.play = origPlay;
    audio.stop = origStop;
    audio.fx = origFx;
  });

  function mount(say: string[] | undefined = ['v/q1'], onFollow?: () => void) {
    let roundRef!: RoundApi<{ id: number }>;
    let askRef!: { replay(): void; cancel(): void };
    let followCount = 0;
    function Harness() {
      const round = useRound<{ id: number }>({
        gameId: 'music.listen',
        island: 'music',
        rounds: 2,
        level: 1,
        onDone: () => undefined,
        onExit: () => undefined,
        make: (ctx) => ({ item: 'music:pitch', skill: 'hear', q: { id: ctx.index }, say }),
      });
      const ask = useAfterAsk(round as RoundApi<unknown>, () => {
        followCount++;
        if (onFollow) onFollow();
      });
      roundRef = round;
      askRef = ask;
      return null;
    }
    return {
      async start() { await act(() => { render(<Harness />, host); }); },
      unmount() { render(null, host); },
      get round() { return roundRef; },
      get ask() { return askRef; },
      get follows() { return followCount; },
    };
  }

  it('speaks once on first question and runs follow-up once after speech finishes', async () => {
    const h = mount(['v/q1']);
    await h.start();
    expect(calls.length).toBe(1);
    expect(calls[0].ids).toEqual(['v/q1']);
    expect(h.follows).toBe(0);

    await act(async () => { calls[0].resolve(); await flush(); });
    expect(h.follows).toBe(1);
  });

  it('starts follow-up once even when question has no speech clip', async () => {
    const h = mount([]);
    await h.start();
    await act(async () => { await flush(); });
    expect(calls.length).toBe(0);
    expect(h.follows).toBe(1);
  });

  it('speaks only via useRound on first miss, waits for nudge speech, and ignores second/third misses', async () => {
    const h = mount(['v/q1']);
    await h.start();
    await act(async () => { calls[0].resolve(); await flush(); });
    expect(h.follows).toBe(1);

    // First miss: useRound waits briefly (fast <=12 ms) then speaks [say, nudge, q1] ONCE
    await act(async () => {
      h.ask.cancel();
      h.round.answer(false, 'wrong1', 'w/laag');
      await new Promise((r) => setTimeout(r, 25));
      await flush();
    });
    expect(calls.length).toBe(2);
    expect(calls[1].ids).toEqual(['w/laag', 'v/coach.nudge', 'v/q1']);
    expect(h.follows).toBe(1);

    await act(async () => { calls[1].resolve(); await flush(); });
    expect(h.follows).toBe(2);

    // Wait out the 450 ms brief lock from miss 1
    await new Promise((r) => setTimeout(r, 480));

    // Second miss (reveal): speaks [say, reveal], follow-up must NOT run
    await act(async () => {
      h.round.answer(false, 'wrong2', 'w/hoog');
      await flush();
    });
    expect(calls.length).toBe(3);
    expect(calls[2].ids).toEqual(['w/hoog', 'v/coach.reveal']);
    await act(async () => { calls[2].resolve(); await flush(); });
    expect(h.follows).toBe(2);

    // Wait out the 450 ms brief lock from miss 2
    await new Promise((r) => setTimeout(r, 480));

    // Third miss: speaks only say, follow-up must NOT run
    await act(async () => {
      h.round.answer(false, 'wrong3', 'w/hoog');
      await flush();
    });
    expect(calls.length).toBe(4);
    expect(calls[3].ids).toEqual(['w/hoog']);
    await act(async () => { calls[3].resolve(); await flush(); });
    expect(h.follows).toBe(2);
  });

  it('never runs follow-up for a speech cut off by replay, right answer, or exit', async () => {
    const h = mount(['v/q1']);
    await h.start();
    expect(calls.length).toBe(1);
    expect(h.follows).toBe(0);

    // Replay cuts off call 0 -> call 0 must NOT trigger follow-up; call 1 runs it once
    await act(async () => {
      h.ask.replay();
      await flush();
    });
    expect(calls.length).toBe(2);
    expect(h.follows).toBe(0);

    await act(async () => { calls[1].resolve(); await flush(); });
    expect(h.follows).toBe(1);

    // Replay then immediate right answer cuts off call 2 -> follow-up must NOT run
    await act(async () => {
      h.ask.replay();
      await flush();
    });
    expect(calls.length).toBe(3);
    await act(async () => {
      h.round.answer(true, 'right', 'w/hoog');
      await flush();
    });
    expect(calls.length).toBe(4);
    await act(async () => { calls[3].resolve(); await flush(); });
    expect(h.follows).toBe(1);

    // Wait for advance to question 2
    await act(async () => { await new Promise((r) => setTimeout(r, 25)); await flush(); });
    expect(h.round.index).toBe(1);
    const beforeExit = h.follows;
    expect(calls.length).toBeGreaterThanOrEqual(5);

    // Exit cuts off speech -> follow-up must NOT run
    await act(async () => {
      h.round.exit();
      await flush();
    });
    expect(stops).toBeGreaterThan(0);
    expect(h.follows).toBe(beforeExit);
  });

  it('runs follow-up immediately when audio.playAll resolves at once (env.mute / no clip / no TTS)', async () => {
    audio.playAll = () => Promise.resolve();
    const h = mount(['v/q1']);
    await h.start();
    await act(async () => { await flush(); });
    expect(h.follows).toBe(1);
  });
});
