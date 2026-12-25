import { useState } from 'preact/hooks';
import { audio } from '@/audio';
import { COAT_COLOURS, SLOTS, WARDROBE, type Slot } from '@/core/catalog';
import { buy, isOwned, wear } from '@/core/rewards';
import { useStore } from '@/core/store';
import { nav } from '@/nav';
import { Celebration, Sparky } from '@/ui';
import { Icon } from './icons';
import { BackButton, Stats } from './Stats';

/** Wardrobe: Sparky on the left, tabs per slot, cards with a preview of every item on Sparky. Tap = buy (if enough stars) and wear / take off. */
export function WardrobeScreen() {
  const d = useStore();
  const [slot, setSlot] = useState<Slot>('head');
  const [short, setShort] = useState('');
  const [party, setParty] = useState(false);
  const items = WARDROBE.filter((w) => w.slot === slot);
  void audio;
  const tap = (id: string): void => {
    const it = WARDROBE.find((w) => w.id === id);
    if (!it) return;
    if (!isOwned(id)) {
      const r = buy(id);
      if (r === 'poor') { setShort(id); audio.fx('nudge'); void audio.playAll(['v/wardrobe.poor']); setTimeout(() => setShort(''), 900); return; }
      if (r !== 'ok') return;
      audio.fx('star');
      setParty(true);
      wear(id);
      return;
    }
    audio.fx('pop');
    wear(id);
  };
  const wornId = (id: string, s: Slot): boolean => (s === 'colour' ? d.rewards.colour === id.split('.')[1] : d.rewards.worn[s] === id);
  return (
    <div class="rb-screen rb-wardrobe" data-testid="wardrobe">
      <div class="rb-top"><BackButton onClick={() => nav.back()} /><div class="rb-top-title"><span class="rb-top-name">Kleren</span><span class="rb-top-sub">Wat wil je Sparky aandoen?</span></div><Stats /></div>
      <div class="rb-wd-main">
        <div class="rb-wd-left"><div class="rb-wd-sparky"><Sparky mood="happy" /></div></div>
        <div class="rb-wd-right">
          <div class="rb-tabs" role="tablist">
            {SLOTS.map((s) => (
              <button key={s.id} type="button" role="tab" aria-selected={slot === s.id} class={'rb-tab' + (slot === s.id ? ' is-on' : '')} data-testid={'tab-' + s.id} onClick={() => { setSlot(s.id); audio.fx('tap'); }}>{s.name}</button>
            ))}
          </div>
          <div class="rb-wd-grid">
            {items.map((it) => {
              const own = isOwned(it.id);
              const on = wornId(it.id, slot);
              return (
                <button key={it.id} type="button" class={'rb-wd-item' + (on ? ' is-on' : '') + (!own ? ' is-buy' : '') + (short === it.id ? ' is-shake' : '')} data-testid={'item-' + it.id} onClick={() => tap(it.id)}>
                  <span class="rb-wd-prev">
                    {slot === 'colour' ? <span class="rb-swatch" style={{ background: COAT_COLOURS[it.id.split('.')[1]] }}><Sparky outfit={{}} colour={it.id.split('.')[1]} still /></span> : <Sparky outfit={{ [slot]: it.id }} still />}
                  </span>
                  <span class="rb-wd-name">{it.name}</span>
                  <span class="rb-wd-state">
                    {on ? <span class="rb-wd-on">Aan</span> : own ? <span class="rb-wd-own">Doe aan</span> : <span class="rb-wd-price"><span class="rb-stat-ic"><Icon.star /></span>{it.price}</span>}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      {party ? <Celebration variant="stars" onEnd={() => setParty(false)} /> : null}
    </div>
  );
}
