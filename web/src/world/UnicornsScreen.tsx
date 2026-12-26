import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/audio';
import { UNICORN_AT, UNICORN_COUNT, UNICORN_DESIGNS, UNICORN_NAMES_SUGGEST } from '@/core/catalog';
import { wait } from '@/core/env';
import { hatchUnicorn, nextUnicornAt, unicornsWaiting } from '@/core/rewards';
import { useStore } from '@/core/store';
import { nav } from '@/nav';
import { BigButton, Celebration, Dialog } from '@/ui';
import { Egg, UnicornArt } from './UnicornArt';
import { BackButton, Stats } from './Stats';

/** 24 collectable unicorns. A new one hatches from an egg every so many stars; the child names it. */
export function UnicornsScreen() {
  const d = useStore();
  const waiting = unicornsWaiting();
  const [stage, setStage] = useState<'idle' | 'crack' | 'name'>('idle');
  const [name, setName] = useState('');
  const [fresh, setFresh] = useState('');
  const [look, setLook] = useState('');
  const [party, setParty] = useState(false);
  const have = d.rewards.unicorns;
  const nextId = 'u' + (have.length + 1);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  const crack = async (): Promise<void> => {
    if (stage !== 'idle') return;
    setStage('crack');
    audio.fx('pop');
    void audio.playAll(['v/unicorn.hatch']);
    await wait(1200);
    if (!alive.current) return;
    audio.fx('star');
    setParty(true);
    setStage('name');
  };
  const save = (n: string): void => {
    const id = hatchUnicorn(n);
    if (id) setFresh(id);
    setName('');
    setStage('idle');
  };
  const design = (id: string) => UNICORN_DESIGNS.find((x) => x.id === id);
  const shown = look ? have.find((u) => u.id === look) : undefined;
  return (
    <div class="rb-screen rb-unicorns" data-testid="unicorns">
      <div class="rb-top"><BackButton onClick={() => nav.back()} /><div class="rb-top-title"><span class="rb-top-name">Mijn eenhoorns</span><span class="rb-top-sub">{have.length} van {UNICORN_COUNT}</span></div><Stats /></div>
      <div class="rb-uni-egg">
        {waiting > 0 ? (
          <button type="button" class="rb-egg-btn" data-testid="egg" onClick={() => void crack()} aria-label="Ei">
            <Egg wobble={stage !== 'crack'} class={stage === 'crack' ? 'is-crack' : ''} /><span class="rb-egg-text">Tik op het ei!</span>
          </button>
        ) : (
          <div class="rb-egg-wait">{nextUnicornAt() > 0 ? <><div class="rb-egg-mini"><Egg /></div><span>Nog {Math.max(1, nextUnicornAt() - d.starsTotal)} sterren tot het volgende ei</span></> : <span>Je hebt ze allemaal!</span>}</div>
        )}
      </div>
      <div class="rb-uni-grid">
        {Array.from({ length: UNICORN_COUNT }, (_, i) => {
          const id = 'u' + (i + 1);
          const u = have.find((x) => x.id === id);
          return (
            <button key={id} type="button" class={'rb-uni-slot' + (u ? ' is-have' : '')} data-testid={'uni-' + id} disabled={!u} onClick={() => { if (u) { setLook(id); audio.fx('pop'); } }} aria-label={u ? u.name : 'Nog niet gevonden'}>
              {u ? <><UnicornArt id={id} /><span class="rb-uni-name">{u.name}</span></> : <><span class="rb-uni-ghost"><UnicornArt id={id} class="is-ghost" /></span><span class="rb-uni-need">{UNICORN_AT[i]}</span></>}
            </button>
          );
        })}
      </div>
      {stage === 'name' ? (
        <Dialog title="Hoe heet hij?" testid="name-dialog">
          <div class="rb-uni-new"><UnicornArt id={nextId} /></div>
          <div class="rb-chips">{UNICORN_NAMES_SUGGEST.map((n) => <button key={n} type="button" class="rb-chip" onClick={() => save(n)}>{n}</button>)}</div>
          <div class="rb-uni-name-row">
            <input class="rb-input" type="text" maxLength={14} placeholder="Typ een naam" data-testid="uni-name" value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
            <BigButton kind="green" testid="uni-save" onClick={() => save(name)}>Klaar</BigButton>
          </div>
        </Dialog>
      ) : null}
      {fresh || shown ? (
        <Dialog onClose={() => { setFresh(''); setLook(''); }} testid="uni-dialog">
          <div class="rb-uni-big"><UnicornArt design={design(fresh || look)} /></div>
          <div class="rb-uni-bigname">{(have.find((u) => u.id === (fresh || look)) || { name: '' }).name}</div>
          <BigButton kind="green" onClick={() => { setFresh(''); setLook(''); }}>Leuk!</BigButton>
        </Dialog>
      ) : null}
      {party ? <Celebration variant="sparkles" big onEnd={() => setParty(false)} /> : null}
    </div>
  );
}
