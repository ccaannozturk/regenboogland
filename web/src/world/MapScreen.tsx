import { useEffect, useState } from 'preact/hooks';
import { audio } from '@/audio';
import { today } from '@/core/clock';
import { allGames } from '@/core/gameRegistry';
import { getProgress } from '@/core/progress';
import { store, useStore } from '@/core/store';
import { nav } from '@/nav';
import { useUpdate } from '@/native/update';
import { hasWaitingUpdate, maybeDailyUpdateCheck, useFullUpdate } from '@/parent/updateState';
import { Celebration, Sparky } from '@/ui';
import { u } from '@/ui/units';
import { IslandArt } from './IslandArt';
import { Icon } from './icons';
import { ISLANDS_META } from './meta';
import { RainbowArcs } from './Rainbow';
import { seasonsFor } from './season';
import { Stats } from './Stats';

let greeted = false;

function Clouds() {
  const c = (x: number, y: number, s: number, d: number, k: number) => (
    <g class="rb-cloud" style={{ animationDuration: d + 's', animationDelay: -k + 's' }}>
      <g transform={`translate(${x} ${y}) scale(${s})`}><ellipse cx="0" cy="0" rx="70" ry="26" fill="#fff" /><circle cx="-30" cy="-16" r="26" fill="#fff" /><circle cx="14" cy="-26" r="32" fill="#fff" /><circle cx="44" cy="-8" r="22" fill="#fff" /></g>
    </g>
  );
  return <g opacity="0.95">{c(240, 150, 1, 70, 5)}{c(900, 90, 0.8, 90, 40)}{c(1300, 190, 1.1, 80, 20)}{c(560, 250, 0.6, 100, 60)}</g>;
}

function Waves() {
  return (
    <g fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity="0.55">
      <g class="rb-wave"><path d="M100 700 q25 -18 50 0 t50 0 t50 0" /><path d="M1200 640 q25 -18 50 0 t50 0 t50 0" /><path d="M700 960 q25 -18 50 0 t50 0 t50 0" /></g>
      <g class="rb-wave rb-wave2"><path d="M500 640 q25 -18 50 0 t50 0 t50 0" /><path d="M1400 880 q25 -18 50 0 t50 0 t50 0" /><path d="M60 900 q25 -18 50 0 t50 0 t50 0" /></g>
    </g>
  );
}

function SeasonLayer(p: { seasons: string[] }) {
  const s = p.seasons;
  return (
    <>
      {s.indexOf('christmas') >= 0 ? (
        <div class="rb-snow" aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ left: (i * 5.6 + (i % 3) * 1.7) + '%', animationDelay: -(i * 0.7) + 's', animationDuration: 7 + (i % 5) + 's' }} />)}</div>
      ) : null}
      {s.indexOf('kingsday') >= 0 || s.indexOf('birthday') >= 0 ? (
        <svg class="rb-bunting" viewBox="0 0 1600 120" aria-hidden="true">
          <path d="M0 10 Q400 90 800 20 T1600 10" fill="none" stroke="#3a2a6a" stroke-width="3" />
          {Array.from({ length: 16 }, (_, i) => {
            const x = 50 + i * 100, y = 22 + Math.sin(i * 0.5) * 18 + (i % 2) * 2;
            const col = s.indexOf('kingsday') >= 0 ? (i % 2 ? '#ff9a3c' : '#fff') : ['#ff6fa8', '#ffd23f', '#35b8ff', '#3ed598'][i % 4];
            return <path key={i} d={`M${x - 24} ${y} L${x + 24} ${y} L${x} ${y + 56}Z`} fill={col} stroke="#3a2a6a" stroke-width="2" stroke-linejoin="round" />;
          })}
        </svg>
      ) : null}
      {s.indexOf('sinterklaas') >= 0 ? (
        <svg class="rb-boat" viewBox="0 0 220 120" aria-hidden="true">
          <path d="M10 70 L210 70 L180 108 L40 108Z" fill="#e8403f" stroke="#a02828" stroke-width="3" stroke-linejoin="round" />
          <rect x="60" y="30" width="60" height="40" fill="#fffdf8" stroke="#a02828" stroke-width="3" /><rect x="132" y="42" width="22" height="28" fill="#ffd23f" stroke="#d9a400" stroke-width="3" />
          <rect x="80" y="2" width="8" height="30" fill="#a8693a" /><path d="M88 6 L116 14 L88 24Z" fill="#ffd23f" />
          <rect x="22" y="52" width="22" height="18" rx="3" fill="#7a5cff" /><rect x="26" y="50" width="14" height="4" fill="#ffd23f" />
        </svg>
      ) : null}
      {s.indexOf('birthday') >= 0 ? <div class="rb-birthday-tag">Hoera!</div> : null}
    </>
  );
}

export function MapScreen() {
  const d = useStore();
  const upd = useUpdate();
  const fullUpd = useFullUpdate();
  const p = getProgress();
  const [pop, setPop] = useState(-1);
  const [party, setParty] = useState(false);
  const games = allGames();
  const seasons = seasonsFor(new Date(), d.profile.birthday);
  const tripDone = d.trip.day === today() && d.trip.done;
  const showDot = hasWaitingUpdate(fullUpd.state, upd.state);

  useEffect(() => {
    maybeDailyUpdateCheck();
    if (!greeted) { greeted = true; void audio.playAll(['v/map.hello']); }
    const seen = Number(d.flags.rainbowSeen || 0);
    if (d.rewards.rainbow > seen) {
      setPop(d.rewards.rainbow - 1);
      setParty(true);
      audio.fx('star');
      store.update((x) => { x.flags.rainbowSeen = x.rewards.rainbow; });
    }
  }, []);

  const hasOpen = (id: string): boolean => games.some((g) => g.island === id && g.isOpen(p));
  const total = (id: string): number => games.filter((g) => g.island === id).length;

  return (
    <div class="rb-screen rb-map" data-testid="map">
      <div class="rb-map-stage">
        <svg class="rb-map-bg" viewBox="0 0 1600 1000" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="mp-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fdcff" /><stop offset="0.6" stop-color="#d9f3ff" /><stop offset="1" stop-color="#fff4fb" /></linearGradient>
            <linearGradient id="mp-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#68d3ff" /><stop offset="1" stop-color="#2f9be0" /></linearGradient>
            <radialGradient id="mp-sun" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#fff6a8" /><stop offset="0.5" stop-color="#ffe46b" stop-opacity="0.9" /><stop offset="1" stop-color="#ffe46b" stop-opacity="0" /></radialGradient>
          </defs>
          <rect width="1600" height="1000" fill="url(#mp-sky)" />
          <circle cx="1440" cy="130" r="150" fill="url(#mp-sun)" /><circle cx="1440" cy="130" r="62" fill="#ffe46b" />
          <RainbowArcs restored={d.rewards.rainbow} cx={800} cy={640} r={640} w={30} pop={pop} />
          <Clouds />
          <path d="M0 600 Q200 570 400 600 T800 600 T1200 600 T1600 600 L1600 1000 L0 1000Z" fill="url(#mp-sea)" />
          <Waves />
        </svg>

        {ISLANDS_META.map((m) => {
          const open = hasOpen(m.id);
          const n = total(m.id);
          return (
            <button key={m.id} type="button" class={'rb-island' + (open ? '' : ' is-soft')} data-testid={'island-' + m.id}
              style={{ left: u(m.x - 1.6), top: u(m.y - 1.25) }}
              aria-label={m.name} onClick={() => { audio.fx('pop'); nav.go({ name: 'island', id: m.id }); }}>
              <IslandArt id={m.id} />
              <span class="rb-island-label" style={{ background: m.colour, boxShadow: '0 calc(var(--u) * 0.06) 0 ' + m.dark }}>{m.name}</span>
              {!open ? <span class="rb-island-lock"><Icon.lock /></span> : null}
              {open && n > 0 ? <span class="rb-island-count">{n}</span> : null}
            </button>
          );
        })}

        <button type="button" class={'rb-balloon' + (tripDone ? ' is-done' : '')} data-testid="trip" aria-label="Dagreis" onClick={() => { audio.fx('pop'); nav.go({ name: 'trip' }); }}>
          <svg viewBox="0 0 200 260" aria-hidden="true">
            <path d="M100 8 C28 8 8 70 34 118 C48 144 70 160 82 176 L118 176 C130 160 152 144 166 118 C192 70 172 8 100 8Z" fill="#ff6fa8" stroke="#d94a85" stroke-width="4" />
            <path d="M100 8 C60 20 52 100 82 176 L118 176 C148 100 140 20 100 8Z" fill="#ffd23f" />
            <path d="M100 8 C86 40 84 120 96 176 L104 176 C116 120 114 40 100 8Z" fill="#35b8ff" />
            <path d="M82 176 L74 214 L126 214 L118 176Z" fill="#a8693a" stroke="#7a4a22" stroke-width="3" stroke-linejoin="round" />
            <rect x="70" y="212" width="60" height="26" rx="6" fill="#c98d4a" stroke="#7a4a22" stroke-width="3" />
            <path d="M82 176 L78 212 M118 176 L122 212" stroke="#7a4a22" stroke-width="3" />
          </svg>
          <span class="rb-balloon-label">Dagreis</span>
          {tripDone ? <span class="rb-balloon-done"><Icon.star /></span> : null}
        </button>

        <div class="rb-map-sparky">
          <div class="rb-bubble" aria-hidden="true">Waar gaan we heen{d.profile.name ? ', ' + d.profile.name : ''}?</div>
          <Sparky mood="happy" />
        </div>

        <div class="rb-map-top"><Stats /></div>
        <div class="rb-map-btns">
          <button type="button" class="rb-icon-btn" data-testid="btn-wardrobe" aria-label="Kleren" onClick={() => nav.go({ name: 'wardrobe' })}><Icon.wardrobe /></button>
          <button type="button" class="rb-icon-btn" data-testid="btn-unicorns" aria-label="Eenhoorns" onClick={() => nav.go({ name: 'unicorns' })}><Icon.unicorn /></button>
          <button type="button" class="rb-icon-btn" data-testid="btn-garden" aria-label="Tuin" onClick={() => nav.go({ name: 'garden' })}><Icon.garden /></button>
          <button type="button" class="rb-icon-btn" data-testid="btn-stickers" aria-label="Plakboek" onClick={() => nav.go({ name: 'stickers' })}><Icon.stickers /></button>
        </div>
        <button type="button" class="rb-gear" data-testid="gear" aria-label="Ouders" onClick={() => nav.go({ name: 'parent' })}>
          <Icon.gear />
          {showDot ? <span class="rb-gear-dot" data-testid="update-dot" /> : null}
        </button>
        <SeasonLayer seasons={seasons} />
      </div>
      {party ? <Celebration variant="ribbons" big onEnd={() => setParty(false)} /> : null}
    </div>
  );
}
