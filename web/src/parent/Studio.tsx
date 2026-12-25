import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/audio';
import { removeRecordingFor, saveRecordingFor, startRecording } from '@/audio/recorder';
import type { Rec } from '@/audio/recorder';
import { content } from '@/core/content';
import { store, useStore } from '@/core/store';

type Cat = 'ph' | 'w' | 'v' | 'name';
const CATS: { id: Cat; name: string }[] = [{ id: 'ph', name: 'Klanken' }, { id: 'w', name: 'Woorden' }, { id: 'v', name: 'Aanmoedigen en uitleg' }, { id: 'name', name: 'Naam' }];

interface Row { id: string; label: string; sub?: string }

function rowsFor(cat: Cat, g: string, q: string, name: string): Row[] {
  if (cat === 'name') return [{ id: 'name/self', label: name, sub: 'Zo wordt de naam uitgesproken' }];
  if (cat === 'ph') {
    const all: string[] = [];
    for (const x of content.curriculum().groups) all.push(...x.graphemes);
    return all.filter((x) => !g || x === g).map((x) => ({ id: 'ph/' + x, label: x, sub: 'klank' }));
  }
  if (cat === 'w') {
    return content.words().filter((w) => (!g || w.g.indexOf(g) >= 0) && (!q || w.w.indexOf(q.toLowerCase()) === 0)).slice(0, 80).map((w) => ({ id: 'w/' + w.w, label: w.w, sub: w.theme.join(', ') }));
  }
  return content.voiceLines().filter((l) => !q || l.text.toLowerCase().indexOf(q.toLowerCase()) >= 0).map((l) => ({ id: 'v/' + l.id, label: l.text, sub: l.id }));
}

/** Recording studio: replace any clip with your own voice. Own recordings win over the bundled voice. */
export function Studio() {
  const d = useStore();
  const [cat, setCat] = useState<Cat>('ph');
  const [g, setG] = useState('');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const rec = useRef<Rec | null>(null);
  useEffect(() => () => { if (rec.current) { rec.current.cancel(); rec.current = null; } }, []);
  const graphemes: string[] = [];
  for (const x of content.curriculum().groups) graphemes.push(...x.graphemes);
  const rows = rowsFor(cat, cat === 'v' ? '' : g, q, d.profile.name);
  const toggle = async (id: string): Promise<void> => {
    if (busy === id && rec.current) {
      setMsg('Even bewaren...');
      try {
        const r = await rec.current.stop();
        await saveRecordingFor(id, r.blob, r.ms);
        setMsg('Bewaard.');
      } catch { setMsg('Opnemen is niet gelukt.'); }
      rec.current = null; setBusy('');
      return;
    }
    if (busy) return;
    try {
      audio.stop();
      rec.current = await startRecording();
      setBusy(id); setMsg('Aan het opnemen... tik nog een keer om te stoppen.');
    } catch { setMsg('De microfoon is niet beschikbaar. Zet "Eigen stem opnemen" aan in de instellingen en geef toestemming.'); }
  };
  const del = async (id: string): Promise<void> => {
    audio.stop();
    await removeRecordingFor(id);
    setMsg('Eigen opname verwijderd.');
  };
  return (
    <div class="rb-pt" data-testid="studio">
      <div class="rb-seg">{CATS.map((c) => <button key={c.id} type="button" class={cat === c.id ? 'is-on' : ''} data-testid={'cat-' + c.id} onClick={() => { setCat(c.id); setG(''); setQ(''); }}>{c.name}</button>)}</div>
      {(cat === 'ph' || cat === 'w') ? (
        <div class="rb-chips rb-chips-left">
          <button type="button" class={'rb-chip' + (g === '' ? ' is-on' : '')} onClick={() => setG('')}>alle</button>
          {graphemes.map((x) => <button key={x} type="button" class={'rb-chip' + (g === x ? ' is-on' : '')} data-testid={'g-' + x} onClick={() => setG(x)}>{x}</button>)}
        </div>
      ) : null}
      {(cat === 'w' || cat === 'v') ? <input class="rb-input" type="text" placeholder="zoeken" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} /> : null}
      {msg ? <p class="rb-pt-note" data-testid="studio-msg">{msg}</p> : null}
      <div class="rb-recrows">
        {rows.map((r) => {
          const own = store.hasRecording(r.id);
          return (
            <div key={r.id} class={'rb-recrow' + (busy === r.id ? ' is-rec' : '')} data-testid={'rec-' + r.id}>
              <div class="rb-recname"><b>{r.label}</b><span>{r.sub}</span></div>
              <span class={'rb-recstate' + (own ? ' is-own' : '')}>{own ? 'eigen stem' : 'standaard'}</span>
              <button type="button" class="rb-rbtn" aria-label="Luister" data-testid={'playbtn-' + r.id} onClick={() => void audio.play(r.id)}>▶</button>
              <button type="button" class={'rb-rbtn rb-rbtn-rec' + (busy === r.id ? ' is-on' : '')} aria-label={busy === r.id ? 'Stop' : 'Opnemen'} data-testid={'recbtn-' + r.id} onClick={() => void toggle(r.id)}>{busy === r.id ? '■' : '●'}</button>
              <button type="button" class="rb-rbtn" aria-label="Verwijder eigen opname" data-testid={'delbtn-' + r.id} disabled={!own} onClick={() => void del(r.id)}>✕</button>
            </div>
          );
        })}
        {rows.length === 0 ? <p class="rb-pt-note">Niets gevonden.</p> : null}
      </div>
    </div>
  );
}
