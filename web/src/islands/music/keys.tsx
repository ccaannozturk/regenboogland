import { useEffect, useMemo, useRef } from 'preact/hooks';
import { piano } from '@/audio/piano';
import { useStore } from '@/core/store';
import { pianoInput } from './input';
import type { NoteEvent } from './input';
import { noteOn } from './synth';
import type { InstrumentId, Voice } from './synth';
import { isBlack, noteColour, noteLabel, whiteKeys } from './theory';
import type { Pref } from './theory';

/**
 * Touch piano. Multi-touch with pointer events, sound at pointer-down (before any rendering), glissando when a finger slides,
 * white keys at least 56 px wide (the game picks the range so that it fits), labels do-re-mi or C-D-E from the settings,
 * hint states per key. Pressed state is set on the DOM directly to keep the delay minimal.
 */
export type KeyHint = 'glow' | 'hint' | 'right' | 'wrong' | 'next' | 'ghost';
export interface PianoProps {
  lo: number;
  hi: number;
  hints?: Record<number, KeyHint>;
  /** show note names on the white keys (default: the setting decides the style, `labels` decides whether) */
  labels?: boolean;
  /** colour the keys per pitch */
  coloured?: boolean;
  instrument?: InstrumentId;
  /** no sound from touch (a game that plays it itself) */
  silent?: boolean;
  /** key height in design units (default 2.4) */
  tall?: number;
  /** called at pointer-down, after the sound started */
  onKey?(midi: number, vel: number): void;
  /** called at pointer-up / when a finger leaves a key */
  onRelease?(midi: number): void;
  /** spell black keys with flats */
  pref?: Pref;
  disabled?: boolean;
  testid?: string;
}

interface Down { midi: number; voice: Voice }

export function Piano(p: PianoProps) {
  const root = useRef<HTMLDivElement>(null);
  const downs = useRef(new Map<number, Down>());
  const d = useStore();
  const style = d.settings.noteNames;
  const whites = useMemo(() => whiteKeys(p.lo, p.hi), [p.lo, p.hi]);
  const pr = useRef(p);
  pr.current = p;

  useEffect(() => { void piano.preload(Math.max(36, p.lo - 3), Math.min(96, p.hi + 3)); }, [p.lo, p.hi]);

  // keys pressed by MIDI / microphone / the automatic player light up too
  useEffect(() => {
    const off = pianoInput.on((e: NoteEvent) => {
      if (e.source === 'touch') return;
      const el = root.current && root.current.querySelector('[data-m="' + e.midi + '"]');
      if (!el) return;
      if (e.on) { el.classList.add('is-down'); if (e.source === 'mic' || e.source === 'auto') setTimeout(() => el.classList.remove('is-down'), 260); } else el.classList.remove('is-down');
    });
    return off;
  }, []);
  useEffect(() => {
    const onWinUp = (e: PointerEvent): void => { release(e.pointerId); };
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('pointercancel', onWinUp);
    return () => {
      window.removeEventListener('pointerup', onWinUp);
      window.removeEventListener('pointercancel', onWinUp);
      downs.current.forEach((x) => x.voice.stop(0.05));
      downs.current.clear();
    };
  }, []);

  const keyAt = (cx: number, cy: number): number | null => {
    const el = root.current;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const x = (cx - r.left) / r.width, y = (cy - r.top) / r.height;
    if (x < 0 || x >= 1 || y < 0 || y > 1) return null;
    const n = whites.length;
    const wi = Math.min(n - 1, Math.floor(x * n));
    const white = whites[wi];
    // black keys sit on the border between two white keys, in the upper 62 percent
    if (y < 0.62) {
      const frac = x * n - wi;
      const bw = 0.3; // half width of a black key in white-key units
      if (frac > 1 - bw && wi + 1 < n && isBlack(white + 1) && white + 1 < whites[wi + 1]) return white + 1;
      if (frac < bw && wi > 0 && isBlack(white - 1) && white - 1 > whites[wi - 1]) return white - 1;
    }
    return white;
  };

  const press = (id: number, midi: number, y: number): void => {
    const o = pr.current;
    if (o.disabled) return;
    const vel = Math.max(0.5, Math.min(1, 0.55 + 0.45 * y));
    const voice = o.silent ? { stop() { /* silent */ } } : noteOn(o.instrument || 'piano', midi, vel);
    downs.current.set(id, { midi, voice });
    const el = root.current && root.current.querySelector('[data-m="' + midi + '"]');
    if (el) el.classList.add('is-down');
    pianoInput.emit(midi, true, 'touch', vel);
    if (o.onKey) o.onKey(midi, vel);
  };
  const release = (id: number, quick = false): void => {
    const dn = downs.current.get(id);
    if (!dn) return;
    downs.current.delete(id);
    dn.voice.stop(quick ? 0.06 : (pr.current.instrument === 'flute' ? 0.12 : 0.35));
    // another finger may still hold the same key
    let still = false;
    downs.current.forEach((x) => { if (x.midi === dn.midi) still = true; });
    if (!still) { const el = root.current && root.current.querySelector('[data-m="' + dn.midi + '"]'); if (el) el.classList.remove('is-down'); }
    pianoInput.emit(dn.midi, false, 'touch');
    if (pr.current.onRelease) pr.current.onRelease(dn.midi);
  };

  const yFrac = (e: PointerEvent): number => {
    const el = root.current;
    if (!el) return 0.5;
    const r = el.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
  };

  const onDown = (e: PointerEvent): void => {
    const m = keyAt(e.clientX, e.clientY);
    if (m === null) return;
    e.preventDefault();
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* not capturable */ }
    press(e.pointerId, m, yFrac(e));
  };
  const onMove = (e: PointerEvent): void => {
    const dn = downs.current.get(e.pointerId);
    if (!dn) return;
    const m = keyAt(e.clientX, e.clientY);
    if (m === null || m === dn.midi) return;
    release(e.pointerId, true);
    press(e.pointerId, m, yFrac(e));
  };
  const onUp = (e: PointerEvent): void => { release(e.pointerId); };

  const hints = p.hints || {};
  const label = (m: number): string => noteLabel(m, style, p.pref || 'sharp');
  const showLabels = p.labels !== false;
  const n = whites.length;
  const blacks: number[] = [];
  for (let m = p.lo; m <= p.hi; m++) if (isBlack(m)) blacks.push(m);
  const style0 = { height: 'calc(var(--u) * ' + (p.tall || 2.4) + ')' };
  return (
    <div ref={root} class={'mu-piano' + (p.disabled ? ' is-off' : '')} style={style0} data-testid={p.testid || 'piano'} data-lo={p.lo} data-hi={p.hi}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onContextMenu={(e) => e.preventDefault()}>
      {whites.map((m, i) => (
        <div key={m} data-m={m} data-white="1" class={'mu-key mu-white' + (hints[m] ? ' h-' + hints[m] : '')}
          style={{ left: (i / n * 100) + '%', width: (100 / n) + '%' }}>
          {p.coloured ? <span class="mu-key-col" style={{ background: noteColour(m) }} /> : null}
          {showLabels ? <span class="mu-key-label">{label(m)}</span> : null}
        </div>
      ))}
      {blacks.map((m) => {
        const wi = whites.indexOf(m - 1);
        if (wi < 0) return null;
        return (
          <div key={m} data-m={m} data-black="1" class={'mu-key mu-black' + (hints[m] ? ' h-' + hints[m] : '')}
            style={{ left: (((wi + 1) / n) * 100 - 30 / n) + '%', width: (60 / n) + '%' }}>
            {p.coloured ? <span class="mu-key-col" style={{ background: noteColour(m, p.pref || 'sharp') }} /> : null}
          </div>
        );
      })}
    </div>
  );
}

/** the white key range (C to C) that contains a set of notes, widened to whole octaves where the screen allows it */
export function rangeFor(notes: number[], minWhites = 8): { lo: number; hi: number } {
  let lo = Math.min(...notes), hi = Math.max(...notes);
  while (isBlack(lo)) lo--;
  while (isBlack(hi)) hi++;
  // start on C
  while (lo % 12 !== 0) lo--;
  while (hi % 12 !== 0 && hi % 12 !== 5 && hi % 12 !== 7 && hi % 12 !== 11) hi++;
  while (whiteKeys(lo, hi).length < minWhites) { if (hi - lo < 24 && hi < 96) hi++; else break; while (isBlack(hi)) hi++; }
  return { lo, hi };
}
