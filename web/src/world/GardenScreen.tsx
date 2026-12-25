import { useRef, useState } from 'preact/hooks';
import { audio } from '@/audio';
import { GARDEN_PIECES } from '@/core/catalog';
import { store, useStore } from '@/core/store';
import { nav } from '@/nav';
import { u } from '@/ui/units';
import { GardenPiece } from './GardenPieces';
import { BackButton, Stats } from './Stats';

const TABS: { id: string; name: string; ids: string[] }[] = [
  { id: 'plants', name: 'Planten', ids: ['flower.red', 'flower.yellow', 'flower.blue', 'flower.pink', 'tree.round', 'tree.apple', 'bush', 'mushroom'] },
  { id: 'sky', name: 'Lucht', ids: ['rainbow', 'cloud', 'sun', 'butterfly', 'bee', 'star'] },
  { id: 'home', name: 'Huisje', ids: ['house', 'fence', 'pond', 'bench'] },
  { id: 'uni', name: 'Eenhoorns', ids: [] },
];
const MAX = 45;

/** Garden: drag pieces from the tray into the scene, drag them around, drag back onto the tray to remove, tap to change the size. */
export function GardenScreen() {
  const d = useStore();
  const [tab, setTab] = useState('plants');
  const [page, setPage] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ i: number; dx: number; dy: number; moved: boolean; el: HTMLElement | null; sx: number; sy: number; fresh: boolean } | null>(null);
  void GARDEN_PIECES;
  const unis = d.rewards.unicorns.map((u) => 'uni:' + u.id);
  const ids = tab === 'uni' ? unis.slice(page * 8, page * 8 + 8) : (TABS.find((t) => t.id === tab) as (typeof TABS)[number]).ids;
  const pieces = d.rewards.garden;

  const rect = (): DOMRect => (stage.current as HTMLDivElement).getBoundingClientRect();
  const start = (e: PointerEvent, i: number, fresh: boolean): void => {
    const r = rect();
    const p = store.data.rewards.garden[i];
    const el = (stage.current as HTMLDivElement).querySelector('[data-pi="' + i + '"]') as HTMLElement | null;
    drag.current = { i, dx: e.clientX - (r.left + (p.x / 1000) * r.width), dy: e.clientY - (r.top + (p.y / 1000) * r.height), moved: fresh, el, sx: e.clientX, sy: e.clientY, fresh };
    (stage.current as HTMLDivElement).setPointerCapture(e.pointerId);
  };
  const onTray = (e: PointerEvent, id: string): void => {
    if (store.data.rewards.garden.length >= MAX) { audio.fx('nudge'); return; }
    const r = rect();
    const x = Math.max(30, Math.min(970, ((e.clientX - r.left) / r.width) * 1000));
    const y = Math.max(60, Math.min(960, ((e.clientY - r.top) / r.height) * 1000));
    store.update((s) => { s.rewards.garden.push({ id, x, y, s: 1 }); });
    audio.fx('pop');
    // wait for the element to exist, then start dragging it
    const i = store.data.rewards.garden.length - 1;
    requestAnimationFrame(() => start(e, i, true));
    e.preventDefault();
  };
  const move = (e: PointerEvent): void => {
    const dr = drag.current;
    if (!dr) return;
    const r = rect();
    if (Math.abs(e.clientX - dr.sx) + Math.abs(e.clientY - dr.sy) > 8) dr.moved = true;
    const x = Math.max(0, Math.min(1000, ((e.clientX - dr.dx - r.left) / r.width) * 1000));
    const y = Math.max(0, Math.min(1000, ((e.clientY - dr.dy - r.top) / r.height) * 1000));
    if (dr.el) { dr.el.style.left = x / 10 + '%'; dr.el.style.top = y / 10 + '%'; dr.el.style.zIndex = String(Math.round(y)); }
    (dr as unknown as { x: number; y: number }).x = x; (dr as unknown as { x: number; y: number }).y = y;
  };
  const up = (e: PointerEvent): void => {
    const dr = drag.current;
    drag.current = null;
    if (!dr) return;
    const r = rect();
    const o = dr as unknown as { x?: number; y?: number };
    if (e.clientY > r.bottom - 4 && dr.moved) { // dropped on the tray: remove
      store.update((s) => { s.rewards.garden.splice(dr.i, 1); });
      audio.fx('whoosh');
      return;
    }
    if (!dr.moved) { // a tap: change the size
      store.update((s) => { const p = s.rewards.garden[dr.i]; if (p) p.s = p.s >= 1.6 ? 0.8 : p.s + 0.4; });
      audio.fx('tap');
      return;
    }
    if (o.x !== undefined && o.y !== undefined) store.update((s) => { const p = s.rewards.garden[dr.i]; if (p) { p.x = o.x as number; p.y = o.y as number; } });
    audio.fx('pop');
  };

  return (
    <div class="rb-screen rb-garden" data-testid="garden">
      <div class="rb-top"><BackButton onClick={() => nav.back()} /><div class="rb-top-title"><span class="rb-top-name">Mijn tuin</span><span class="rb-top-sub">Sleep alles waar je wilt</span></div><Stats /></div>
      <div class="rb-garden-stage" ref={stage} data-testid="garden-stage" onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <svg class="rb-garden-bg" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id="gd-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fe0ff" /><stop offset="1" stop-color="#e9f9ff" /></linearGradient><linearGradient id="gd-grass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fe58c" /><stop offset="1" stop-color="#5ec26a" /></linearGradient></defs>
          <rect width="1000" height="1000" fill="url(#gd-sky)" />
          <path d="M0 380 Q250 300 500 360 T1000 340 L1000 1000 L0 1000Z" fill="#b8ecaa" />
          <path d="M0 470 Q300 410 560 470 T1000 450 L1000 1000 L0 1000Z" fill="url(#gd-grass)" />
          <path d="M360 1000 Q470 760 540 640 Q580 580 640 560" fill="none" stroke="#f7e2b0" stroke-width="70" stroke-linecap="round" opacity="0.7" />
        </svg>
        {pieces.map((p, i) => (
          <div key={i} class="rb-gpiece" data-pi={i} data-testid={'gp-' + i} data-id={p.id} style={{ left: p.x / 10 + '%', top: p.y / 10 + '%', zIndex: Math.round(p.y), width: u(p.s * 1.7) }}
            onPointerDown={(e) => { start(e as PointerEvent, i, false); e.preventDefault(); }}>
            <GardenPiece id={p.id} />
          </div>
        ))}
        {pieces.length === 0 ? <div class="rb-garden-hint">Sleep iets uit het bakje onderaan naar je tuin!</div> : null}
      </div>
      <div class="rb-tray" data-testid="tray">
        <div class="rb-tray-tabs">
          {TABS.map((t) => <button key={t.id} type="button" class={'rb-tab' + (tab === t.id ? ' is-on' : '')} data-testid={'gtab-' + t.id} onClick={() => { setTab(t.id); setPage(0); }}>{t.name}</button>)}
          {tab === 'uni' && unis.length > 8 ? <button type="button" class="rb-tab" onClick={() => setPage((page + 1) % Math.ceil(unis.length / 8))}>Meer</button> : null}
        </div>
        <div class="rb-tray-items">
          {ids.map((id) => (
            <div key={id} class="rb-tray-item" data-testid={'tray-' + id} onPointerDown={(e) => onTray(e as PointerEvent, id)}><GardenPiece id={id} /></div>
          ))}
          {tab === 'uni' && ids.length === 0 ? <div class="rb-tray-empty">Hier komen je eenhoorns!</div> : null}
        </div>
      </div>
    </div>
  );
}
