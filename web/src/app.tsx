import { useEffect } from 'preact/hooks';
import { audio } from '@/audio';
import { env } from '@/core/env';
import { findGame } from '@/core/gameRegistry';
import { getProgress } from '@/core/progress';
import { useStore } from '@/core/store';
import { pushBack } from '@/native/bridge';
import { nav, useScreen } from './nav';
import { ParentScreen } from './parent/ParentScreen';
import { GardenScreen } from './world/GardenScreen';
import { IslandScreen } from './world/IslandScreen';
import { MapScreen } from './world/MapScreen';
import { RitualScreen } from './world/RitualScreen';
import { StickersScreen } from './world/StickersScreen';
import { TripScreen } from './world/TripScreen';
import { UnicornsScreen } from './world/UnicornsScreen';
import { WardrobeScreen } from './world/WardrobeScreen';
import { WelcomeScreen } from './world/WelcomeScreen';
import { completeStop } from './world/tripState';

function GameHost(p: { id: string; level?: number; focus?: string[]; rounds?: number; trip?: boolean }) {
  const def = findGame(p.id);
  const prog = getProgress();
  if (!def) return <div class="rb-screen" data-testid="game-missing">Spel niet gevonden: {p.id}</div>;
  const level = Math.max(1, Math.min(def.levels, p.level ?? env.level ?? prog.levelOf(def.id)));
  const Game = def.Component;
  return (
    <div class="rb-screen" data-testid="game-host" data-game={def.id} data-level={level}>
      <Game key={def.id + level} level={level} rounds={p.rounds ?? env.rounds ?? 6} focusItems={p.focus}
        onExit={() => { audio.stop(); nav.back(); }}
        onDone={() => { audio.stop(); if (p.trip) completeStop(); nav.back(); }} />
    </div>
  );
}

export function App() {
  const s = useScreen();
  const d = useStore();
  useEffect(() => pushBack(() => nav.back()), []);
  useEffect(() => { audio.stop(); }, [s.name]);
  if (!d.profile.welcomed && s.name === 'map' && !env.game && !env.fast) return <WelcomeScreen />;
  switch (s.name) {
    case 'welcome': return <WelcomeScreen />;
    case 'game': return <GameHost id={s.id} level={s.level} focus={s.focus} rounds={s.rounds} trip={s.trip} />;
    case 'island': return <IslandScreen id={s.id} />;
    case 'trip': return <TripScreen />;
    case 'ritual': return <RitualScreen />;
    case 'wardrobe': return <WardrobeScreen />;
    case 'unicorns': return <UnicornsScreen />;
    case 'garden': return <GardenScreen />;
    case 'stickers': return <StickersScreen />;
    case 'parent': return <ParentScreen />;
    default: return <MapScreen />;
  }
}
