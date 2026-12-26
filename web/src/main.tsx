import { render } from 'preact';
import './ui/fonts.css';
import './ui/tokens.css';
import './ui/base.css';
import './ui/ui.css';
import './world/world.css';
import { installUnlock } from './audio';
import { env } from './core/env';
import { refreshOpening } from './core/curriculum';
import { installFlushHooks, store } from './core/store';
import { seedShared } from './core/rng';
import { installBack } from './native/bridge';
import { startUpdateWatch } from './native/update';
import { App } from './app';
import { nav } from './nav';
import './islands/registry';
import { allGames } from './core/gameRegistry';

function fit(): void {
  const u = Math.max(40, Math.min(window.innerWidth / 16, window.innerHeight / 10));
  document.documentElement.style.setProperty('--u', u.toFixed(2) + 'px');
}

async function boot(): Promise<void> {
  fit();
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', () => setTimeout(fit, 100));
  if (env.seed !== undefined) seedShared(env.seed);
  await store.init();
  refreshOpening();
  if (env.fast) store.debounceMs = 30;
  (window as unknown as { __games: unknown }).__games = allGames().map((g) => ({ id: g.id, island: g.island, levels: g.levels, title: g.title }));
  installFlushHooks();
  installUnlock();
  installBack();
  startUpdateWatch();
  if (env.screen) nav.reset(env.screen === 'island' ? ({ name: 'island', id: (env.island || 'letters') as never }) : ({ name: env.screen } as never));
  else if (env.game) nav.reset({ name: 'game', id: env.game, level: env.level, rounds: env.rounds });
  render(<App />, document.getElementById('app') as HTMLElement);
}
void boot();
