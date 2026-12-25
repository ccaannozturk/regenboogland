/** URL switches for tests and debugging. Read once at start. */
export interface Env {
  fast: boolean;     // tiny delays, silent audio
  mute: boolean;
  game?: string;
  level?: number;
  openAll: boolean;
  seed?: number;
  rounds?: number;
  fixture: boolean;
  /** open a screen directly (tests, screenshots): map, island, trip, ritual, wardrobe, unicorns, garden, stickers, parent, welcome */
  screen?: string;
  island?: string;
}
function parse(): Env {
  const q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
  const num = (k: string): number | undefined => {
    const v = q.get(k);
    return v === null || v === '' || isNaN(Number(v)) ? undefined : Number(v);
  };
  const fast = q.get('fast') === '1' || q.get('test') === '1';
  return {
    fast,
    mute: q.get('mute') === '1' || fast,
    game: q.get('game') || undefined,
    level: num('level'),
    openAll: q.get('open') === 'all',
    seed: num('seed'),
    rounds: num('rounds'),
    fixture: q.get('fixture') === '1',
    screen: q.get('screen') || undefined,
    island: q.get('island') || undefined,
  };
}
export let env: Env = parse();
export function reloadEnv(): void { env = parse(); }
export function setEnv(p: Partial<Env>): void { env = { ...env, ...p }; }

/** Wait that shrinks to ~10 ms in fast mode. Always use this instead of setTimeout in game flow. */
export function wait(ms: number): Promise<void> {
  return new Promise((res) => setTimeout(res, env.fast ? Math.min(ms, 12) : ms));
}
