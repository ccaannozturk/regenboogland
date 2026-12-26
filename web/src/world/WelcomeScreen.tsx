import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/audio';
import { wait } from '@/core/env';
import { store, useStore } from '@/core/store';
import { nav } from '@/nav';
import { BigButton, Celebration, Sparky } from '@/ui';

/** First start: a short spoken welcome and the child's name (default Mila; a grown-up can change it). */
export function WelcomeScreen() {
  const d = useStore();
  const [step, setStep] = useState(0);
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState(d.profile.name);
  const [party, setParty] = useState(false);
  const alive = useRef(true);
  const started = useRef(false);
  useEffect(() => {
    alive.current = true;
    void (async () => { await wait(400); if (alive.current && !started.current) { await audio.playAll(['v/welcome.1', 'v/welcome.2']); } })();
    return () => { alive.current = false; audio.stop(); };
  }, []);
  const start = async (): Promise<void> => {
    if (started.current) return;
    started.current = true;
    const n = name.trim().slice(0, 14) || 'Mila';
    store.update((x) => { x.profile.name = n; });
    setParty(true);
    setStep(1);
    audio.fx('fanfare');
    await audio.playAll(['v/name.hi', '@name', 'v/welcome.3']);
    if (!alive.current) return;
    await wait(300);
    if (!alive.current) return;
    store.update((x) => { x.profile.welcomed = true; });
    await store.flush();
    if (!alive.current) return;
    nav.reset({ name: 'map' });
  };
  return (
    <div class="rb-screen rb-welcome" data-testid="welcome">
      <div class="rb-welcome-card">
        <div class="rb-welcome-sparky"><Sparky mood={step ? 'cheer' : 'happy'} /></div>
        <div class="rb-welcome-title">Welkom in Regenboogland!</div>
        <div class="rb-welcome-sub">Ik ben Sparky. Wie ben jij?</div>
        {edit ? (
          <div class="rb-welcome-edit">
            <input type="text" class="rb-input" data-testid="name-input" value={name} maxLength={14} onInput={(e) => setName((e.target as HTMLInputElement).value)} aria-label="Naam" />
          </div>
        ) : null}
        <BigButton kind="green" size="l" testid="welcome-go" onClick={() => void start()} disabled={step > 0}>Ik ben {name.trim() || 'Mila'}!</BigButton>
        {!edit ? <button type="button" class="rb-link" data-testid="name-edit" onClick={() => setEdit(true)}>Andere naam (voor ouders)</button> : null}
      </div>
      {party ? <Celebration variant="confetti" big onEnd={() => setParty(false)} /> : null}
    </div>
  );
}
