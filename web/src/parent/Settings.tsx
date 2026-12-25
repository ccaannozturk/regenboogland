import { store, useStore } from '@/core/store';
import { requestMic } from '@/native/bridge';
import { onNative } from '@/native/bridge';
import type { Settings as S } from '@/core/types';
import { BigButton, Dialog } from '@/ui';
import { useState } from 'preact/hooks';

function Seg<T extends string | number>(p: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; testid?: string }) {
  return <div class="rb-seg">{p.options.map((o) => <button key={String(o.v)} type="button" class={p.value === o.v ? 'is-on' : ''} data-testid={p.testid ? p.testid + '-' + o.v : undefined} onClick={() => p.onChange(o.v)}>{o.label}</button>)}</div>;
}

export function Settings() {
  const d = useStore();
  const s = d.settings;
  const set = <K extends keyof S>(k: K, v: S[K]): void => store.update((x) => { x.settings[k] = v; });
  const [confirm, setConfirm] = useState(false);
  const [micNote, setMicNote] = useState('');
  const toggleRec = (on: boolean): void => {
    set('recording', on);
    if (on) {
      const off = onNative<{ type: string; granted?: boolean }>('mic', (e) => { off(); if (!e.granted) { set('recording', false); setMicNote('De microfoon mag niet gebruikt worden. Zet dit aan in de Android-instellingen van de app.'); } else setMicNote(''); });
      requestMic();
    }
  };
  const vol = (label: string, k: 'voiceVol' | 'musicVol' | 'effectsVol') => (
    <label class="rb-row"><span class="rb-lab">{label}</span><input type="range" min="0" max="100" value={Math.round(s[k] * 100)} data-testid={'vol-' + k} onInput={(e) => set(k, Number((e.target as HTMLInputElement).value) / 100)} /><span class="rb-val">{Math.round(s[k] * 100)}</span></label>
  );
  return (
    <div class="rb-pt" data-testid="settings">
      <h3>Kind</h3>
      <label class="rb-row"><span class="rb-lab">Naam</span><input class="rb-input" type="text" maxLength={14} value={d.profile.name} data-testid="set-name" onInput={(e) => { const v = (e.target as HTMLInputElement).value; store.update((x) => { x.profile.name = v.slice(0, 14); }); }} /></label>
      <label class="rb-row"><span class="rb-lab">Verjaardag (MM-DD)</span><input class="rb-input" type="text" maxLength={5} placeholder="bijv. 07-21" value={d.profile.birthday} data-testid="set-birthday" onInput={(e) => { const v = (e.target as HTMLInputElement).value; store.update((x) => { x.profile.birthday = v; }); }} /></label>
      <h3>Spelen</h3>
      <div class="rb-row"><span class="rb-lab">Speeltijd per dag</span><Seg value={s.sessionMin} testid="session" options={[10, 15, 20, 30, 45].map((n) => ({ v: n, label: n + ' min' }))} onChange={(v) => set('sessionMin', v)} /></div>
      <div class="rb-row"><span class="rb-lab">Volgorde letters</span><Seg value={s.letterOrder} options={[{ v: 'class', label: 'Zoals op school' }, { v: 'alpha', label: 'Alfabet' }]} onChange={(v) => set('letterOrder', v)} /></div>
      <div class="rb-row"><span class="rb-lab">Notennamen</span><Seg value={s.noteNames} options={[{ v: 'abc', label: 'C D E F G A B' }, { v: 'doremi', label: 'do re mi' }]} onChange={(v) => set('noteNames', v)} /></div>
      <h3>Geluid</h3>
      {vol('Stem', 'voiceVol')}{vol('Muziek', 'musicVol')}{vol('Geluidjes', 'effectsVol')}
      <h3>Toegankelijk</h3>
      <label class="rb-row"><input type="checkbox" checked={s.reducedMotion} data-testid="set-reduced" onChange={(e) => set('reducedMotion', (e.target as HTMLInputElement).checked)} /> Rustige beweging (minder animaties)</label>
      <label class="rb-row"><input type="checkbox" checked={s.leftHanded} data-testid="set-left" onChange={(e) => set('leftHanded', (e.target as HTMLInputElement).checked)} /> Linkshandig (knoppen aan de andere kant)</label>
      <h3>Opnemen en piano</h3>
      <label class="rb-row"><input type="checkbox" checked={s.recording} data-testid="set-rec" onChange={(e) => toggleRec((e.target as HTMLInputElement).checked)} /> Eigen stem opnemen (microfoon)</label>
      {micNote ? <p class="rb-pt-note is-warn">{micNote}</p> : null}
      <label class="rb-row"><input type="checkbox" checked={s.midi} onChange={(e) => set('midi', (e.target as HTMLInputElement).checked)} /> Echte piano via USB of microfoon</label>
      <h3>Opnieuw beginnen</h3>
      <BigButton kind="secondary" size="s" testid="reset" onClick={() => setConfirm(true)}>Alle voortgang wissen</BigButton>
      {confirm ? (
        <Dialog title="Alles wissen?" onClose={() => setConfirm(false)}>
          <p>De voortgang, sterren en beloningen worden gewist. Je eigen opnames blijven staan.</p>
          <div class="rb-friend-btns"><BigButton kind="secondary" onClick={() => setConfirm(false)}>Nee</BigButton><BigButton kind="pink" testid="reset-yes" onClick={() => { void store.reset(true).then(() => setConfirm(false)); }}>Ja, wissen</BigButton></div>
        </Dialog>
      ) : null}
    </div>
  );
}
