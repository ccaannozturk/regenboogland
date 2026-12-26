import { describe, expect, it } from 'vitest';
import { judgeAttempt, judgeTaps } from '../src/islands/music/rhythm';

describe('music.rhythm judging', () => {
  it('judgeTaps requires every onset within tolerance and no extra taps', () => {
    const exp = [1.0, 2.0, 3.0, 4.0];
    expect(judgeTaps(exp, [1.02, 1.98, 3.05, 3.95], 0.15).ok).toBe(true);
    expect(judgeTaps(exp, [1.0, 2.0, 3.0], 0.15).ok).toBe(false);
    expect(judgeTaps(exp, [1.0, 1.5, 2.0, 3.0, 4.0], 0.15).ok).toBe(false);
    expect(judgeTaps(exp, [1.0, 2.3, 3.0, 4.0], 0.15).ok).toBe(false);
  });

  it('judgeAttempt is strict before guided tries (guidedTry <= 0)', () => {
    const exp = [1.0, 2.0, 3.0, 4.0];
    expect(judgeAttempt(exp, [1.0, 2.0, 3.0, 4.0], 0.15, 0).ok).toBe(true);
    expect(judgeAttempt(exp, [1.0, 2.0], 0.15, 0).ok).toBe(false);
    expect(judgeAttempt(exp, [1.0, 2.0, 3.0, 4.0, 4.5], 0.15, 0).ok).toBe(false);
  });

  it('first guided try (guidedTry === 1) passes when at least half of onsets are hit', () => {
    const four = [1.0, 2.0, 3.0, 4.0];
    expect(judgeAttempt(four, [], 0.25, 1).ok).toBe(false);
    expect(judgeAttempt(four, [1.0], 0.25, 1).ok).toBe(false);
    expect(judgeAttempt(four, [1.0, 3.0], 0.25, 1).ok).toBe(true);
    // extra taps do not fail the guided try when at least half are hit
    expect(judgeAttempt(four, [0.2, 1.0, 2.0, 5.0], 0.25, 1).ok).toBe(true);

    // odd count: 3 onsets require at least 2 hits
    const three = [1.0, 2.0, 3.0];
    expect(judgeAttempt(three, [1.0], 0.25, 1).ok).toBe(false);
    expect(judgeAttempt(three, [1.0, 2.1], 0.25, 1).ok).toBe(true);
    expect(judgeAttempt(three, [], 0.25, 1).ok).toBe(false);
  });

  it('later guided tries (guidedTry >= 2) pass with any single tap, fail with none', () => {
    const exp = [1.0, 2.0, 3.0, 4.0];
    expect(judgeAttempt(exp, [], 0.25, 2).ok).toBe(false);
    expect(judgeAttempt(exp, [], 0.25, 3).ok).toBe(false);
    // even a single off-time tap passes on guided try 2+
    expect(judgeAttempt(exp, [9.9], 0.25, 2).ok).toBe(true);
    expect(judgeAttempt(exp, [2.0], 0.25, 4).ok).toBe(true);
  });

  it('handles empty expected pattern cleanly', () => {
    expect(judgeAttempt([], [], 0.2, 1).ok).toBe(true);
    expect(judgeAttempt([], [], 0.2, 2).ok).toBe(true);
  });
});
