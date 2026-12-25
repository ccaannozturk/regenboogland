import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/audio';
import { store } from '@/core/store';
import type { GalleryItem } from '@/core/store';
import type { ProgressView } from '@/core/types';
import { Dialog } from '@/ui';
import type { BoardApi } from './board';
import { hasGlyph } from './layout';

export function Speaker(p: { onTap: () => void; label?: string; testid?: string }) {
  return (
    <button type="button" class="rb-icon-btn" aria-label={p.label || 'Luister'} data-testid={p.testid} onClick={p.onTap}>
      <svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" /><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>
    </button>
  );
}

/** Registers `window.__autoplay` for the current question and removes it again. */
export function useAuto(fn: (() => Promise<void>) | null): void {
  const ref = useRef(fn);
  ref.current = fn;
  const on = fn !== null;
  useEffect(() => {
    if (!on) return undefined;
    const f = (): Promise<void> => (ref.current ? ref.current() : Promise.resolve());
    window.__autoplay = f;
    return () => { if (window.__autoplay === f) delete window.__autoplay; };
  }, [on]);
}

/** Pick one of several phrasings (rule: lines heard often have 3+ alternatives). */
export function line(base: string, n: number, rng: { int(n: number): number }): string {
  return 'v/' + base + (1 + rng.int(n));
}

export const glyphItem = (key: string): string => {
  if (/[0-9]/.test(key)) return 'glyph:digit:' + key;
  return (key === key.toLowerCase() ? 'glyph:lower:' : 'glyph:upper:') + key;
};

/** Letters she may write: single-letter graphemes that are open. */
export function openLetters(p: ProgressView): string[] {
  const out: string[] = [];
  for (const g of p.graphemes()) if (g.length === 1 && hasGlyph(g) && out.indexOf(g) < 0) out.push(g);
  // letters inside open digraphs (aa -> a) only when the letter itself is open or everything is open
  return out;
}
/** Capitals only for letters she knows (lower case written well or the sound known), or when a parent opened everything. */
export function knownCapitals(p: ProgressView): string[] {
  return openLetters(p).filter((l) => p.openAll || p.bestBox(glyphItem(l)) >= 3 || p.isKnown('gr:' + l)).map((l) => l.toUpperCase()).filter(hasGlyph);
}

export function saveToGallery(key: string, api: BoardApi | null): void {
  if (!api) return;
  try {
    const png = api.snapshot(200);
    const item: GalleryItem = { id: 'letter:' + key, kind: 'letter', label: key, png, at: Date.now() };
    void store.addGallery(item, 80);
  } catch { /* no canvas support: no gallery picture */ }
}

/** "Mijn mooiste letters": the last good letters she wrote. Button + dialog. */
export function GalleryButton() {
  const [open, setOpen] = useState(false);
  const items = store.gallery.filter((g) => g.kind === 'letter');
  return (
    <div class="wr-gal-btn">
      <button type="button" class="rb-icon-btn" aria-label="Mijn mooiste letters" data-testid="gallery" onClick={() => { void audio.fx('tap'); setOpen(true); }}>
        <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="2.2" /><path d="M6 17l4-5 3 3 2-2 3 4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" /><circle cx="9" cy="9" r="1.6" fill="currentColor" /></svg>
      </button>
      {open ? (
        <Dialog title="Mijn mooiste letters" wide onClose={() => setOpen(false)} testid="gallery-dialog">
          {items.length ? (
            <div class="wr-gal">{items.slice(0, 24).map((g) => <img key={g.id} src={g.png} alt={g.label} />)}</div>
          ) : <div class="wr-empty">Schrijf een mooie letter, dan komt hij hier!</div>}
        </Dialog>
      ) : null}
    </div>
  );
}
