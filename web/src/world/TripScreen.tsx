import { audio } from '@/audio';
import { findGame } from '@/core/gameRegistry';
import { useStore } from '@/core/store';
import { nav } from '@/nav';
import { u } from '@/ui/units';
import { Pic, Sparky, BigButton } from '@/ui';
import { useEffect } from 'preact/hooks';
import { finishTrip, ensureTrip, timeIsUp } from './tripState';
import { metaOf } from './meta';
import { BackButton, Stats } from './Stats';

const KIND_LABEL: Record<string, string> = { easy: 'Warm worden', new: 'Iets nieuws', review: 'Herhalen', write: 'Schrijven', read: 'Lezen', play: 'Spelen', reward: 'Beloning' };

function Gift() {
  return (
    <svg viewBox="0 0 64 64" class="rb-gift" aria-hidden="true"><rect x="8" y="24" width="48" height="32" rx="5" fill="#ff6fa8" stroke="#d94a85" stroke-width="3" /><rect x="5" y="16" width="54" height="13" rx="5" fill="#ff93bf" stroke="#d94a85" stroke-width="3" /><rect x="28" y="16" width="8" height="40" fill="#ffd23f" /><path d="M32 16c-8-14-20-8-12-2M32 16c8-14 20-8 12-2" fill="none" stroke="#ffd23f" stroke-width="4" stroke-linecap="round" /></svg>
  );
}

export function TripScreen() {
  const d = useStore();
  const t = ensureTrip();
  const stops = t.stops;
  const cur = Math.min(t.stop, stops.length - 1);
  const n = stops.length;
  useEffect(() => { void audio.playAll(['v/trip.start']); }, []);
  // path: winding line across the screen; stop i at (x_i, y_i) in u
  const pts = stops.map((_, i) => ({ x: 1.6 + (i * 12.8) / Math.max(1, n - 1), y: 5.1 + Math.sin(i * 1.25) * 1.5 }));
  const pathD = pts.map((q, i) => (i === 0 ? `M${q.x * 100} ${q.y * 100}` : `L${q.x * 100} ${q.y * 100}`)).join(' ');
  const smooth = pts.length > 1 ? pts.reduce((acc, q, i) => {
    if (i === 0) return `M${q.x * 100} ${q.y * 100}`;
    const a = pts[i - 1];
    const mx = ((a.x + q.x) / 2) * 100;
    return acc + ` C${mx} ${a.y * 100} ${mx} ${q.y * 100} ${q.x * 100} ${q.y * 100}`;
  }, '') : pathD;
  const stop = stops[cur];
  const done = t.done;
  const go = (): void => {
    if (!stop) return;
    if (stop.kind === 'reward' || timeIsUp()) { finishTrip(); nav.replace({ name: 'ritual' }); return; }
    audio.fx('whoosh');
    nav.go({ name: 'game', id: stop.gameId, level: stop.level, focus: stop.focusItems, rounds: stop.rounds, trip: true });
  };
  return (
    <div class="rb-screen rb-trip rb-bg-trip" data-testid="trip-screen" data-stop={cur} data-stops={n} data-done={done ? '1' : '0'}>
      <div class="rb-top"><BackButton onClick={() => nav.back()} /><div class="rb-top-title"><span class="rb-top-name">Dagreis</span><span class="rb-top-sub">{done ? 'Klaar voor vandaag!' : 'Stap ' + (cur + 1) + ' van ' + n}</span></div><Stats /></div>
      <div class="rb-trip-stage">
        <svg class="rb-trip-path" viewBox="0 0 1600 1000" preserveAspectRatio="none" aria-hidden="true">
          <path d={smooth} fill="none" stroke="#fff" stroke-width="46" stroke-linecap="round" opacity="0.7" />
          <path d={smooth} fill="none" stroke="#ffd23f" stroke-width="10" stroke-linecap="round" stroke-dasharray="2 22" />
        </svg>
        {stops.map((s, i) => {
          const g = s.gameId ? findGame(s.gameId) : undefined;
          const m = g ? metaOf(g.island) : null;
          const isDone = !!s.done || done;
          const isCur = i === cur && !done;
          return (
            <div key={i} class={'rb-stop' + (isDone ? ' is-done' : '') + (isCur ? ' is-cur' : '')} style={{ left: u(pts[i].x - 0.85), top: u(pts[i].y - 0.85) }} data-testid={'stop-' + i}>
              <div class="rb-stop-bub" style={{ borderColor: m ? m.colour : '#ff6fa8' }}>
                {s.kind === 'reward' ? <Gift /> : g ? <Pic id={g.icon} /> : null}
                {isDone ? <span class="rb-stop-check">✓</span> : null}
              </div>
              <div class="rb-stop-label">{KIND_LABEL[s.kind] || ''}</div>
            </div>
          );
        })}
        {pts[cur] ? <div class="rb-trip-sparky" style={{ left: u(pts[cur].x - 1.1), top: u(pts[cur].y - 2.7) }}><Sparky mood={done ? 'cheer' : 'happy'} /></div> : null}
      </div>
      <div class="rb-trip-go">
        {done ? <BigButton kind="green" size="l" testid="trip-ritual" onClick={() => nav.replace({ name: 'ritual' })}>Bekijk je beloning</BigButton>
          : <BigButton kind="green" size="l" testid="trip-go" onClick={go}>{stop && stop.kind === 'reward' ? 'Haal je beloning!' : 'Daar gaan we!'}</BigButton>}
      </div>
      {n === 0 ? <div class="rb-empty-text">Nog geen spelletjes.</div> : null}
      <span class="rb-sr">{d.stars}</span>
    </div>
  );
}
