import { audio } from '@/audio';
import { gamesOf } from '@/core/gameRegistry';
import { getProgress } from '@/core/progress';
import { useStore } from '@/core/store';
import type { GameDef, IslandId } from '@/core/types';
import { nav } from '@/nav';
import { Pic, Sparky } from '@/ui';
import { useState } from 'preact/hooks';
import { IslandArt } from './IslandArt';
import { Icon } from './icons';
import { metaOf } from './meta';
import { BackButton, Stats } from './Stats';

function GameCard(p: { g: GameDef; open: boolean; level: number; plays: number; colour: string; dark: string; shake: boolean; onTap: () => void }) {
  const g = p.g;
  return (
    <button type="button" class={'rb-gcard' + (p.open ? '' : ' is-locked') + (p.shake ? ' is-shake' : '')} data-testid={'game-' + g.id} data-open={p.open ? '1' : '0'}
      style={{ borderColor: p.colour, boxShadow: '0 calc(var(--u) * 0.1) 0 ' + p.dark + ', var(--shadow)' }} onClick={p.onTap}>
      <span class="rb-gcard-pic"><Pic id={g.icon} /></span>
      <span class="rb-gcard-title">{g.title}</span>
      {p.open ? (
        <span class="rb-gcard-levels" aria-label={'Level ' + p.level + ' van ' + g.levels}>
          {Array.from({ length: g.levels }, (_, i) => <i key={i} class={i < p.level ? 'on' : ''} />)}
        </span>
      ) : (
        <span class="rb-gcard-hint"><span class="rb-gcard-lock"><Icon.lock /></span>{g.unlockHint || 'Gaat open als je meer hebt geoefend'}</span>
      )}
    </button>
  );
}

export function IslandScreen(p: { id: IslandId }) {
  useStore();
  const m = metaOf(p.id);
  const prog = getProgress();
  const games = gamesOf(p.id);
  const [shake, setShake] = useState('');
  return (
    <div class={'rb-screen rb-island-screen ' + m.bg} data-testid={'island-screen-' + p.id}>
      <div class="rb-top">
        <BackButton onClick={() => nav.back()} />
        <div class="rb-top-title"><span class="rb-top-name" style={{ color: m.dark }}>{m.name}</span><span class="rb-top-sub">{m.blurb}</span></div>
        <Stats />
      </div>
      <div class="rb-island-hero"><IslandArt id={p.id} /></div>
      <div class="rb-island-body">
        {games.length === 0 ? (
          <div class="rb-empty">
            <div class="rb-empty-sparky"><Sparky mood="sleep" /></div>
            <div class="rb-empty-text">Hier komen nog spelletjes. Kom snel terug!</div>
          </div>
        ) : (
          <div class="rb-gcards">
            {games.map((g) => {
              const open = (() => { try { return g.isOpen(prog); } catch { return false; } })();
              return (
                <GameCard key={g.id} g={g} open={open} level={Math.min(g.levels, prog.levelOf(g.id))} plays={prog.plays(g.id)} colour={m.colour} dark={m.dark} shake={shake === g.id}
                  onTap={() => {
                    if (open) { audio.fx('pop'); nav.go({ name: 'game', id: g.id }); }
                    else { setShake(g.id); audio.fx('nudge'); void audio.playAll(['v/island.locked']); setTimeout(() => setShake(''), 600); }
                  }} />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
