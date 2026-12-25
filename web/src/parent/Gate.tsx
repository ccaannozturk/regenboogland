import { useEffect, useRef, useState } from 'preact/hooks';
import { env } from '@/core/env';
import { rng } from '@/core/rng';
import { nav } from '@/nav';
import { BigButton } from '@/ui';
import { BackButton } from '@/world/Stats';

const HOLD_MS = 3000;

/** Parent gate: hold the button for 3 seconds, then solve a sum with the number pad. */
export function Gate(p: { onPass: () => void }) {
  const [phase, setPhase] = useState<'hold' | 'sum'>('hold');
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [sum, setSum] = useState(() => mkSum());
  const [typed, setTyped] = useState('');
  const [bad, setBad] = useState(false);
  const ms = env.fast ? 250 : HOLD_MS;
  const begin = (): void => {
    if (phase !== 'hold') return;
    setHolding(true);
    timer.current = setTimeout(() => { setHolding(false); setPhase('sum'); }, ms);
  };
  const end = (): void => { if (timer.current) clearTimeout(timer.current); timer.current = null; setHolding(false); };
  useEffect(() => end, []);
  const press = (k: string): void => {
    if (k === 'c') { setTyped(''); return; }
    const t = (typed + k).slice(0, 3);
    setTyped(t);
    if (t.length >= String(sum.a + sum.b).length && Number(t) === sum.a + sum.b) p.onPass();
    else if (t.length >= String(sum.a + sum.b).length) { setBad(true); setTimeout(() => { setBad(false); setTyped(''); setSum(mkSum()); }, 500); }
  };
  return (
    <div class="rb-screen rb-gate" data-testid="gate">
      <div class="rb-top"><BackButton onClick={() => nav.back()} /><div class="rb-top-title"><span class="rb-top-name">Voor ouders</span></div><div class="rb-ghost-box" /></div>
      <div class="rb-gate-card">
        {phase === 'hold' ? (
          <>
            <div class="rb-gate-text">Houd de knop 3 seconden ingedrukt.</div>
            <button type="button" class={'rb-hold' + (holding ? ' is-holding' : '')} data-testid="gate-hold" aria-label="Ingedrukt houden"
              style={{ '--hold-ms': ms + 'ms' } as Record<string, string>}
              onPointerDown={begin} onPointerUp={end} onPointerLeave={end} onPointerCancel={end} onContextMenu={(e) => e.preventDefault()}>
              <span class="rb-hold-fill" /><span class="rb-hold-label">Ouders</span>
            </button>
          </>
        ) : (
          <>
            <div class="rb-gate-text">Wat is <b data-testid="gate-sum">{sum.a} + {sum.b}</b>?</div>
            <div class={'rb-gate-typed' + (bad ? ' is-bad' : '')} data-testid="gate-typed">{typed || '\u00a0'}</div>
            <div class="rb-pad">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'c', '0'].map((k) => <button key={k} type="button" class="rb-pad-key" data-testid={'key-' + k} onClick={() => press(k)}>{k === 'c' ? 'wis' : k}</button>)}
              <BigButton kind="secondary" size="s" onClick={() => nav.back()}>Stop</BigButton>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
function mkSum(): { a: number; b: number } { const r = rng(); return { a: r.range(12, 38), b: r.range(7, 29) }; }
